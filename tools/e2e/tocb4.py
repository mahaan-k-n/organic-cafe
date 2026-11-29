# TOCB dietary passport: set vegan + no onion & garlic + oat milk + mild on the phone, see the fit badges,
# filter to what fits, place an order and check the kitchen ticket banner. Expects `npm run demo` on :8780.
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
tok = {p['id']: p['token'] for p in json.load(op.open(B + '/api/staff/qr'))['places']}
LUNCH = "(() => { const T = new Date('2026-11-30T13:00:00+05:30').getTime(), D = Date, off = T - D.now(); class FD extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } } window.Date = FD; })();"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Kolkata'); ctx.add_init_script(LUNCH)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['F03']); pg.wait_for_timeout(1500)
    for sel in ['[data-action="start"]', '[data-action="enter"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count(): pg.locator(sel).first.click(); break
    pg.wait_for_timeout(800)
    pg.click('#diet-btn'); pg.wait_for_timeout(500)
    for k in ['vegan', 'noOnionGarlic']: pg.click(f'.dchip[data-action=dflag][data-k={k}]'); pg.wait_for_timeout(250)
    pg.click('.dchip[data-action=dspice][data-k=mild]'); pg.wait_for_timeout(250)
    print('count:', pg.locator('.dcount').inner_text(), '| milk on:', pg.evaluate("[...document.querySelectorAll('.dchip.on[data-action=dmilk]')].map(b=>b.dataset.k)"))
    pg.screenshot(path=f'{OUT}/d_sheet.png')
    pg.click('[data-action=ddone]'); pg.wait_for_timeout(500)
    print('label:', pg.locator('#diet-label').inner_text())
    pg.locator('#chips [data-cat=hot]').click(); pg.wait_for_timeout(500)
    print('hot badges:', pg.evaluate("[...document.querySelectorAll('.item-card')].slice(0,4).map(c=>c.querySelector('.item-name').innerText+' -> '+((c.querySelector('.tag.fit')||{}).innerText||''))"))
    pg.locator('#chips [data-cat=soup]').click(); pg.wait_for_timeout(500)
    print('soup badges:', pg.evaluate("[...document.querySelectorAll('.item-card')].map(c=>c.querySelector('.item-name').innerText+' -> '+((c.querySelector('.tag.fit')||{}).innerText||''))"))
    pg.screenshot(path=f'{OUT}/d_soup.png')
    pg.click('#diet-btn'); pg.wait_for_timeout(300); pg.click('[data-action=donly]'); pg.wait_for_timeout(300); pg.click('[data-action=ddone]'); pg.wait_for_timeout(500)
    print('soups shown when only-fits on:', pg.evaluate("[...document.querySelectorAll('.item-card .item-name')].map(x=>x.innerText)"))
    pg.locator('#chips [data-cat=bfast]').click(); pg.wait_for_timeout(300)   # breakfast: the server's own clock decides lunch, not the phone's
    pg.locator('[data-action=add][data-id=fruitbowl]').first.click(); pg.wait_for_timeout(300)
    pg.locator('#chips [data-cat=hot]').click(); pg.wait_for_timeout(300)
    pg.locator('[data-action=add][data-id=turmlatte]').first.click(); pg.wait_for_timeout(300)
    pg.click('#cart-bar'); pg.wait_for_timeout(700)
    pg.screenshot(path=f'{OUT}/d_cart.png')
    pg.evaluate("document.querySelector('#place-btn-alt').click()"); pg.wait_for_timeout(2500)
    print('ERRS', errs)
    ctx.close()
    # kitchen ticket
    k = b.new_page(viewport={'width': 1280, 'height': 800}); kerr = []; k.on('pageerror', lambda e: kerr.append(str(e)))
    k.goto(B + '/app/kitchen.html'); k.wait_for_timeout(700)
    if k.locator('#kcr-h').count(): k.fill('#kcr-h', 'owner'); k.fill('#kcr-p', '482916'); k.click('#kcr-login button'); k.wait_for_timeout(2500)
    print('kitchen diet banners:', k.evaluate("[...document.querySelectorAll('.note.diet')].map(n=>n.innerText)"), '| ERRS', kerr)
    k.screenshot(path=f'{OUT}/d_kitchen.png')
    b.close()
