"""Real Chromium admin flow, isolated local DB/server. Run as a script, not pytest."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request


def main():
    root = Path(__file__).resolve().parents[2]
    with tempfile.TemporaryDirectory(prefix='wson-admin-') as temp:
        os.environ['DATABASE_URL'] = f'sqlite:///{temp}/admin.db'
        os.environ['SECRET_KEY'] = 'browser-test-signing-key-only'
        os.environ['APP_ENV'] = 'development'
        os.environ['UPLOAD_DIR'] = f'{temp}/uploads'
        sys.path.insert(0, str(root / 'backend'))
        subprocess.run([sys.executable, '-m', 'alembic', '-c', str(root / 'backend/alembic.ini'), 'upgrade', 'head'], check=True)
        from database import SessionLocal
        from models import User, Post, Report
        from routers.auth import get_password_hash
        from datetime import date
        with SessionLocal() as db:
            for name, role, account in [('operator', 'admin', 'normal'), ('business', 'user', 'partner')]:
                db.add(User(username=name, email=f'{name}@example.com', full_name=name, dob=date(2000, 1, 1),
                    gender='Other', user_type=account, role=role, password_hash=get_password_hash('BrowserTest123')))
            db.flush()
            post = Post(user_id=2, content='<script>window.xss = true</script>', image_url='/uploads/default.jpg')
            db.add(post); db.flush()
            db.add(Report(reporter_id=1, target_type='post', target_id=post.id, reason='<img src=x onerror="window.xss=true"> Spam'))
            db.commit()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
        with open(f'{temp}/server.log', 'w') as log:
            server = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', str(port), '--no-access-log'], cwd=root / 'backend', stdout=log, stderr=log)
            try:
                url = f'http://127.0.0.1:{port}'
                for _ in range(100):
                    try:
                        with urllib.request.urlopen(url + '/health/ready', timeout=1) as response:
                            if response.status == 200: break
                    except OSError: time.sleep(.1)
                else: raise RuntimeError('Isolated test server did not become ready')
                from playwright.sync_api import sync_playwright, expect
                with sync_playwright() as playwright:
                    executable = os.getenv('WSON_CHROMIUM_PATH')
                    if not executable and Path('/usr/bin/chromium').is_file(): executable = '/usr/bin/chromium'
                    browser = playwright.chromium.launch(executable_path=executable, headless=True)
                    page = browser.new_page()
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.goto(url + '/admin')
                    page.get_by_label('Username or email').fill('business')
                    page.get_by_label('Password', exact=True).fill('BrowserTest123')
                    page.get_by_role('button', name='Sign in', exact=True).click()
                    expect(page.get_by_role('status')).to_contain_text('Staff access required')
                    page.get_by_label('Username or email').fill('operator')
                    page.get_by_label('Password', exact=True).fill('BrowserTest123')
                    page.get_by_role('button', name='Sign in', exact=True).click()
                    expect(page.locator('#identity')).to_contain_text('operator (admin)')
                    expect(page.locator('#analytics')).to_contain_text('daily active users')
                    expect(page.locator('#analytics')).to_contain_text('Not enough data')
                    expect(page.locator('#users')).to_contain_text('@business')
                    expect(page.locator('#commerce')).to_contain_text('QR redemptions: 0')
                    expect(page.locator('#business-queue')).to_contain_text('@business')
                    page.get_by_role('button', name='Pause city', exact=True).click()
                    expect(page.locator('#launch-cities')).to_contain_text('Pune · paused')
                    page.get_by_role('button', name='Launch city', exact=True).click()
                    expect(page.locator('#launch-cities')).to_contain_text('Pune · active')
                    page.on('dialog', lambda dialog: dialog.accept('Browser smoke verification'))
                    page.get_by_role('button', name='Verify business / college', exact=True).click()
                    expect(page.locator('#users')).to_contain_text('Verified')
                    page.get_by_role('button', name='Review text', exact=True).click()
                    expect(page.locator('#reports')).to_contain_text('<script>window.xss = true</script>')
                    assert page.evaluate('window.xss') is None
                    page.get_by_role('button', name='Review media', exact=True).click()
                    expect(page.get_by_alt_text('Reported post media')).to_be_visible()
                    page.get_by_role('button', name='Hide post', exact=True).click()
                    expect(page.get_by_role('status')).to_contain_text('Saved.')
                    page.get_by_role('button', name='Resolve', exact=True).click()
                    expect(page.locator('#reports')).to_contain_text('No open reports')
                    page.get_by_role('button', name='Refresh audit', exact=True).click()
                    expect(page.locator('#audit')).to_contain_text('user.verification')
                    expect(page.locator('#audit')).to_contain_text('report.resolve')
                    page.get_by_label('Catalog name', exact=True).fill('Browser College')
                    page.get_by_label('Catalog description', exact=True).fill('An administered campus catalog')
                    page.get_by_role('button', name='Save catalog item', exact=True).click()
                    expect(page.locator('#catalog')).to_contain_text('Browser College')
                    page.get_by_label('Community banner', exact=True).fill('Welcome to the Pune pilot')
                    page.get_by_label('Allow community publishing').uncheck()
                    page.get_by_role('button', name='Save configuration', exact=True).click()
                    expect(page.get_by_role('status')).to_contain_text('Registration remains free')
                    page.get_by_label('Plan name', exact=True).fill('Future partner plan')
                    page.get_by_label('Plan description', exact=True).fill('Planning only, no charges')
                    page.get_by_label('Future price in INR').fill('49')
                    page.get_by_role('button', name='Save plan definition', exact=True).click()
                    expect(page.locator('#plans')).to_contain_text('INR 49.00 / monthly · draft')
                    config = page.request.get(url + '/community/config').json()
                    assert config['billing_enabled'] is False and config['introductory_registration_free'] is True
                    assert config['community_posting_enabled'] is False
                    page.get_by_role('button', name='Refresh audit', exact=True).click()
                    expect(page.locator('#audit')).to_contain_text('plan.create')
                    expect(page.locator('#audit')).to_contain_text('post.media_review')
                    page.screenshot(path='/tmp/wson-admin-smoke.png', full_page=True)
                    page.set_viewport_size({'width': 412, 'height': 915})
                    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Admin layout overflows a mobile viewport'
                    page.screenshot(path='/tmp/wson-admin-mobile.png', full_page=True)
                    page.get_by_role('button', name='Sign out', exact=True).click()
                    expect(page.locator('#workspace')).to_be_hidden()
                    assert page.evaluate('Object.keys(localStorage).length') == 0
                    assert not errors, errors
                    browser.close()
                print('PASS: Chromium admin login/RBAC, verification, XSS-safe media moderation, catalogs/config/draft plans, audit, and signout')
            finally:
                server.terminate()
                server.wait(timeout=10)


if __name__ == '__main__':
    main()
