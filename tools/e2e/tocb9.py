# TOCB take it home: the phone sees "Take it home" goods and "Leaving Mysore?", pre-orders a cookie box and ghee for
# tomorrow evening; the counter's Pickups tab shows it, packs it and bills it (a TOCB- invoice); the phone shows "Collected".
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
tok = {p['id']: p['token'] for p in json.load(op.open(B + '/api/staff/qr'))['places']}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['F05']); pg.wait_for_timeout(1500)
    for sel in ['[data-action="start"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count(): pg.locator(sel).first.click(); break
    pg.wait_for_timeout(2500)
    print('chips:', pg.evaluate("[...document.querySelectorAll('#chips button, .chips button')].map(x=>x.innerText).join(' | ')")[-80:])
    print('shop section:', pg.evaluate("[...document.querySelectorAll('.sec-label')].map(x=>x.innerText).filter(x=>/home/i.test(x))"))
    pg.locator('.leave').scroll_into_view_if_needed(); pg.screenshot(path=f'{OUT}/t_card.png')
    pg.locator('.leave .ev-hit').click(); pg.wait_for_timeout(800)
    pg.click('[data-action=poq][data-id=cookie][data-d="1"]'); pg.click('[data-action=poq][data-id=cookie][data-d="1"]'); pg.click('[data-action=poq][data-id=cookie][data-d="1"]')
    pg.click('[data-action=poq][data-id=shop_sampleghee][data-d="1"]')
    pg.locator('[data-action=poday]').nth(1).click(); pg.click('[data-action=poslot][data-k=evening]')
    pg.fill('#po-name', 'Lena'); pg.fill('#po-contact', '+49 151 2345'); pg.fill('#po-note', 'For the train')
    pg.screenshot(path=f'{OUT}/t_sheet.png', full_page=False)
    print('send label:', pg.locator('[data-action=posend]').inner_text())
    pg.click('[data-action=posend]'); pg.wait_for_timeout(1800)
    print('card after:', pg.locator('.leave-p').inner_text())
    c = b.new_page(viewport={'width': 1280, 'height': 900}); ce = []; c.on('pageerror', lambda e: ce.append(str(e)))
    c.goto(B + '/app/counter.html'); c.wait_for_timeout(600); c.fill('#kcr-h', 'owner'); c.fill('#kcr-p', '482916'); c.click('#kcr-login button'); c.wait_for_timeout(2500)
    c.click('[data-tab=pickups]'); c.wait_for_timeout(2500)
    txt = c.evaluate('document.body.innerText'); print('counter sees Lena:', 'Lena' in txt, '| Maya demo:', 'Maya' in txt)
    c.screenshot(path=f'{OUT}/t_counter.png')
    row = c.locator('.ord.po', has_text='Lena'); row.locator('[data-act=poready]').click(); c.wait_for_timeout(1500)
    row = c.locator('.ord.po', has_text='Lena'); row.locator('select').select_option('cash'); row.locator('[data-act=pocollect]').click(); c.wait_for_timeout(2000)
    print('toast:', c.locator('#toast').inner_text(), '| collected listed:', 'Collected today' in c.evaluate('document.body.innerText'))
    c.fill('#sh-n', 'Cacao nibs 100 g'); c.fill('#sh-p', '180'); c.fill('#sh-s', '8'); c.click('form[data-act=shopadd] button[type=submit]'); c.wait_for_timeout(1500)
    print('shop add:', c.locator('#sh-msg').inner_text(), '| counter ERRS', ce)
    pg.wait_for_timeout(11000)
    pg.locator('.leave .ev-hit').click(); pg.wait_for_timeout(1200)
    print('phone mine:', pg.evaluate("[...document.querySelectorAll('.po-mine')].map(x=>x.innerText.replace(/\\n/g,' '))"), '| cacao on menu:', pg.evaluate("document.body.innerText.includes('Cacao nibs 100 g')"))
    print('phone ERRS', errs)
    b.close()
