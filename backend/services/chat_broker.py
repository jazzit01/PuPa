"""Best-effort chat events. The database remains the source of truth."""
import asyncio
from contextlib import asynccontextmanager, suppress
import hashlib
import hmac
import json
import logging
from uuid import uuid4

from redis.asyncio import Redis
from redis.exceptions import RedisError

logger = logging.getLogger(__name__)
CHANNEL = 'wson:chat:v1'


class ChatBroker:
    def __init__(self, redis_url, deliver, session_factory, namespace_key=None):
        self.redis_url = redis_url
        self.deliver = deliver
        self.session_factory = session_factory
        self.redis = None
        self.source = uuid4().hex
        self.channel = CHANNEL
        if namespace_key:
            digest = hmac.new(namespace_key.encode(), CHANNEL.encode(), hashlib.sha256).hexdigest()
            self.channel = f'{CHANNEL}:{digest[:32]}'

    async def publish(self, db, user_id, payload):
        await self.deliver(db, user_id, payload)
        if self.redis is not None:
            try:
                event = json.dumps({'source': self.source, 'user_id': user_id, 'payload': payload})
                await asyncio.wait_for(self.redis.publish(self.channel, event), timeout=2)
            except (RedisError, TimeoutError):
                logger.warning('Chat event could not be forwarded by Redis')

    async def listen(self):
        while True:
            try:
                async with self.redis.pubsub() as subscription:
                    await subscription.subscribe(self.channel)
                    async for message in subscription.listen():
                        if message['type'] != 'message':
                            continue
                        try:
                            event = json.loads(message['data'])
                            source, user_id, payload = event['source'], event['user_id'], event['payload']
                            if not isinstance(user_id, int) or not isinstance(payload, dict):
                                continue
                        except (ValueError, KeyError, TypeError):
                            continue
                        if source != self.source:
                            try:
                                with self.session_factory() as db:
                                    await self.deliver(db, user_id, payload)
                            except Exception:
                                logger.exception('Chat event delivery failed')
            except RedisError:
                logger.warning('Redis chat subscription interrupted; retrying')
                await asyncio.sleep(1)

    @asynccontextmanager
    async def lifespan(self):
        if not self.redis_url:
            yield
            return
        self.redis = Redis.from_url(self.redis_url, socket_connect_timeout=2, socket_timeout=None)
        listener = asyncio.create_task(self.listen())
        try:
            yield
        finally:
            listener.cancel()
            with suppress(asyncio.CancelledError):
                await listener
            await self.redis.aclose()
            self.redis = None
