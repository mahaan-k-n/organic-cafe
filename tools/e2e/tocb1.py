# TOCB guest phone: scan a ground-floor table, see the card menu, build a pizza, order. Expects `npm run demo` on :8780.
import json, os, sys, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)

cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
places = json.load(op.open(B + '/api/staff/qr'))['places']
tok = {p['id']: p['token'] for p in places}
print('places:', len(places), [p['id'] for p in places][:3], '...', [p['id'] for p in places][-3:])

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['G03']); pg.wait_for_timeout(1500)
    pg.screenshot(path=OUT + '/t_welcome.png')
    for sel in ['[data-action="start"]', '[data-action="enter"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count():
            pg.locator(sel).first.click(); break
    pg.wait_for_timeout(1200)
    pg.screenshot(path=OUT + '/t_menu.png')
    print('chips:', pg.evaluate("[...document.querySelectorAll('#chips button')].map(b=>b.textContent.trim())"))
    print('builders:', pg.evaluate("[...document.querySelectorAll('[data-action=build]')].map(b=>b.dataset.id)"))
    print('place text:', pg.evaluate("(document.body.innerText.match(/Ground[^\\n]*/)||[''])[0]"))
    print('parking mention:', 'Parking' in pg.evaluate('document.body.innerText'))
    pg.locator('[data-action=build][data-id=pizza]').first.click(); pg.wait_for_timeout(1400)
    for k in ['olives', 'paneer']:
        pg.locator(f'.bchip[data-g=top][data-k={k}]').click(); pg.wait_for_timeout(300)
    pg.locator('.bchip[data-g=crust][data-k=sour]').click(); pg.wait_for_timeout(900)
    pg.screenshot(path=OUT + '/t_pizza.png')
    print('pizza amount:', pg.locator('#b-amt').inner_text())
    print('ERRS', errs)
    b.close()

# the Pizza chip shows the pizza builder
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['F07']); pg.wait_for_timeout(1500)
    for sel in ['[data-action="start"]', '[data-action="enter"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count():
            pg.locator(sel).first.click(); break
    pg.wait_for_timeout(1000)
    pg.locator('#chips [data-cat=pizza]').click(); pg.wait_for_timeout(600)
    print('pizza chip builders:', pg.evaluate("[...document.querySelectorAll('[data-action=build]')].map(b=>b.dataset.id)"), '| place:', pg.evaluate("(document.body.innerText.match(/First floor \\d+/)||[''])[0]"))
    pg.locator('#chips [data-cat=bake]').click(); pg.wait_for_timeout(600)
    pg.screenshot(path=OUT + '/t_bakery.png')
    print('ERRS', errs)
    b.close()
