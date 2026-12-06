"""Actual Expo Activity screen + isolated API regression. No staging/Neon access.

Run: /path/to/venv/bin/python backend/tests/notifications_browser_smoke.py
Requires frontend npm dependencies, Playwright and Chromium.
"""
import json
import os
import re
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request


def free_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def wait_ready(url, process):
    for _ in range(600):
        if process.poll() is not None:
            raise RuntimeError('Test server exited; inspect the test server log')
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(.2)
    raise RuntimeError('Test server did not become ready')


def main():
    root = Path(__file__).resolve().parents[2]
    api_port, web_port = free_port(), free_port()
    api_url, web_url = f'http://127.0.0.1:{api_port}', f'http://localhost:{web_port}'
    with tempfile.TemporaryDirectory(prefix='wson-notifications-') as temp:
        os.environ.update(DATABASE_URL=f'sqlite:///{temp}/test.db', SECRET_KEY='isolated-browser-test-only-signing-key',
                          APP_ENV='development', UPLOAD_DIR=f'{temp}/uploads', CORS_ORIGINS=web_url)
        sys.path.insert(0, str(root / 'backend'))
        from database import SessionLocal
        from models import CatalogItem, User
        from routers.auth import get_password_hash
        from datetime import date, datetime, timedelta, timezone
        subprocess.run([sys.executable, '-m', 'alembic', '-c', str(root / 'backend/alembic.ini'), 'upgrade', 'head'], check=True)
        with SessionLocal() as db:
            for name in ['recipient', 'sender', 'business']:
                db.add(User(username=name, email=f'{name}@example.com', full_name=name,
                            dob=date(2000, 1, 1), gender='Other', user_type='partner' if name == 'business' else 'normal', partner_details='Category: Food & Cafe' if name == 'business' else None, onboarding_complete=True,
                            college_name='Test Campus' if name == 'recipient' else None, is_verified_partner=name == 'business',
                            password_hash=get_password_hash('BrowserTest123')))
            db.commit()
        processes = []
        expo = None
        with open(f'{temp}/api.log', 'w+') as api_log, open(f'{temp}/expo.log', 'w+') as expo_log:
            try:
                api = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1',
                                        '--port', str(api_port), '--no-access-log', '--no-proxy-headers'],
                                       cwd=root / 'backend', stdout=api_log, stderr=api_log)
                processes.append(api)
                wait_ready(api_url + '/health/ready', api)
                env = {**os.environ, 'CI': '1', 'EXPO_OFFLINE': '1', 'EXPO_PUBLIC_API_URL': api_url,
                       'EXPO_PUBLIC_APP_ENV': 'development', 'WSON_ANDROID_STAGING': '0', 'WSON_ANDROID_TEST': '0', 'EXPO_NO_DOTENV': '1'}
                expo = subprocess.Popen(['npx', 'expo', 'start', '--web', '--clear', '--host', 'localhost', '--port', str(web_port)],
                                        cwd=root / 'frontend', env=env, stdout=expo_log, stderr=expo_log,
                                        start_new_session=True)
                processes.append(expo)
                wait_ready(web_url, expo)

                def request(path, token=None, data=None, form=False):
                    headers = {'Authorization': f'Bearer {token}'} if token else {}
                    body = None
                    if data is not None:
                        headers['Content-Type'] = 'application/x-www-form-urlencoded' if form else 'application/json'
                        body = (urllib.parse.urlencode(data) if form else json.dumps(data)).encode()
                    with urllib.request.urlopen(urllib.request.Request(api_url + path, data=body, headers=headers)) as response:
                        return json.load(response)

                recipient = request('/auth/token', data={'username': 'recipient', 'password': 'BrowserTest123'}, form=True)['access_token']
                sender = request('/auth/token', data={'username': 'sender', 'password': 'BrowserTest123'}, form=True)['access_token']
                post = request('/posts/', recipient, {'content': 'Notification browser regression'})['id']
                request(f'/posts/{post}/reaction', sender, {'reaction': 'like'})
                request(f'/posts/{post}/comment', sender, {'content': 'Hello from another account'})
                from ui_redesign_checks import prepare_ui_fixtures, run_redesign_checks, run_account_checks, run_squad_and_radar_checks
                media_url = prepare_ui_fixtures(request, recipient, api_url)
                business = request('/auth/token', data={'username': 'business', 'password': 'BrowserTest123'}, form=True)['access_token']
                request('/posts/', business, {'content': 'Business category icon regression'})
                from playwright.sync_api import sync_playwright, expect
                with sync_playwright() as playwright:
                    executable = os.getenv('WSON_CHROMIUM_PATH') or ('/usr/bin/chromium' if Path('/usr/bin/chromium').is_file() else None)
                    browser = playwright.chromium.launch(executable_path=executable, headless=True)
                    page = browser.new_page()
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.route('https://via.placeholder.com/**', lambda route: route.fulfill(
                        content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"/>'))
                    # RN Android Image supports source.headers; RN web does not. Scope the
                    # browser equivalent to this test API's protected uploads only.
                    page.route(api_url + '/uploads/**', lambda route: route.continue_(headers={**route.request.headers, 'Authorization': 'Bearer ' + recipient}))
                    page.goto(web_url, timeout=60000)
                    page.set_viewport_size({'width': 360, 'height': 640})
                    identifier = page.get_by_placeholder('Username or email', exact=True)
                    password = page.get_by_placeholder('Password', exact=True)
                    sign_in = page.get_by_role('button', name='Sign in', exact=True)
                    expect(sign_in).to_be_disabled()
                    identifier.fill('  recipient  ')
                    password.fill('x')
                    expect(sign_in).to_be_enabled()
                    sign_in.click()
                    expect(page.get_by_role('alert')).to_have_text('Incorrect username or password')
                    expect(sign_in).to_be_enabled()
                    timeout_attempts = []
                    token_url = api_url + '/auth/token'
                    def time_out_login(route):
                        timeout_attempts.append(route.request.method)
                        route.fulfill(status=504, content_type='application/json', body='{}',
                                      headers={'Access-Control-Allow-Origin': web_url})
                    page.route(token_url, time_out_login)
                    sign_in.click()
                    expect(page.get_by_role('alert')).to_have_text('The server took too long to respond. Try again.')
                    expect(sign_in).to_be_enabled()
                    assert timeout_attempts == ['POST', 'POST']
                    page.unroute(token_url, time_out_login)
                    password.focus()
                    page.get_by_text('Create an account', exact=True).click()
                    expect(page.get_by_text('Login', exact=True)).to_be_visible()
                    page.get_by_text('Login', exact=True).click()
                    page.get_by_role('textbox', name='Username or email', exact=True).fill('  @recipient  ')
                    password.last.fill('BrowserTest123')
                    sign_in.click()
                    bell = page.get_by_role('button', name='Activity notifications', exact=True)
                    expect(bell).to_be_visible(timeout=60000)
                    run_redesign_checks(page, request, recipient, sender, media_url)
                    run_squad_and_radar_checks(page, request, recipient, sender)
                    # A network failure must show Retry, never a false empty state.
                    def fail_list(route):
                        route.fulfill(status=503, content_type='application/json', body='{"detail":"Unavailable"}',
                                      headers={'Access-Control-Allow-Origin': web_url})
                    page.route('**/notifications/', fail_list)
                    bell.click()
                    expect(page.get_by_text('Could not load activity. Please try again.', exact=True)).to_be_visible()
                    expect(page.get_by_text('No activity here yet.', exact=True)).to_have_count(0)
                    page.unroute('**/notifications/', fail_list)
                    page.get_by_role('button', name='Retry', exact=True).click()
                    liked = page.get_by_text('@sender liked your post', exact=True)
                    commented = page.get_by_text('@sender commented on your post', exact=True)
                    expect(liked).to_be_visible()
                    expect(commented).to_be_visible()
                    page.get_by_role('button', name='Likes', exact=True).click()
                    expect(liked).to_be_visible()
                    expect(commented).to_have_count(0)
                    page.get_by_role('button', name='Comments', exact=True).click()
                    expect(commented).to_be_visible()
                    expect(liked).to_have_count(0)
                    page.get_by_role('button', name='All', exact=True).click()
                    # Failed writes must not erase unread rows locally.
                    def fail_read(route):
                        route.fulfill(status=503, content_type='application/json', body='{}',
                                      headers={'Access-Control-Allow-Origin': web_url})
                    page.route('**/notifications/mark_all_read', fail_read)
                    page.get_by_role('button', name='Read all', exact=True).click()
                    expect(page.get_by_text('Could not mark activity as read. Please try again.', exact=True)).to_be_visible()
                    page.get_by_role('button', name='Unread', exact=True).click()
                    expect(liked).to_be_visible()
                    expect(commented).to_be_visible()
                    assert request('/notifications/unread_count', recipient)['count'] == 2
                    page.unroute('**/notifications/mark_all_read', fail_read)
                    page.get_by_role('button', name='Read all', exact=True).click()
                    expect(page.get_by_text('No activity here yet.', exact=True)).to_be_visible()
                    assert request('/notifications/unread_count', recipient)['count'] == 0
                    page.get_by_role('button', name='All', exact=True).click()
                    expect(liked).to_be_visible()
                    expect(commented).to_be_visible()
                    run_account_checks(page)
                    assert not errors, errors
                    ping_page = browser.new_page()
                    ping_page.goto(web_url, timeout=60000)
                    ping_page.get_by_placeholder('Username or email', exact=True).fill('sender')
                    ping_page.get_by_placeholder('Password', exact=True).fill('BrowserTest123')
                    ping_page.get_by_role('button', name='Sign in', exact=True).click()
                    ping_page.get_by_role('button', name='Chats', exact=True).click()
                    expect(ping_page.get_by_role('heading', name='Ping Requests')).to_be_visible()
                    ping_page.get_by_role('button', name='Accept', exact=True).click()
                    expect(ping_page.get_by_role('heading', name='Ping Requests')).to_have_count(0)
                    ping_page.get_by_text('UI regression message', exact=True).click()
                    expect(ping_page.get_by_text('Connected', exact=True)).to_be_visible()
                    ping_page.get_by_role('button', name='Vanish mode').click()
                    expect(ping_page.get_by_text('Vanish · On', exact=True)).to_be_visible()
                    ping_page.get_by_placeholder('Message…', exact=True).fill('A one-day ping')
                    with ping_page.expect_response(lambda response: response.url == api_url + '/chats/ping' and response.request.method == 'POST'):
                        ping_page.get_by_role('button', name='Send message').click()
                    expect(ping_page.get_by_text('A one-day ping', exact=True)).to_be_visible()
                    assert next(row for row in request('/chat/1', sender) if row['content'] == 'A one-day ping')['expires_at']
                    recipient_auth = request('/auth/token', data={'username': 'recipient', 'password': 'BrowserTest123'}, form=True)['access_token']
                    block_request = urllib.request.Request(api_url + '/safety/blocks/2', method='PUT',
                                                          headers={'Authorization': 'Bearer ' + recipient_auth})
                    with urllib.request.urlopen(block_request) as response:
                        assert response.status == 200
                    expect(ping_page.get_by_text('Ping unavailable', exact=True)).to_be_visible(timeout=4500)
                    expect(ping_page.get_by_text('A one-day ping', exact=True)).to_have_count(0)
                    expect(ping_page.get_by_placeholder('Message…', exact=True)).to_have_count(0)
                    ping_page.close()
                    print('PASS: Ping Requests, Vanish, and live thread revocation on block.')
                    deal = request('/deals', business, {
                        'title': 'Coffee for friends', 'discount_label': '30% off', 'latitude': 18.5204,
                        'longitude': 73.8567, 'radius_km': 1, 'max_claims': 2,
                        'expires_at': (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
                    })
                    path = f"/deals/{deal['id']}"
                    passes = []
                    for username in ('recipient', 'sender'):
                        visitor = browser.new_page(permissions=[])
                        visitor.add_init_script("window.open = url => { window.wsonSharedDeal = url; };")
                        visitor.goto(web_url + path, timeout=60000)
                        visitor.get_by_placeholder('Username or email', exact=True).fill(username)
                        visitor.get_by_placeholder('Password', exact=True).fill('BrowserTest123')
                        visitor.get_by_role('button', name='Sign in', exact=True).click()
                        expect(visitor.get_by_text(deal['title'], exact=True)).to_be_visible(timeout=20000)
                        visitor.get_by_role('button', name='Share to WhatsApp').click()
                        shared = urllib.parse.urlsplit(visitor.evaluate('window.wsonSharedDeal'))
                        assert shared.netloc == 'wa.me'
                        assert f'https://wson.app{path}' in urllib.parse.parse_qs(shared.query)['text'][0]
                        with visitor.expect_response(lambda response: response.url == api_url + path + '/claim') as claimed:
                            visitor.get_by_role('button', name='Grab Pass', exact=True).click()
                        expect(visitor.get_by_label('Show this single-use QR pass at checkout')).to_be_visible()
                        result = claimed.value.json()
                        assert result['deal_id'] == deal['id']
                        passes.append(result['qr_token'])
                        visitor.close()
                    assert len(set(passes)) == 2
                    print('PASS: shared deal opens after sign-in and each visitor claims their own QR without GPS.')
                    with SessionLocal.begin() as db:
                        campus = CatalogItem(kind='college', name='Test Campus')
                        db.add(campus)
                        db.flush()
                        member = db.query(User).filter_by(username='sender').one()
                        member.student_campus_id = campus.id
                        member.student_verified_at = datetime.now(timezone.utc)
                    visitor = browser.new_page()
                    visitor.goto(web_url, timeout=60000)
                    visitor.get_by_placeholder('Username or email', exact=True).fill('sender')
                    visitor.get_by_placeholder('Password', exact=True).fill('BrowserTest123')
                    visitor.get_by_role('button', name='Sign in', exact=True).click()
                    badge = visitor.get_by_role('button', name='Test Campus #1, Campus Buzz leaderboard')
                    badge.click(timeout=20000)
                    expect(visitor.get_by_role('heading', name='Campus Buzz')).to_be_visible()
                    visitor.get_by_role('button', name='Done').click()
                    expect(badge).to_have_count(0)
                    visitor.get_by_test_id('tab-Create').click()
                    visitor.get_by_role('button', name='Add Rate').click()
                    visitor.get_by_placeholder('What should we rate?').fill('Rate the campus cafe')
                    visitor.get_by_role('button', name='Post', exact=True).click()
                    expect(visitor.get_by_text('Rate the campus cafe', exact=True)).to_be_visible()
                    visitor.get_by_role('slider', name='Rate from 1 to 10').click(position={'x': 16, 'y': 20})
                    expect(visitor.get_by_text(re.compile(r'/10 · 1 rating$'))).to_be_visible()
                    visitor.get_by_test_id('tab-Create').click()
                    visitor.get_by_role('button', name='Add Ask').click()
                    visitor.get_by_placeholder('Ask a question').fill('Best cafe snack?')
                    visitor.get_by_role('button', name='Post', exact=True).click()
                    visitor.get_by_placeholder('Your answer').fill('Samosa')
                    visitor.get_by_role('button', name='Answer', exact=True).click()
                    expect(visitor.get_by_text('Samosa', exact=True)).to_be_visible()
                    visitor.get_by_test_id('tab-Create').click()
                    visitor.get_by_role('button', name='Add Duel').click()
                    visitor.get_by_placeholder('Question (optional)').fill('Team tea or coffee?')
                    visitor.get_by_placeholder('Option 1').fill('Tea')
                    visitor.get_by_placeholder('Option 2').fill('Coffee')
                    visitor.get_by_role('button', name='Post', exact=True).click()
                    visitor.get_by_role('button', name='Tea', exact=True).click()
                    expect(visitor.get_by_text('Tea · 100%', exact=True)).to_be_visible()
                    print('PASS: Compose and interact with Rate, Ask and Duel attachments.')
                    visitor.close()
                    print('PASS: the ephemeral Campus Buzz pill opens the live leaderboard.')
                    browser.close()
                print('PASS: Activity loads likes/comments, filters, retries failures, and confirms read state.')
            except Exception:
                for name, log in [('API', api_log), ('Expo', expo_log)]:
                    log.flush(); log.seek(0)
                    print(f'{name} test log:\n{log.read()[-4000:]}', file=sys.stderr)
                raise
            finally:
                import signal
                for process in reversed(processes):
                    if process is expo:
                        os.killpg(process.pid, signal.SIGTERM)
                    else:
                        process.terminate()
                    try:
                        process.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        process.kill(); process.wait()


if __name__ == '__main__':
    main()
