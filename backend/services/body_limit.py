from starlette.exceptions import HTTPException


class BodyLimitMiddleware:
    """Bound request bodies, including chunked uploads, before parser spooling grows unbounded."""
    def __init__(self, app, limit=24 * 1024 * 1024):
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        received = 0
        async def bounded_receive():
            nonlocal received
            message = await receive()
            if message['type'] == 'http.request':
                received += len(message.get('body', b''))
                if received > self.limit:
                    raise HTTPException(413, 'Request body is too large')
            return message
        await self.app(scope, bounded_receive, send)
