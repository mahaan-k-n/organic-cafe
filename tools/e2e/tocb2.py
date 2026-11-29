# TOCB staff screens: counter floor plan (two floors), kitchen, staff floor. Places two guest orders first.
# Expects `npm run demo` on :8780 (restart it after code changes: each start is a fresh database).
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)

cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def call(path, body=None):
    req = urllib.request.Request(B + path, data=None if body is None else json.dumps(body).encode(), headers={'content-type': 'application/json', 'origin': B})
    return json.load(op.open(req))
call('/api/auth/login', {'handle': 'owner', 'pin': '482916'})
tok = {p['id']: p['token'] for p in call('/api/staff/qr')['places']}
for place, items in [('G02', [{'id': 'shakshouka', 'qty': 1}, {'id': 'cappuccino', 'qty': 2}]), ('F04', [{'id': 'bld_pizza_sour_pesto_olives-paneer', 'qty': 1}, {'id': 'carrotcake', 'qty': 2}])]:
    r = urllib.request.urlopen(urllib.request.Request(B + '/api/orders', data=json.dumps({'t': tok[place], 'idem': 'e2e-' + place + str(os.getpid()), 'mode': 'dine', 'items': items}).encode(), headers={'content-type': 'application/json'}))
    print('order', place, json.load(r)['order']['token'])

BAD = ['Kaadu', 'Bandipur', 'Parking', 'Bus ', 'bus ', 'Driver', 'Highway', 'Verandah']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for page, size in [('counter.html', (1280, 900)), ('kitchen.html', (1280, 800)), ('staff.html', (1180, 860))]:
        pg = b.new_page(viewport={'width': size[0], 'height': size[1]})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '/app/' + page); pg.wait_for_timeout(700)
        if pg.locator('#kcr-h').count():
            pg.fill('#kcr-h', 'owner'); pg.fill('#kcr-p', '482916'); pg.click('#kcr-login button'); pg.wait_for_timeout(2600)
        pg.screenshot(path=f'{OUT}/s_{page[:-5]}.png')
        text = pg.evaluate('document.body.innerText')
        print(page, '| tabs:', pg.evaluate("[...document.querySelectorAll('[role=tab]')].map(b=>b.textContent.trim())"),
              '| leftovers:', [w for w in BAD if w in text], '| ERRS', errs)
        if page == 'counter.html':
            print('  tables on plan:', pg.evaluate("document.querySelectorAll('#fmap .ft').length"), pg.evaluate("[...document.querySelectorAll('#fmap .ft .n')].slice(0,3).map(x=>x.textContent)"),
                  '| zones:', pg.evaluate("[...document.querySelectorAll('.zchip')].map(z=>z.textContent)"))
            for t in ['reports', 'rush', 'settings']:
                tb = pg.locator(f'[data-tab={t}]')
                if tb.count(): tb.first.click(); pg.wait_for_timeout(700); txt = pg.evaluate('document.body.innerText'); print('  tab', t, 'leftovers:', [w for w in BAD if w in txt], 'ERRS', errs)
            pg.locator('[data-tab=sale]').first.click(); pg.wait_for_timeout(800)
            print('  sale chips:', pg.evaluate("[...document.querySelectorAll('#s-chips button')].slice(0,5).map(b=>b.textContent.trim())"))
        pg.close()
    b.close()
