# TOCB make-it-yours builders on the phone: coffee, teapot, smoothie bowl, eggs. Expects `npm run demo` on :8780.
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
tok = {p['id']: p['token'] for p in json.load(op.open(B + '/api/staff/qr'))['places']}
STEPS = {
  'brew': [('drink', 'icedmocha'), ('milk', 'oat'), ('syrup', 'hazelnut'), ('sweet', 'jaggery')],
  'teapot': [('tea', 'hibiscus'), ('sweet', 'honey')],
  'bowl': [('base', 'cacao'), ('top', 'banana'), ('top', 'nibs'), ('top', 'coconut')],   # drop banana: four is the limit
  'eggs': [('style', 'fried'), ('add', 'cheese')],
}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['G04']); pg.wait_for_timeout(1500)
    for sel in ['[data-action="start"]', '[data-action="enter"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count(): pg.locator(sel).first.click(); break
    pg.wait_for_timeout(800)
    print('builder cards:', pg.evaluate("[...document.querySelectorAll('[data-action=build]')].map(b=>b.dataset.id)"))
    for key, steps in STEPS.items():
        pg.locator(f'[data-action=build][data-id={key}]').first.click(); pg.wait_for_timeout(1200)
        for g, k in steps:
            pg.locator(f'.bchip[data-g={g}][data-k={k}]').click(); pg.wait_for_timeout(450)
        pg.wait_for_timeout(800)
        pg.screenshot(path=f'{OUT}/b_{key}.png')
        print(key, 'amount:', pg.locator('#b-amt').inner_text())
        pg.locator('#screen-build [data-action=back]').click()
        pg.wait_for_timeout(700)
    print('ERRS', errs)
    b.close()
