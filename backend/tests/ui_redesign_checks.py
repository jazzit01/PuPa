"""Narrow-viewport interaction/visual checks against the disposable browser fixture."""
from io import BytesIO
import os
from pathlib import Path
import re
import subprocess
import tempfile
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
    with tempfile.TemporaryDirectory() as folder:
        clip = Path(folder) / 'clip.mp4'
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'lavfi', '-i',
                        'color=c=teal:s=64x64:d=2', '-c:v', 'libx264', '-threads', '2', str(clip)], check=True)
        with clip.open('rb') as video:
            response = requests.post(api_url + '/posts/upload-video', headers={'Authorization': 'Bearer ' + token},
                                     files={'file': ('clip.mp4', video, 'video/mp4')}, timeout=20)
        response.raise_for_status()
        request('/posts/', token, {'content': 'Viewport clip', 'video_url': response.json()['url']})
    return media


def run_redesign_checks(page, request, recipient, sender, media_url):
    artifacts = Path(os.getenv('WSON_UI_ARTIFACT_DIR', '/tmp/wson-ui-artifacts'))
    artifacts.mkdir(parents=True, exist_ok=True)
    page.set_viewport_size({'width': 320, 'height': 780})

    def tab(name):
        page.get_by_role('tab', name=re.compile('^' + name)).click()

    def profile():
        tab('Inbox & Profile')
        page.get_by_role('button', name='My profile', exact=True).click()

    def back():
        page.get_by_role('button', name='Go back', exact=True).last.click()

    def post_action_alignment():
        bar = page.get_by_test_id('post-actions').first
        buttons = bar.get_by_role('button').all()
        icons = bar.get_by_test_id('post-action-icon').all()
        assert len(buttons) == len(icons) and 3 <= len(buttons) <= 4
        assert bar.bounding_box()['height'] <= 60, 'normal-size actions wrapped unexpectedly'
        boxes = [item.bounding_box() for item in icons]
        assert max(box['y'] for box in boxes) - min(box['y'] for box in boxes) < 1.5, 'action glyph baselines drifted'
        for button in buttons:
            box = button.bounding_box()
            assert box['width'] >= 48 and box['height'] >= 48

    def fits(label):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), label + ' document overflow'
        # Primary controls must remain inside the viewport (horizontal discovery lists intentionally scroll).
        for control in page.get_by_role('tab').all():
            box = control.bounding_box()
            if box:
                assert box['x'] >= -1 and box['x'] + box['width'] <= 321, label + ' clipped tab'

    expect(page.get_by_text(re.compile('^Long text wraps:')).first).to_be_visible()
    fits('Home')
    expect(page.get_by_test_id('feed-location')).to_have_text('Test Campus')
    expect(page.get_by_role('heading', name='WSON', exact=True)).to_be_visible()
    for destination in ('Campus', 'Nearby'):
        page.get_by_role('tab', name=destination, exact=True).click()
        expect(page.get_by_role('tab', name=destination, exact=True)).to_have_attribute('aria-selected', 'true')
    page.get_by_role('tab', name='For You', exact=True).click()
    expect(page.get_by_text(re.compile('^Long text wraps:')).first).to_be_visible()
    for route in ('Home', 'Hotspot', 'Create', 'Explore', 'InboxTab'):
        expect(page.get_by_test_id(f'tab-{route}')).to_have_text('')
    post_action_alignment()
    expect(page.get_by_role('button', name='Campus and local highlights', exact=True)).to_have_count(0)
    expect(page.get_by_role('img', name='Account category: Food & Cafe', exact=True).first).to_be_visible()
    page.screenshot(path=str(artifacts / 'home-light-320.png'))
    for label in ['Vibe', 'Reply', 'Shoutout']:
        box = page.get_by_role('button', name=label, exact=True).first.bounding_box()
        assert box and box['width'] >= 48 and box['height'] >= 48, label + ' touch target'
        assert box['x'] >= -1 and box['x'] + box['width'] <= 321, label + ' horizontal overflow'

    def post_menu():
        page.get_by_role('button', name='Post options', exact=True).first.click()

    post_menu()
    with page.expect_response(re.compile(r'/posts/\d+/save$')):
        page.get_by_role('button', name='save', exact=True).click()
    post_menu()
    expect(page.get_by_role('button', name='unsave', exact=True)).to_be_visible()
    assert request('/posts/saved', recipient)
    # Hold the unsave response to verify the pending UI and then force a rollback.
    held = []
    save_path = re.compile(r'/posts/\d+/save$')
    page.route(save_path, lambda route: held.append(route))
    page.get_by_role('button', name='unsave', exact=True).click()
    post_menu()
    expect(page.get_by_role('button', name='save', exact=True)).to_be_visible()
    assert held
    held[0].fulfill(status=500, content_type='application/json', body='{}')
    expect(page.get_by_text('save failed', exact=True)).to_be_visible()
    expect(page.get_by_role('button', name='unsave', exact=True)).to_be_visible()
    page.unroute(save_path)
    page.get_by_role('button', name='close', exact=True).click()

    page.set_viewport_size({'width': 320, 'height': 480})
    post_menu()
    page.get_by_role('button', name='choose vibe', exact=True).click()
    page.get_by_role('button', name='fire', exact=True).scroll_into_view_if_needed()
    page.get_by_role('button', name='fire', exact=True).click()
    page.set_viewport_size({'width': 320, 'height': 780})
    page.get_by_role('button', name='Reply', exact=True).first.click()
    expect(page.get_by_role('heading', name='Replies', exact=True)).to_be_visible()
    comment = page.get_by_placeholder('Add a comment...', exact=True)
    expect(comment).to_be_visible()
    comment.fill('UI regression comment')
    comment_path = re.compile(r'/posts/\d+/comment$')
    held_comments = []
    page.route(comment_path, lambda route: held_comments.append(route))
    page.screenshot(path=str(artifacts / 'replies-320.png'))
    page.get_by_role('button', name='Send comment', exact=True).click()
    expect(page.get_by_text('UI regression comment', exact=True)).to_be_visible()
    assert held_comments
    held_comments[0].continue_()
    page.unroute(comment_path)
    page.get_by_text('Reply', exact=True).first.click()
    replying = page.get_by_text(re.compile('^Replying to @')).first.bounding_box()
    reply_input = page.get_by_placeholder(re.compile('^Reply to @')).bounding_box()
    assert replying['y'] + replying['height'] <= reply_input['y'], 'reply banner overlaps the text field'
    page.get_by_role('button', name='Cancel reply', exact=True).click()
    back()
    post_action_alignment()

    tab('Composer')
    composer = page.get_by_placeholder("What’s on your mind?", exact=True)
    expect(composer).to_be_visible()
    expect(page.get_by_role('button', name='Post', exact=True)).to_be_disabled()
    page.get_by_role('button', name='Project Idea', exact=True).click()
    expect(page.get_by_placeholder('Pitch your idea…', exact=True)).to_be_visible()
    page.get_by_role('button', name='Media', exact=True).click()
    expect(page.get_by_role('button', name='Choose photo', exact=True)).to_be_visible()
    page.get_by_role('button', name='Thought', exact=True).click()
    composer.fill('A clear first post')
    expect(page.get_by_role('button', name='Post', exact=True)).to_be_enabled()
    page.set_viewport_size({'width': 320, 'height': 480})
    composer.focus()
    page.get_by_role('button', name='Post', exact=True).scroll_into_view_if_needed()
    fits('Composer at keyboard-sized height')
    page.screenshot(path=str(artifacts / 'composer-320.png'))
    page.get_by_role('button', name='Post', exact=True).click()
    expect(page.get_by_role('button', name=re.compile('^Activity notifications'))).to_be_visible()
    assert any(row['content'] == 'A clear first post' for row in request('/posts/feed?mode=for_you&limit=30', recipient))
    tab('Collab & Deals')
    page.set_viewport_size({'width': 320, 'height': 780})
    search = page.get_by_placeholder('Search WSON', exact=True)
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
    message_path = re.compile(r'/chat/2$')
    held_messages = []
    def chat_route(route):
        if route.request.method == 'POST':
            held_messages.append(route)
        else:
            route.continue_()
    page.route(message_path, chat_route)
    page.get_by_role('button', name='Send message', exact=True).click()
    expect(page.get_by_text('UI regression message', exact=True)).to_be_visible()
    assert held_messages
    with page.expect_response(lambda response: response.request.method == 'POST' and message_path.search(response.url)):
        held_messages[0].continue_()
    page.unroute(message_path)
    assert any(row['content'] == 'UI regression message' for row in request('/chat/2', recipient))
    fits('Conversation')
    page.screenshot(path=str(artifacts / 'conversation-320.png'))
    back()
    back()
    profile()
    expect(page.get_by_text('Edit Profile', exact=True)).to_be_visible()
    fits('Profile')
    page.get_by_text('Grid', exact=True).click()
    expect(page.get_by_test_id('profile-grid-item')).to_have_count(4)
    tiles = page.get_by_test_id('profile-grid-item').all()
    boxes = [tile.bounding_box() for tile in tiles[:3]]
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
    back()
    tab('Home')
    expect(page.get_by_text(re.compile('^Long text wraps:')).first).to_be_visible()
    fits('Dark home')
    page.screenshot(path=str(artifacts / 'home-dark-320.png'))
    photo = page.get_by_test_id('feed-photo-frame').first
    photo.scroll_into_view_if_needed()
    expect(photo.get_by_role('img', name='Post photo')).to_be_visible()
    box = photo.bounding_box()
    assert abs(box['width'] / box['height'] - 16 / 9) < .02
    media_card = page.get_by_test_id('post-card').filter(has=page.locator('[data-testid="feed-photo-frame"]')).first
    expect(media_card.get_by_role('button', name='Vibe', exact=True)).to_be_visible()
    held_vibes = []
    reaction_path = re.compile(r'/posts/\d+/reaction$')
    page.route(reaction_path, lambda route: held_vibes.append(route))
    photo.dblclick()
    expect(media_card.get_by_role('button', name='Remove vibe', exact=True)).to_be_visible()
    assert held_vibes
    held_vibes[0].fulfill(status=500, content_type='application/json', body='{}')
    expect(media_card.get_by_role('button', name='Vibe', exact=True)).to_be_visible()
    expect(page.get_by_text('vibe failed', exact=True)).to_be_visible()
    page.unroute(reaction_path)
    clip = page.get_by_test_id('feed-clip-frame').first
    clip.scroll_into_view_if_needed()
    video = clip.locator('video')
    expect(video).to_have_js_property('muted', True)
    expect(video).to_have_js_property('paused', False)
    expect(video).to_have_js_property('controls', False)
    clip.get_by_role('button', name='Unmute clip').click()
    expect(video).to_have_js_property('muted', False)
    page.get_by_test_id('feed-photo-frame').last.evaluate("node => node.scrollIntoView({ block: 'start' })")
    expect(video).to_have_js_property('paused', True)
    tab('Inbox & Profile')
    expect(page.get_by_text('UI regression message', exact=False).first).to_be_visible()
    fits('Inbox')
    tab('Home')
    # Home is uncluttered; campus/local remains available from Explore.
    expect(page.get_by_role('button', name='Campus and local highlights', exact=True)).to_have_count(0)
    tab('Collab & Deals')
    page.get_by_role('button', name=re.compile('Campus & local')).click()
    expect(page.get_by_placeholder('Search campus and local posts', exact=True)).to_be_visible()
    fits('Community')
    back()
    tab('Hotspot')
    fits('Hotspot fallback/list')
    profile()
    page.get_by_text('Settings', exact=True).last.click()
    page.get_by_role('radio', name='light appearance', exact=True).click()
    back()
    back()
    tab('Home')
    for width in [360, 412, 680]:
        page.set_viewport_size({'width': width, 'height': 820})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Home {width}px overflow'
    page.set_viewport_size({'width': 320, 'height': 780})
    print('PASS: 320px light/dark feed, reaction/save/comment, published composer post, search/profile, sent/persisted message, inbox, community and map fallback; 360/412/680px home.')


def run_account_checks(page):
    page.get_by_role('button', name='Go back', exact=True).last.click()
    page.get_by_role('tab', name=re.compile('^Inbox & Profile')).click()
    page.get_by_role('button', name='My profile', exact=True).click()
    page.get_by_text('Settings', exact=True).last.click()
    page.get_by_text('Log Out', exact=True).click()
    expect(page.get_by_role('textbox', name='Username or email', exact=True)).to_be_visible()
    page.get_by_text('Forgot password?', exact=True).click()
    expect(page.get_by_label('Account email', exact=True)).to_be_visible()
    page.get_by_text('Back to login', exact=True).click()
    page.get_by_text('Create an account', exact=True).click()
    page.get_by_text('Partner/Business', exact=True).click()
    expect(page.get_by_placeholder('Your Business Name', exact=True)).to_be_visible()
    expect(page.get_by_text('Free registration · verification by review')).to_be_visible()
    page.get_by_text('Login', exact=True).click()
    page.get_by_role('textbox', name='Username or email', exact=True).fill('business')
    page.get_by_placeholder('Password', exact=True).last.fill('BrowserTest123')
    page.get_by_role('button', name='Sign in', exact=True).click()
    page.get_by_role('tab', name=re.compile('^Inbox & Profile')).click()
    page.get_by_role('button', name='My profile', exact=True).click()
    expect(page.get_by_role('img', name='Account category: Food & Cafe', exact=True)).to_be_visible()
    expect(page.get_by_text('Business Account', exact=True)).to_have_count(0)
    print('PASS: logout, recovery navigation, free business signup UI and business-account login/profile.')


def run_squad_and_radar_checks(page, request, recipient, sender):
    project = request('/posts/', sender, {
        'content': 'Build a campus atlas', 'category': 'collab', 'roles_needed': ['design', 'dev'],
        'latitude': 18.521, 'longitude': 73.856,
    })
    page.get_by_test_id('tab-Hotspot').click()
    expect(page.get_by_text('Live Nearby', exact=True)).to_be_visible()
    expect(page.get_by_text('Build a campus atlas', exact=True)).to_be_visible()
    expand = page.get_by_role('button', name='Expand radar sheet')
    expand.click()
    expect(page.get_by_role('button', name='Collapse radar sheet')).to_be_visible()
    page.get_by_test_id('tab-Home').click()
    expect(page.get_by_text('design · dev', exact=True)).to_be_visible()
    page.get_by_role('button', name='Join squad', exact=True).click()
    expect(page.get_by_role('heading', name='Build a campus atlas')).to_be_visible()
    page.get_by_placeholder('Message…', exact=True).fill('ready to map')
    with page.expect_response(lambda response: response.request.method == 'POST' and
                              f'/chat/squads/{project["id"]}/messages' in response.url):
        page.get_by_role('button', name='Send squad message').click()
    expect(page.get_by_text('ready to map', exact=True)).to_be_visible()
    history = request(f'/chat/squads/{project["id"]}/messages', sender)
    assert history['messages'][-1]['content'] == 'ready to map'
    page.get_by_role('button', name='Go back', exact=True).click()
    page.get_by_test_id('tab-InboxTab').click()
    expect(page.get_by_role('button', name='Squad: Build a campus atlas')).to_be_visible()
    page.get_by_role('button', name='My profile', exact=True).click()
    page.get_by_role('button', name='Student verification', exact=True).click()
    expect(page.get_by_placeholder('Search campus')).to_be_visible()
    page.get_by_role('button', name='Go back', exact=True).click()
    page.get_by_role('button', name='Go back', exact=True).click()
    page.get_by_test_id('tab-Home').click()
    print('PASS: Radar sheet, collab role tags, squad join/send/inbox and student verification navigation.')
