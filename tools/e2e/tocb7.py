# TOCB community board: phone sees What's on, says "I'm in" for 2, asks to host; the counter's Community tab
# shows the guest list, adds an event and accepts the request. Expects `npm run demo` on :8780 (demo seeds 4 events).
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
tok = {p['id']: p['token'] for p in json.load(op.open(B + '/api/staff/qr'))['places']}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['G07']); pg.wait_for_timeout(1500)
    for sel in ['[data-action="start"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count(): pg.locator(sel).first.click(); break
    pg.wait_for_timeout(2500)
    print('whats on:', pg.evaluate("[...document.querySelectorAll('.whatson .ev .ev-t')].map(x=>x.innerText)"))
    pg.locator('.whatson').scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/c_whatson.png')
    pg.locator('.ev-workshop .ev-hit').first.click(); pg.wait_for_timeout(500)
    pg.click('[data-action=evseat][data-d="1"]'); pg.wait_for_timeout(200); pg.fill('#ev-name', 'Lena'); pg.screenshot(path=f'{OUT}/c_event.png')
    pg.click('[data-action=evin]'); pg.wait_for_timeout(1500)
    print('after rsvp:', pg.evaluate("(document.querySelector('.ev-workshop .ev-f')||{}).innerText"))
    pg.locator('.ev-host .ev-hit').click(); pg.wait_for_timeout(400)
    pg.click('[data-action=hkind][data-k=takeover]'); pg.fill('#h-name', 'Sofia'); pg.fill('#h-contact', '@sofia.cooks'); pg.fill('#h-people', '25'); pg.fill('#h-msg', 'A Mexican kitchen takeover night')
    pg.screenshot(path=f'{OUT}/c_host.png'); pg.click('[data-action=hsend]'); pg.wait_for_timeout(1500)
    print('phone ERRS', errs)
    c = b.new_page(viewport={'width': 1280, 'height': 900}); ce = []; c.on('pageerror', lambda e: ce.append(str(e)))
    c.goto(B + '/app/counter.html'); c.wait_for_timeout(600); c.fill('#kcr-h', 'owner'); c.fill('#kcr-p', '482916'); c.click('#kcr-login button'); c.wait_for_timeout(2500)
    c.click('[data-tab=community]'); c.wait_for_timeout(2500)
    txt = c.evaluate('document.body.innerText')
    print('counter: Lena x2 listed:', 'Lena ×2' in txt, '| Sofia request:', 'Sofia' in txt)
    c.fill('#ev-t', 'Open mic night'); c.fill('#ev-h', 'Anyone'); c.fill('#ev-s', '2026-12-12T19:00'); c.fill('#ev-w', 'Courtyard'); c.click('form[data-act=evadd] button[type=submit]'); c.wait_for_timeout(1800)
    print('add msg:', c.locator('#ev-msg').inner_text(), '| on board:', 'Open mic night' in c.evaluate('document.body.innerText'))
    c.locator('[data-act=vreq][data-s=accepted]').first.click(); c.wait_for_timeout(1500)
    c.screenshot(path=f'{OUT}/c_counter.png')
    print('accepted pill:', 'accepted' in c.evaluate('document.body.innerText'), '| counter ERRS', ce)
    b.close()
