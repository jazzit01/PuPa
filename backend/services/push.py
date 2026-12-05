"""Best-effort Expo alerts for committed notifications. Activity stays in the database."""
from concurrent.futures import ThreadPoolExecutor
import json
import logging
import os
from threading import BoundedSemaphore
from urllib.request import Request, urlopen

from sqlalchemy import event, select
from sqlalchemy.orm import Session

from models import Notification, PushToken, User

log = logging.getLogger(__name__)
pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix='expo-push')
slots = BoundedSemaphore(32)


def deliver(tokens, credential, body):
    try:
        for offset in range(0, len(tokens), 100):
            payload = [{'to': token, 'title': 'WSON', 'body': body}
                       for token in tokens[offset:offset + 100]]
            request = Request('https://exp.host/--/api/v2/push/send', data=json.dumps(payload).encode(),
                              headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {credential}'})
            with urlopen(request, timeout=5) as response:
                response.read(65536)
    except Exception:
        log.warning('Expo push delivery failed')
    finally:
        slots.release()


def submit_push(tokens, body='You have new activity'):
    credential = os.getenv('EXPO_PUSH_ACCESS_TOKEN')
    if tokens and credential and slots.acquire(blocking=False):
        pool.submit(deliver, sorted(tokens), credential, body)


@event.listens_for(Session, 'after_flush')
def collect(session, _):
    if not os.getenv('EXPO_PUSH_ACCESS_TOKEN'):
        return
    recipients = {item.receiver_id for item in session.new if isinstance(item, Notification) and item.receiver_id}
    if not recipients:
        return
    tokens = session.connection().execute(select(PushToken.token).join(User, User.id == PushToken.user_id).where(
        User.id.in_(recipients), User.is_active == True, PushToken.session_version == User.session_version)).scalars()
    session.info.setdefault('expo_push', set()).update(tokens)


@event.listens_for(Session, 'after_commit')
def dispatch(session):
    if session.in_nested_transaction():
        return
    tokens = session.info.pop('expo_push', set())
    submit_push(tokens)


@event.listens_for(Session, 'after_rollback')
def clear(session):
    session.info.pop('expo_push', None)
