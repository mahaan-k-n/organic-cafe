# TOCB stay mode and service from the cushion, phone to staff. Expects `npm run demo` on :8780.
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def call(path, body=None, method=None):
    r = urllib.request.Request(B + path, data=None if body is None else json.dumps(body).encode(), headers={'content-type': 'application/json', 'origin': B}, method=method)
    return json.load(op.open(r))
call('/api/auth/login', {'handle': 'owner', 'pin': '482916'})
call('/api/staff/settings', {'wifiName': 'TOCB-Guest', 'wifiPass': 'grow-the-pie'}, 'PATCH')
tok = {p['id']: p['token'] for p in call('/api/staff/qr')['places']}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, permissions=['clipboard-read', 'clipboard-write'])
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['F04']); pg.wait_for_timeout(1500)
    for sel in ['[data-action="start"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count(): pg.locator(sel).first.click(); break
    pg.wait_for_timeout(800)
    # order a latte, so the stay card shows a tab
    pg.locator('#chips [data-cat=coffee]').click(); pg.wait_for_timeout(300)
    pg.locator('[data-action=add][data-id=latte]').first.click(); pg.wait_for_timeout(300)
    pg.click('#cart-bar'); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('#place-btn-alt').click()"); pg.wait_for_timeout(2500)
    pg.locator('[data-action=back]:visible, [data-action=menu]:visible').first.click(); pg.wait_for_timeout(1200)
    pg.locator('#chips [data-cat=all]').click(); pg.wait_for_timeout(2500)
    print('stay card:', pg.evaluate("(document.querySelector('.stay')||{}).innerText"))
    pg.screenshot(path=f'{OUT}/s_stay.png')
    pg.click('.stay [data-action=again]'); pg.wait_for_timeout(500)
    print('cart after same again:', pg.evaluate("document.querySelector('#cart-bar').innerText"))
    pg.click('.stay [data-action=wifi]'); pg.wait_for_timeout(500)
    print('wifi sheet:', pg.evaluate("document.querySelector('.wifi-card').innerText.replace(/\\n/g,' | ')")); pg.screenshot(path=f'{OUT}/s_wifi.png')
    pg.click('#sheet [data-action=sheetclose]'); pg.wait_for_timeout(400)
    pg.click('.stay [data-action=stepout]'); pg.wait_for_timeout(400); pg.click('[data-action=away][data-m="30"]'); pg.wait_for_timeout(1500)
    print('away badge:', pg.evaluate("(document.querySelector('.stay-away')||{}).innerText"))
    # help sheet on the first floor: cushions offered; then a private issue
    pg.evaluate("document.querySelector('[data-action=requests], [data-action=help], #help-btn') && document.querySelector('[data-action=requests], [data-action=help], #help-btn').click()"); pg.wait_for_timeout(500)
    if not pg.locator('#sheet .req-list').count(): pg.evaluate("openRequests()"); pg.wait_for_timeout(500)
    print('help options:', pg.evaluate("[...document.querySelectorAll('#sheet .req-list [data-action=req]')].map(b=>b.dataset.k)"))
    pg.click('#sheet [data-action=req][data-k=cushion]'); pg.wait_for_timeout(600)
    pg.evaluate("openRequests()"); pg.wait_for_timeout(400); pg.click('#sheet [data-action=issue]'); pg.wait_for_timeout(400)
    pg.click('[data-action=itopic][data-k=comfort]'); pg.wait_for_timeout(300); pg.fill('#issue-note', 'Too hot upstairs, the cooler is off'); pg.screenshot(path=f'{OUT}/s_issue.png')
    pg.click('[data-action=isend]'); pg.wait_for_timeout(1500)
    print('phone ERRS', errs)
    ctx.close()
    for page in ['staff.html', 'counter.html']:
        s = b.new_page(viewport={'width': 1280, 'height': 900}); se = []; s.on('pageerror', lambda e: se.append(str(e)))
        s.goto(B + '/app/' + page); s.wait_for_timeout(700)
        if s.locator('#kcr-h').count(): s.fill('#kcr-h', 'owner'); s.fill('#kcr-p', '482916'); s.click('#kcr-login button'); s.wait_for_timeout(2800)
        if page == 'counter.html':
            s.locator('#fmap [data-p=F04], #fmap .ft').first.click() if s.locator('#fmap [data-p=F04]').count() == 0 else s.locator('#fmap [data-p=F04]').first.click(); s.wait_for_timeout(1000)
        txt = s.evaluate('document.body.innerText')
        print(page, '| issue shown:', 'Too hot upstairs' in txt, '| cushion asked:', 'a cushion' in txt, '| stepped out:', 'Stepped out, back by' in txt, '| ERRS', se)
        s.screenshot(path=f'{OUT}/s_{page[:-5]}_issue.png')
        if page == 'staff.html':
            s.locator('[data-act=resolve][data-r="Fixed it"]').first.click(); s.wait_for_timeout(1800)
            print('  after resolve, issue still shown:', 'Too hot upstairs' in s.evaluate('document.body.innerText'))
        s.close()
    print('issues log:', [(i['label'], i['topic'], i['note'], i['resolution']) for i in call('/api/staff/issues')['issues']][:2])
    b.close()
