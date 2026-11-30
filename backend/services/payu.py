"""PayU Hosted Checkout SHA-512 request and reverse-response protocol."""
from decimal import Decimal, InvalidOperation
import hashlib
import hmac
import json
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from fastapi import HTTPException

import config

UDF = ('udf1', 'udf2', 'udf3', 'udf4', 'udf5')
SIGNED = ('txnid', 'amount', 'productinfo', 'firstname', 'email', *UDF)
CHECKOUT_URL = {'test': 'https://test.payu.in/_payment', 'live': 'https://secure.payu.in/_payment'}
VERIFY_URL = {'test': 'https://test.payu.in/merchant/postservice?form=2',
              'live': 'https://info.payu.in/merchant/postservice.php?form=2'}


def sha512(parts):
    return hashlib.sha512('|'.join(parts).encode('utf-8')).hexdigest()


def request_hash(fields, salt):
    return sha512([fields['key'], *(fields.get(key, '') for key in SIGNED), *([''] * 5), salt])


def reverse_hash(fields, salt):
    product = ('email', 'firstname', 'productinfo', 'amount', 'txnid', 'key')
    parts = [salt, fields['status'], *([''] * 5), *(fields.get(key, '') for key in reversed(UDF)),
             *(fields[key] for key in product)]
    surcharge = fields.get('additionalCharges') or fields.get('additional_charges')
    return sha512(([surcharge] if surcharge else []) + parts)


def valid_callback(fields, salt):
    try:
        candidate = fields.get('hash', '')
        return len(candidate) == 128 and candidate.isascii() and hmac.compare_digest(reverse_hash(fields, salt), candidate.lower())
    except (KeyError, TypeError, AttributeError):
        return False


def amount(value):
    try:
        parsed = Decimal(value)
        if not parsed.is_finite() or not Decimal('0.01') <= parsed <= Decimal('999999.99') or parsed.as_tuple().exponent < -2:
            return None
        return parsed.quantize(Decimal('0.01'))
    except (InvalidOperation, TypeError, ValueError):
        return None


def price(plan):
    return amount(config.PAYU_PRO_AMOUNT_INR if plan == 'business_pro' else config.PAYU_BOOST_AMOUNT_INR)


def checkout_available():
    try:
        origin = urlsplit(config.PAYU_PUBLIC_BASE_URL)
        return bool(config.PAYU_MERCHANT_KEY and config.PAYU_MERCHANT_SALT and origin.scheme == 'https'
                    and origin.hostname and not (origin.username or origin.password or origin.query or origin.fragment or origin.path))
    except ValueError:
        return False


def verified_live_payment(payment, supplied_id):
    """The reverse hash does not cover the PayU reference or capture state."""
    fields = {'key': config.PAYU_MERCHANT_KEY, 'command': 'verify_payment', 'var1': payment.txnid}
    fields['hash'] = sha512([fields['key'], fields['command'], payment.txnid, config.PAYU_MERCHANT_SALT])
    try:
        request = Request(VERIFY_URL[payment.environment], data=urlencode(fields).encode(),
                          headers={'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded'})
        with urlopen(request, timeout=8) as response:
            data = json.loads(response.read(512 * 1024))
        detail = data['transaction_details'][payment.txnid]
        return (detail.get('status') == 'success' and detail.get('unmappedstatus') == 'captured'
                and str(detail.get('mihpayid')) == supplied_id
                and amount(str(detail.get('transaction_amount') or detail.get('amt'))) == payment.amount_inr)
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise HTTPException(503, 'Payment confirmation temporarily unavailable') from error
