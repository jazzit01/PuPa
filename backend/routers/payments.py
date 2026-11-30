from datetime import datetime, timedelta, timezone
from html import escape
import hmac
import time
import re
from typing import Literal
from secrets import token_hex
from urllib.parse import parse_qsl, urlencode

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

import config
from database import get_db
from models import Deal, Payment, User
from routers.auth import get_current_user
from routers.deals import open_deal, utc, verified_business
from services import payu
from services.security import throttle

router = APIRouter(prefix='/payments/payu', tags=['Payments'])


class CheckoutInput(BaseModel):
    plan_type: Literal['business_pro', 'flash_boost']
    deal_id: int | None = Field(default=None, gt=0)
    phone: str = Field(pattern=r'^[0-9]{10}$')

    @model_validator(mode='after')
    def validate_target(self):
        if (self.plan_type == 'flash_boost') != (self.deal_id is not None):
            raise ValueError('Choose a deal for a boost')
        return self


def payment_summary(payment):
    return {'txnid': payment.txnid, 'status': payment.status, 'plan_type': payment.plan_type,
            'amount_inr': str(payment.amount_inr)}


@router.get('/plans')
def plans(user: User = Depends(verified_business)):
    enabled = payu.checkout_available()
    return {'environment': config.PAYU_ENV, 'business_pro_until': user.business_pro_until if config.PAYU_ENV == 'live' else user.business_pro_test_until,
            'business_pro': str(payu.price('business_pro')) if enabled and payu.price('business_pro') else None,
            'flash_boost': str(payu.price('flash_boost')) if enabled and payu.price('flash_boost') else None}


@router.get('/recent')
def recent(db: Session = Depends(get_db), user: User = Depends(verified_business)):
    return [payment_summary(row) for row in db.query(Payment).filter_by(user_id=user.id).order_by(Payment.id.desc()).limit(20)]


@router.post('/initiate', status_code=201)
def initiate(payload: CheckoutInput, db: Session = Depends(get_db), user: User = Depends(verified_business)):
    price = payu.price(payload.plan_type)
    if not payu.checkout_available() or price is None:
        raise HTTPException(503, 'Checkout is unavailable')
    throttle(db, 'payu-initiate', str(user.id), 15, 3600)
    now = datetime.now(timezone.utc)
    if payload.deal_id is not None:
        deal = db.query(Deal).filter(Deal.id == payload.deal_id, Deal.business_id == user.id, *open_deal(now)).first()
        if not deal or deal.is_boosted or (config.PAYU_ENV == 'test' and deal.is_test_boosted):
            raise HTTPException(409, 'Choose an active unboosted deal')
        pending = db.query(Payment).filter_by(deal_id=deal.id, environment=config.PAYU_ENV, status='pending').first()
        if pending:
            return {**payment_summary(pending), 'checkout_url': checkout_url(pending)}
    txnid = token_hex(12)
    fields = {
        'key': config.PAYU_MERCHANT_KEY, 'txnid': txnid, 'amount': str(price), 'productinfo': payload.plan_type,
        'firstname': (user.full_name.replace('|', '').split() or ['WSON'])[0][:60],
        'email': user.email, 'phone': payload.phone, 'udf1': str(user.id), 'udf2': str(payload.deal_id or ''),
        'surl': f'{config.PAYU_PUBLIC_BASE_URL}/payments/payu/return',
        'furl': f'{config.PAYU_PUBLIC_BASE_URL}/payments/payu/return',
    }
    if any('|' in value for value in fields.values()):
        raise HTTPException(422, 'Checkout details contain invalid characters')
    fields['hash'] = payu.request_hash(fields, config.PAYU_MERCHANT_SALT)
    payment = Payment(user_id=user.id, deal_id=payload.deal_id, txnid=txnid, plan_type=payload.plan_type,
                      amount_inr=price, status='pending', environment=config.PAYU_ENV, checkout_fields=fields)
    db.add(payment)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Checkout already exists') from None
    return {**payment_summary(payment), 'checkout_url': checkout_url(payment)}


def checkout_url(payment):
    expiry = int(time.time()) + 1800
    params = urlencode({'txnid': payment.txnid, 'expires': expiry, 'ticket': checkout_ticket(payment.txnid, expiry)})
    return f'{config.PAYU_PUBLIC_BASE_URL}/payments/payu/checkout?{params}'


def checkout_ticket(txnid, expiry):
    return hmac.digest(config.SECRET_KEY.encode(), f'payu-checkout:{txnid}:{expiry}'.encode(), 'sha256').hex()


@router.get('/status/{txnid}')
def status(txnid: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    payment = db.query(Payment).filter_by(txnid=txnid, user_id=user.id).first()
    if not payment:
        raise HTTPException(404, 'Payment not found')
    result = payment_summary(payment)
    if (payment.status == 'pending' and payu.checkout_available() and payment.environment == config.PAYU_ENV
            and (payment.deal_id is None or db.query(Deal.id).filter(
                    Deal.id == payment.deal_id, *open_deal(datetime.now(timezone.utc))).first())):
        result['checkout_url'] = checkout_url(payment)
    return result


@router.get('/checkout', response_class=HTMLResponse)
def checkout(txnid: str = Query(pattern=r'^[a-f0-9]{24}$'), ticket: str = Query(pattern=r'^[a-f0-9]{64}$'), expires: int = Query(gt=0),
             db: Session = Depends(get_db)):
    if expires < int(time.time()) or not hmac.compare_digest(checkout_ticket(txnid, expires), ticket) or not payu.checkout_available():
        raise HTTPException(404, 'Checkout unavailable')
    payment = db.query(Payment).filter_by(txnid=txnid, environment=config.PAYU_ENV, status='pending').first()
    if not payment or (payment.deal_id is not None and not db.query(Deal.id).filter(
            Deal.id == payment.deal_id, *open_deal(datetime.now(timezone.utc))).first()):
        raise HTTPException(404, 'Checkout expired')
    owner = db.get(User, payment.user_id)
    if not owner or not owner.is_active or not owner.is_verified_partner:
        raise HTTPException(404, 'Checkout unavailable')
    fields = payment.checkout_fields
    if payu.request_hash(fields, config.PAYU_MERCHANT_SALT) != fields['hash'] or fields['key'] != config.PAYU_MERCHANT_KEY:
        raise HTTPException(409, 'Checkout credentials changed')
    action = payu.CHECKOUT_URL[payment.environment]
    inputs = ''.join(f'<input type="hidden" name="{escape(key)}" value="{escape(value, quote=True)}">' for key, value in fields.items())
    body = ('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<title>PayU checkout</title><h1>PayU checkout</h1><form method="post" action="{action}">'
            f'{inputs}<button>Pay ₹{escape(str(payment.amount_inr))}</button></form></html>')
    return HTMLResponse(body, headers={'Content-Security-Policy': f"default-src 'none'; form-action {action}; frame-ancestors 'none'; base-uri 'none'"})


async def read_callback(request):
    if request.headers.get('content-type', '').split(';', 1)[0].strip().lower() != 'application/x-www-form-urlencoded':
        raise HTTPException(415, 'Expected a PayU form')
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 32768:
            raise HTTPException(413, 'Callback too large')
    try:
        pairs = parse_qsl(raw.decode('utf-8'), keep_blank_values=True, max_num_fields=100, errors='strict')
    except ValueError:
        raise HTTPException(400, 'Invalid PayU form') from None
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise HTTPException(400, 'Duplicate PayU fields')
    return fields


def settle(db, fields):
    if not config.PAYU_MERCHANT_SALT or not payu.valid_callback(fields, config.PAYU_MERCHANT_SALT):
        raise HTTPException(400, 'Invalid PayU signature')
    payment = db.query(Payment).filter_by(txnid=fields.get('txnid'), environment=config.PAYU_ENV).first()
    if not payment:
        raise HTTPException(404, 'Payment not found')
    expected = payment.checkout_fields
    if (fields.get('key') != expected['key'] or payu.amount(fields.get('amount')) != payment.amount_inr
            or any(fields.get(key, '') != expected.get(key, '') for key in payu.SIGNED if key != 'amount')):
        raise HTTPException(400, 'PayU payment details differ')
    if fields['status'] not in {'success', 'failure', 'pending'}:
        raise HTTPException(400, 'Unexpected PayU status')
    if fields['status'] != 'success':
        if fields['status'] == 'failure':
            db.execute(update(Payment).where(Payment.id == payment.id, Payment.status == 'pending').values(status='failed'))
            db.commit()
        return payment_summary(payment)
    reference = fields.get('mihpayid', '')
    if not re.fullmatch(r'[0-9]{1,64}', reference):
        raise HTTPException(400, 'PayU reference missing')
    if payment.status == 'succeeded':
        if payment.payu_mihpayid != reference:
            raise HTTPException(409, 'PayU reference differs')
        return payment_summary(payment)
    if payment.environment == 'live' and not payu.verified_live_payment(payment, reference):
        raise HTTPException(409, 'PayU payment not confirmed')
    try:
        updated = db.execute(update(Payment).where(Payment.id == payment.id, Payment.status != 'succeeded').values(
            status='succeeded', payu_mihpayid=reference))
        if not updated.rowcount:
            db.expire(payment)
            if payment.payu_mihpayid != reference:
                raise HTTPException(409, 'PayU reference differs')
            return payment_summary(payment)
        now = datetime.now(timezone.utc)
        if payment.plan_type == 'business_pro':
            user = db.query(User).filter(User.id == payment.user_id).with_for_update().one()
            # Keep sandbox purchases from creating a live subscription when switching keys.
            if payment.environment == 'live':
                user.business_pro_until = max(now, utc(user.business_pro_until) if user.business_pro_until else now) + timedelta(days=30)
            else:
                user.business_pro_test_until = max(now, utc(user.business_pro_test_until) if user.business_pro_test_until else now) + timedelta(days=30)
        else:
            db.execute(update(Deal).where(Deal.id == payment.deal_id, Deal.business_id == payment.user_id).values(
                **{'is_boosted' if payment.environment == 'live' else 'is_test_boosted': True}))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Payment already associated') from None
    return payment_summary(payment)


@router.post('/webhook')
async def webhook(request: Request, db: Session = Depends(get_db)):
    return await run_in_threadpool(settle, db, await read_callback(request))


@router.post('/return', response_class=HTMLResponse)
async def browser_return(request: Request, db: Session = Depends(get_db)):
    payment = await run_in_threadpool(settle, db, await read_callback(request))
    url = 'wson://payment-return?' + urlencode({'txnid': payment['txnid']})
    return HTMLResponse('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">'
                        f'<title>WSON checkout</title><h1>Checkout received</h1><a href="{escape(url, quote=True)}">Return to WSON</a>'
                        '<p>You can also close this tab.</p></html>',
                        headers={'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"})
