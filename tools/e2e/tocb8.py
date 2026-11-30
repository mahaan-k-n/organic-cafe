# TOCB farm to fork and fresh bakes: the phone shows the oven strip, "Eggs from …" lines and farm cards; tapping a
# farm filters the menu. The counter's Farms tab adds a farm and links a dish, and a fresh batch shows on the phone.
# Expects `npm run demo` on :8780 (the demo seeds sample farms and two fresh bakes).
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
tok = {p['id']: p['token'] for p in json.load(op.open(B + '/api/staff/qr'))['places']}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['G03']); pg.wait_for_timeout(1500)
    for sel in ['[data-action="start"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count(): pg.locator(sel).first.click(); break
    pg.wait_for_timeout(2500)
    print('oven:', pg.evaluate("[...document.querySelectorAll('.oven-it')].map(x=>x.innerText.replace(/\\n/g,' '))"))
    pg.locator('.oven').scroll_into_view_if_needed(); pg.screenshot(path=f'{OUT}/f_oven.png')
    print('farms:', pg.evaluate("[...document.querySelectorAll('.farm .ev-t')].map(x=>x.innerText)"))
    print('fresh tag:', pg.evaluate("[...document.querySelectorAll('.tag.fresh')].map(x=>x.innerText).slice(0,2)"), '| low:', pg.evaluate("[...document.querySelectorAll('.tag.low')].map(x=>x.innerText)"))
    print('from line:', pg.evaluate("[...document.querySelectorAll('.item-from')].map(x=>x.innerText).slice(0,3)"))
    pg.locator('.farms').scroll_into_view_if_needed(); pg.screenshot(path=f'{OUT}/f_farms.png')
    pg.locator('.farm .ev-hit').nth(2).click(); pg.wait_for_timeout(800)
    print('filtered:', pg.evaluate("[...document.querySelectorAll('.item-card .item-name')].map(x=>x.innerText)"), pg.locator('.farm-note').inner_text())
    pg.screenshot(path=f'{OUT}/f_filtered.png')
    pg.click('[data-action=nofarm]'); pg.wait_for_timeout(500)
    print('all back:', pg.locator('.item-card').count() > 50)
    c = b.new_page(viewport={'width': 1280, 'height': 900}); ce = []; c.on('pageerror', lambda e: ce.append(str(e)))
    c.goto(B + '/app/counter.html'); c.wait_for_timeout(600); c.fill('#kcr-h', 'owner'); c.fill('#kcr-p', '482916'); c.click('#kcr-login button'); c.wait_for_timeout(2500)
    c.click('[data-tab=farms]'); c.wait_for_timeout(2500)
    c.fill('#fa-n', 'Namma dairy'); c.fill('#fa-p', 'Srirangapatna'); c.fill('#fa-g', 'A2 milk and curd'); c.click('form[data-act=farmadd] button[type=submit]'); c.wait_for_timeout(2000)
    print('farm added:', c.locator('#fa-msg').inner_text())
    form = c.locator('.farm-card', has_text='Namma dairy').locator('form[data-act=farmlink]')
    fid = form.get_attribute('data-id'); c.fill(f'#fl-w{fid}', 'Curd'); c.select_option(f'#fl-i{fid}', 'lassi'); form.locator('button').click(); c.wait_for_timeout(2000)
    print('linked pill:', 'Curd → ' in c.evaluate('document.body.innerText'))
    c.screenshot(path=f'{OUT}/f_counter.png')
    c.click('[data-tab=rush]'); c.wait_for_timeout(1200); c.select_option('#rs-i', 'redvelvet'); c.fill('#rs-q', '4'); c.click('form[data-act=restock] button[type=submit]'); c.wait_for_timeout(1500)
    print('restock msg:', c.locator('#rs-msg').inner_text(), '| counter ERRS', ce)
    pg.wait_for_timeout(11000)
    print('phone oven now:', pg.evaluate("[...document.querySelectorAll('.oven-it b')].map(x=>x.innerText)"), '| lassi from:', pg.evaluate("(()=>{const c=[...document.querySelectorAll('.item-card')].find(x=>x.innerText.includes('Lassi'));return c&&c.querySelector('.item-from')?c.querySelector('.item-from').innerText:null})()"))
    print('phone ERRS', errs)
    b.close()
