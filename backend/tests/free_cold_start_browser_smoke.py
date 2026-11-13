"""Mocked cold-host browser UI acceptance, not a live-provider/device test.
Start Expo web on 8082 with WSON_ANDROID_STAGING=1, WSON_ANDROID_VERSION_CODE=1,
EXPO_PUBLIC_API_URL=https://wson-cold-test.onrender.com, EXPO_PUBLIC_APP_ENV=staging and EXPO_OFFLINE=1.
No database, user credentials or real Render requests are used.
"""
import json
from playwright.sync_api import sync_playwright, expect

ORIGIN = 'https://wson-cold-test.onrender.com'


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
        for scenario in ['cold', 'retry']:
            context = browser.new_context(viewport={'width':412,'height':915})
            page = context.new_page(); errors=[]; calls=[]
            page.on('pageerror', lambda error: errors.append(str(error)))
            def fulfill(route):
                request = route.request
                calls.append((request.url, request.method))
                assert request.url == ORIGIN + '/health/ready' and request.method == 'GET'
                headers={'Access-Control-Allow-Origin':'*'}
                if scenario == 'cold' and len(calls) == 1:
                    route.fulfill(status=503, headers=headers, body='waking')
                elif scenario == 'cold' and len(calls) == 2:
                    route.fulfill(status=200, headers=headers, content_type='text/html', body='<p>Temporary Render wake page</p>')
                elif scenario == 'retry' and len(calls) == 1:
                    route.fulfill(status=403, headers=headers, body='configuration unavailable')
                else:
                    route.fulfill(status=200, headers=headers, content_type='application/json', body=json.dumps({'status':'ready','environment':'staging'}))
            page.route(ORIGIN+'/**', fulfill)
            page.goto('http://localhost:8082', wait_until='domcontentloaded', timeout=120000)
            if scenario == 'cold':
                expect(page.get_by_text('Waking the free testing server… This can take a few minutes.', exact=True)).to_be_visible(timeout=30000)
            else:
                expect(page.get_by_role('button', name='Retry connection', exact=True)).to_be_visible(timeout=30000)
                page.screenshot(path='/tmp/wson-free-retry.png')
                page.get_by_role('button', name='Retry connection', exact=True).click()
            expect(page.get_by_placeholder('Username or email', exact=True)).to_be_visible(timeout=30000)
            assert len(calls) == (3 if scenario=='cold' else 2)
            assert not errors, errors
            page.screenshot(path=f'/tmp/wson-free-{scenario}-ready.png')
            print('PASS:',scenario,'UI reaches login after bounded GET-only readiness; no credentials or mutations sent')
            context.close()
        browser.close()


if __name__ == '__main__':
    main()
