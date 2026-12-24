"""Narrow-viewport interaction/visual checks against the disposable browser fixture."""
from io import BytesIO
import os
from pathlib import Path
import re
import requests
from PIL import Image
from playwright.sync_api import expect


def prepare_ui_fixtures(request, token, api_url):
    image = BytesIO()
    Image.new('RGB', (300, 600), '#008080').save(image, 'PNG')
    response = requests.post(api_url + '/posts/upload', headers={'Authorization': 'Bearer ' + token},
                             files={'file': ('portrait.png', image.getvalue(), 'image/png')}, timeout=15)
    response.raise_for_status()
    media = response.json()['url']
    request('/posts/', token, {'content': 'Portrait preview', 'image_url': media})
    request('/posts/', token, {'content': 'Second photo', 'image_url': media})
    request('/posts/', token, {'content': 'Third photo', 'image_url': media})
    request('/posts/', token, {'content': 'Long text wraps: ' + 'WSONreadability' * 24})
    return media


def run_redesign_checks(page, request, recipient, sender, media_url):
    artifacts = Path(os.getenv('WSON_UI_ARTIFACT_DIR', '/tmp/wson-ui-artifacts'))
    artifacts.mkdir(parents=True, exist_ok=True)
    page.set_viewport_size({'width': 320, 'height': 780})

    def tab(name):
        page.get_by_role('tab', name=re.compile('^' + name)).click()

    def back():
        page.get_by_role('button', name='Go back', exact=True).last.click()

    def post_action_alignment():
        bar = page.get_by_test_id('post-actions').first
        buttons = bar.get_by_role('button').all()
        icons = bar.get_by_test_id('post-action-icon').all()
        assert len(buttons) == len(icons) == 6
        assert bar.bounding_box()['height'] <= 50, 'normal-size actions wrapped unexpectedly'
        boxes = [item.bounding_box() for item in icons]
        assert max(box['y'] for box in boxes) - min(box['y'] for box in boxes) < 1.5, 'action glyph baselines drifted'
        for button in buttons:
            box = button.bounding_box()
            assert box['width'] >= 48 and box['height'] >= 48
            counter = button.get_by_test_id('post-action-count')
            if counter.count():
                icon_box = button.get_by_test_id('post-action-icon').bounding_box()
                count_box = counter.bounding_box()
                assert abs(icon_box['x'] + icon_box['width'] / 2 - count_box['x'] - count_box['width'] / 2) < 1.5, 'counter not centered under its icon'

    def fits(label):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), label + ' document overflow'
        # Primary controls must remain inside the viewport (horizontal discovery lists intentionally scroll).
        for control in page.get_by_role('tab').all():
            box = control.bounding_box()
            if box:
                assert box['x'] >= -1 and box['x'] + box['width'] <= 321, label + ' clipped tab'

    expect(page.get_by_text(re.compile('^Long text wraps:')).first).to_be_visible()
    fits('Home')
    post_action_alignment()
    expect(page.get_by_role('button', name='Campus and local highlights', exact=True)).to_have_count(0)
    expect(page.get_by_role('img', name='Account category: Food & Cafe', exact=True).first).to_be_visible()
    page.screenshot(path=str(artifacts / 'home-light-320.png'))
    for label in ['Choose a reaction', 'Comment on post', 'Share post', 'Save post']:
        box = page.get_by_role('button', name=label, exact=True).first.bounding_box()
        assert box and box['width'] >= 48 and box['height'] >= 48, label + ' touch target'
        assert box['x'] >= -1 and box['x'] + box['width'] <= 321, label + ' horizontal overflow'
    page.get_by_role('button', name='Save post', exact=True).first.click()
    expect(page.get_by_role('button', name='Unsave post', exact=True).first).to_be_visible()
    assert request('/posts/saved', recipient)
    # Non-blocking confirmation sits above the tab bar, inside the narrow viewport.
    toast = page.get_by_test_id('wson-toast')
    expect(toast).to_have_text('Saved')
    toast_box = toast.bounding_box()
    tabs_top = max(item.bounding_box()['y'] for item in page.get_by_role('tab').all() if item.bounding_box())  # bottom navigation, not feed filters
    assert toast_box['x'] >= 0 and toast_box['x'] + toast_box['width'] <= 321, 'toast overflows horizontally'
    assert toast_box['y'] + toast_box['height'] <= tabs_top, f'toast overlaps the tab bar: toast={toast_box} tabs_top={tabs_top} viewport={page.viewport_size}'
    toast.click()
    expect(toast).to_have_count(0)
    page.set_viewport_size({'width': 320, 'height': 480})
    page.get_by_role('button', name='Choose a reaction', exact=True).first.click()
    page.get_by_role('button', name='Cancel', exact=True).scroll_into_view_if_needed()
    page.get_by_role('button', name='fire', exact=True).scroll_into_view_if_needed()
    page.get_by_role('button', name='fire', exact=True).click()
    page.set_viewport_size({'width': 320, 'height': 780})
    page.get_by_role('button', name='Comment on post', exact=True).first.click()
    comment = page.get_by_placeholder('Add a comment...', exact=True)
    expect(comment).to_be_visible()
    comment.fill('UI regression comment')
    page.get_by_role('button', name='Send comment', exact=True).click()
    expect(page.get_by_text('UI regression comment', exact=True)).to_be_visible()
    page.get_by_text('Reply', exact=True).first.click()
    replying = page.get_by_text(re.compile('^Replying to @')).first.bounding_box()
    reply_input = page.get_by_placeholder(re.compile('^Reply to @')).bounding_box()
    assert replying['y'] + replying['height'] <= reply_input['y'], 'reply banner overlaps the text field'
    page.get_by_role('button', name='Cancel reply', exact=True).click()
    back()
    post_action_alignment()

    tab('Create')
    composer = page.get_by_placeholder("What's on?", exact=True)
    expect(composer).to_be_visible()
    expect(page.get_by_role('button', name='Publish', exact=True)).to_be_disabled()
    composer.fill('A clear first post')
    expect(page.get_by_role('button', name='Publish', exact=True)).to_be_enabled()
    page.set_viewport_size({'width': 320, 'height': 480})
    composer.focus()
    page.get_by_role('button', name='Publish', exact=True).scroll_into_view_if_needed()
    fits('Composer at keyboard-sized height')
    page.screenshot(path=str(artifacts / 'composer-320.png'))
    page.get_by_role('button', name='Publish', exact=True).click()
    expect(page.get_by_role('button', name='Activity notifications', exact=True)).to_be_visible()
    assert any(row['content'] == 'A clear first post' for row in request('/posts/feed?mode=for_you&limit=30', recipient))
    tab('Search')
    page.set_viewport_size({'width': 320, 'height': 780})
    search = page.get_by_placeholder('People, colleges, places, opportunities', exact=True)
    search.fill('sender')
    sender_row = page.get_by_text('@sender', exact=True).first
    expect(sender_row).to_be_visible()
    fits('Explore search')
    sender_row.click()
    expect(page.get_by_text('Message', exact=True)).to_be_visible()
    page.get_by_text('Follow', exact=True).click()
    expect(page.get_by_role('button', name='Following', exact=True)).to_be_visible()
    page.get_by_role('button', name='Following', exact=True).click()
    expect(page.get_by_text('Follow', exact=True)).to_be_visible()
    page.get_by_text('Message', exact=True).click()
    message = page.get_by_placeholder('Message…', exact=True)
    expect(message).to_be_visible()
    message.fill('UI regression message')
    page.get_by_role('button', name='Send message', exact=True).click()
    expect(page.get_by_text('UI regression message', exact=True)).to_be_visible()
    assert any(row['content'] == 'UI regression message' for row in request('/chat/2', recipient))
    fits('Conversation')
    page.screenshot(path=str(artifacts / 'conversation-320.png'))
    back()
    back()
    tab('Profile')
    expect(page.get_by_text('Edit Profile', exact=True)).to_be_visible()
    fits('Profile')
    page.get_by_text('Grid', exact=True).click()
    expect(page.get_by_test_id('profile-grid-item')).to_have_count(3)
    tiles = page.get_by_test_id('profile-grid-item').all()
    boxes = [tile.bounding_box() for tile in tiles]
    assert max(box['y'] for box in boxes) - min(box['y'] for box in boxes) < 1.5
    assert all(abs(box['width'] - box['height']) < 1.5 for box in boxes), 'profile grid is not square'
    page.screenshot(path=str(artifacts / 'profile-grid-320.png'))
    page.get_by_text('Text', exact=True).click()
    page.screenshot(path=str(artifacts / 'profile-320.png'))
    # Browser text stress is not an Android fontScale/IME claim. Native adaptive
    # column decisions at 200%/300% are covered separately by layout unit tests.
    root = page.get_by_test_id('profile-screen').last
    root.evaluate("""root => {
      const nodes = [...root.querySelectorAll('div[dir="auto"],span[dir="auto"]')];
      root.__fontRestore = nodes.filter(el => !getComputedStyle(el).fontFamily.toLowerCase().includes('ionicons')).map(el => {
        const style = getComputedStyle(el);
        return {el, original:el.getAttribute('style'), font:parseFloat(style.fontSize), line:parseFloat(style.lineHeight)};
      });
      root.__fontRestore.forEach(({el,font,line}) => {el.style.fontSize = font * 2 + 'px'; el.style.lineHeight = (line || font * 1.4) * 2 + 'px';});
    }""")
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    assert root.evaluate("root => root.scrollWidth <= root.clientWidth + 1"), 'enlarged profile content overflow'
    page.screenshot(path=str(artifacts / 'profile-text200-browser.png'))
    root.evaluate("root => {root.__fontRestore.forEach(({el,original}) => {if(original === null) el.removeAttribute('style');else el.setAttribute('style',original);});delete root.__fontRestore;}")
    page.get_by_role('button', name='More options', exact=True).last.click()
    menu = page.get_by_test_id('profile-menu')
    menu.get_by_role('button', name='Settings', exact=True).scroll_into_view_if_needed()
    menu.get_by_role('button', name='Settings', exact=True).click()
    page.get_by_role('radio', name='dark appearance' , exact=True).click()
    expect(page.get_by_role('radio', name='dark appearance', exact=True)).to_be_checked()
    page.screenshot(path=str(artifacts / 'settings-dark-320.png'))
    back()
    tab('Home')
    expect(page.get_by_text(re.compile('^Long text wraps:')).first).to_be_visible()
    fits('Dark home')
    page.screenshot(path=str(artifacts / 'home-dark-320.png'))
    # Media must display the complete image rather than an implicit cover crop.
    image = page.locator(f'img[src*="{media_url}"]').first
    image.scroll_into_view_if_needed()
    expect(image).to_be_visible()
    assert image.evaluate("el => [...el.parentElement.children].some(child => getComputedStyle(child).backgroundSize === 'contain')")
    expect(image).to_have_js_property('complete', True)
    page.wait_for_function("url => { const el = [...document.images].find(img => img.src.includes(url)); return el && Math.abs(parseFloat(getComputedStyle(el.parentElement).aspectRatio) - .5) < .01; }", arg=media_url, timeout=5000)
    page.get_by_role('button', name='Messages', exact=True).click()
    expect(page.get_by_text('UI regression message', exact=False).first).to_be_visible()
    fits('Inbox')
    back()
    # Home is uncluttered; campus/local remains available from Explore.
    expect(page.get_by_role('button', name='Campus and local highlights', exact=True)).to_have_count(0)
    tab('Search')
    page.get_by_role('button', name=re.compile('Campus & local')).click()
    expect(page.get_by_placeholder('Search campus and local posts', exact=True)).to_be_visible()
    fits('Community')
    back()
    tab('Hotspot')
    fits('Hotspot fallback/list')
    tab('Profile')
    page.get_by_text('Settings', exact=True).last.click()
    page.get_by_role('radio', name='light appearance', exact=True).click()
    back()
    tab('Home')
    # Test nested real reposts after profile assertions so fixture counts remain stable.
    original = request('/posts/', recipient, {'content': 'Nested original ' + 'longusernameandtext ' * 8, 'image_url': media_url})
    request(f'/posts/{original["id"]}/shoutout', sender, {})
    tab('Search')
    tab('Home')
    nested = page.get_by_test_id('nested-repost').first
    expect(nested).to_be_visible()
    for width in [320, 360, 412, 680]:
        page.set_viewport_size({'width': width, 'height': 820})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Home {width}px overflow'
        post_action_alignment()
        box = nested.bounding_box()
        assert box['x'] >= 16 and box['x'] + box['width'] <= width - 15, 'nested card gutter'
        assert nested.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), 'nested content overflow'
    page.set_viewport_size({'width': 320, 'height': 780})
    print('PASS: 320px light/dark feed, reaction/save/comment, published composer post, search/profile, sent/persisted message, inbox, community and map fallback; 360/412/680px home.')


def run_account_checks(page):
    page.get_by_role('button', name='Go back', exact=True).last.click()
    page.get_by_role('tab', name=re.compile('^Profile')).click()
    page.get_by_text('Settings', exact=True).last.click()
    page.get_by_text('Log Out', exact=True).click()
    expect(page.get_by_role('textbox', name='Username or email', exact=True)).to_be_visible()
    page.get_by_text('Forgot password?', exact=True).click()
    expect(page.get_by_label('Account email', exact=True)).to_be_visible()
    page.get_by_text('Back to login', exact=True).click()
    page.get_by_text('Create an account', exact=True).click()
    page.get_by_text('Partner/Business', exact=True).click()
    expect(page.get_by_placeholder('Your Business Name', exact=True)).to_be_visible()
    expect(page.get_by_text(re.compile('^Business and college registration is free'))).to_be_visible()
    page.get_by_text('Login', exact=True).click()
    page.get_by_role('textbox', name='Username or email', exact=True).fill('business')
    page.get_by_placeholder('Password', exact=True).last.fill('BrowserTest123')
    page.get_by_role('button', name='Sign in', exact=True).click()
    page.get_by_role('tab', name=re.compile('^Profile')).click()
    expect(page.get_by_role('img', name='Account category: Food & Cafe', exact=True)).to_be_visible()
    expect(page.get_by_text('Business Account', exact=True)).to_have_count(0)
    print('PASS: logout, recovery navigation, free business signup UI and business-account login/profile.')


def run_reliability_checks(page, api_url):
    """Unreachable API: an honest offline notice appears, then clears once the server answers again."""
    def tab(name):
        page.get_by_role('tab', name=re.compile('^' + name)).click()
    blocked = lambda route: route.abort('internetdisconnected')
    page.route(api_url + '/**', blocked)
    tab('Search')
    notice = page.get_by_test_id('wson-offline')
    expect(notice).to_be_visible(timeout=30000)
    expect(notice).to_contain_text("You're offline or WSON can't be reached")
    artifacts = Path(os.getenv('WSON_UI_ARTIFACT_DIR', '/tmp/wson-ui-artifacts'))
    page.screenshot(path=str(artifacts / 'offline-notice-320.png'))
    page.unroute(api_url + '/**', blocked)
    page.get_by_role('button', name='Check connection again', exact=True).click()
    expect(notice).to_have_count(0, timeout=15000)
    tab('Home')
    print('PASS: unreachable API shows the offline notice; Retry clears it once the server answers.')
