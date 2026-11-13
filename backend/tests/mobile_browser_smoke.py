"""Private browser journeys against a running dedicated test API and Expo web.
Run through deployment/test_environment.py exec; requires Chromium and local ports 8000/8081.
Not a native device acceptance test. Creates then removes explicitly labeled fixture content.
"""
import os
from playwright.sync_api import sync_playwright, expect


def main():
    if os.environ.get('APP_ENV') != 'test' or not os.environ.get('WSON_TEST_PASSWORD'):
        raise SystemExit('Use the separate test environment wrapper; no production credentials accepted')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('WSON_CHROMIUM', '/usr/bin/chromium'), headless=True, args=['--no-sandbox'])
        for persona in ('student', 'cafe', 'shop', 'college', 'coaching', 'business'):
            context = browser.new_context(viewport={'width': 412, 'height': 915})
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto('http://localhost:8081', wait_until='networkidle', timeout=120000)
            page.get_by_placeholder('Username or email', exact=True).fill('test_' + persona)
            page.get_by_placeholder('Password', exact=True).fill(os.environ['WSON_TEST_PASSWORD'])
            with page.expect_response(lambda response: response.url.endswith('/auth/token') and response.request.method == 'POST') as logged_in:
                page.get_by_text('Sign in', exact=True).click()
            assert logged_in.value.status == 200
            token = logged_in.value.json()['access_token']
            headers = {'Authorization': 'Bearer ' + token}
            # Either onboarding or Home is reached, without timing-dependent fixed sleeps.
            expect(page.get_by_text('Make it yours', exact=True).or_(page.get_by_text('Campus & local', exact=True))).to_be_visible(timeout=30000)
            if page.get_by_text('Make it yours', exact=True).count():
                page.get_by_text('Make it yours', exact=True).click()
            expect(page.get_by_text('Campus & local', exact=True)).to_be_visible(timeout=30000)
            for tab in ('Explore', 'Create', 'Hotspot', 'Profile', 'Home'):
                page.get_by_role('tab', name=tab, exact=True).click()
                expect(page.get_by_role('tab', name=tab, exact=True)).to_have_attribute('aria-selected', 'true')
            page.get_by_role('button', name='Saved', exact=True).click()
            expect(page.get_by_text('Showing saved · Show all', exact=True)).to_be_visible(timeout=15000)
            page.get_by_text('← Back', exact=True).click()
            if persona == 'student':
                page.get_by_role('tab', name='Create', exact=True).click()
                page.get_by_placeholder('Drop a line people will feel.', exact=True).fill('TEST ONLY — browser acceptance post')
                post_id = None
                try:
                    with page.expect_response(lambda response: '/posts/' in response.url and response.request.method == 'POST') as published:
                        page.get_by_text('Publish', exact=True).click()
                    assert published.value.status in (200, 201)
                    post_id = published.value.json()['id']
                    expect(page.get_by_text('TEST ONLY — browser acceptance post', exact=True).first).to_be_visible(timeout=15000)
                finally:
                    if post_id:
                        assert context.request.delete(f'http://localhost:8000/posts/{post_id}', headers=headers).ok
            else:
                page.get_by_role('tab', name='Profile', exact=True).click()
                page.get_by_text('Edit Profile', exact=True).click()
                page.get_by_label('Public business contact', exact=True).fill('TEST ONLY — contact@example.invalid')
                with page.expect_response(lambda response: response.url.endswith('/users/me') and response.request.method == 'PUT') as saved:
                    page.get_by_text('Done', exact=True).click()
                assert saved.value.status == 200
                profile = context.request.get('http://localhost:8000/users/me', headers=headers).json()
                assert profile['contact_details'] == 'TEST ONLY — contact@example.invalid'
                assert profile['is_verified_partner'] is False
                assert context.request.get('http://localhost:8000/admin/api/me', headers=headers).status == 403
            assert not errors, errors
            page.screenshot(path=f'/tmp/wson-{persona}-browser.png', full_page=True)
            print(f'PASS: labeled test_{persona} login/onboarding, five tabs, saved discovery and ' + ('text publishing/removal' if persona == 'student' else 'business contact form; no verification/admin grant'))
            context.close()
        browser.close()


if __name__ == '__main__':
    main()
