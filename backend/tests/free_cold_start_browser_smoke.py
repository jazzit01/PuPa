"""Verify the signed-out staging startup stays independent of backend readiness.

Start Expo web with EXPO_PUBLIC_API_URL=https://wson-cold-test.onrender.com and
EXPO_PUBLIC_APP_ENV=staging. No real provider or account is used.
"""
import os

from playwright.sync_api import expect, sync_playwright

ORIGIN = 'https://wson-cold-test.onrender.com'
WEB_URL = os.getenv('WSON_WEB_URL', 'http://localhost:8095')


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
        page = browser.new_page(viewport={'width': 412, 'height': 915})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        requests = []

        def offline(route):
            requests.append(route.request.url)
            route.abort('internetdisconnected')

        page.route(ORIGIN + '/**', offline)
        page.goto(WEB_URL, wait_until='domcontentloaded', timeout=120000)
        expect(page.get_by_placeholder('Username or email', exact=True)).to_be_visible(timeout=10000)
        expect(page.get_by_role('button', name='Sign in', exact=True)).to_be_visible()
        assert not requests, requests
        assert not errors, errors
        print('PASS: staging reaches Login without probing an offline backend')
        browser.close()


if __name__ == '__main__':
    main()
