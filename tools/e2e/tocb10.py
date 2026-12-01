# TOCB bowls and kitchen sections: no Kannada switch; bowls lead the builders; a vegan sees which bowl options don't fit;
# an order splits into sections on the kitchen screen; the chit printer prints one chit per section; sections finish it.
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
tok = {p['id']: p['token'] for p in json.load(op.open(B + '/api/staff/qr'))['places']}
def login(pg, url):
    pg.goto(url); pg.wait_for_timeout(700); pg.fill('#kcr-h', 'owner'); pg.fill('#kcr-p', '482916'); pg.click('#kcr-login button'); pg.wait_for_timeout(2500)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    # the chit printer is opened before the order, like in the café; window.print is counted instead of opening a dialog
    kot = b.new_page(viewport={'width': 1100, 'height': 900}); ke = []; kot.on('pageerror', lambda e: ke.append(str(e)))
    kot.add_init_script("window.__prints = 0; window.print = () => { window.__prints++; };")
    login(kot, B + '/app/kot.html')
    print('kot sections:', kot.evaluate("[...document.querySelectorAll('#k-st option')].map(o=>o.textContent).length"), '| state:', kot.locator('#k-state').inner_text()[:60])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/o/' + tok['F03']); pg.wait_for_timeout(1500)
    print('kannada visible on welcome:', pg.locator('[data-action=lang][data-lang=kn]').is_visible())
    for sel in ['[data-action="start"]', '[data-action="enter"]', '.wl-go', 'text=See the menu', 'text=Start']:
        if pg.locator(sel).count(): pg.locator(sel).first.click(); break
    pg.wait_for_timeout(1200)
    print('kannada button visible:', pg.locator('#lang-btn').is_visible())
    print('builders order:', pg.evaluate("[...document.querySelectorAll('[data-action=build]')].map(b=>b.dataset.id)"))
    pg.click('#diet-btn'); pg.wait_for_timeout(400); pg.click('.dchip[data-action=dflag][data-k=vegan]'); pg.wait_for_timeout(200); pg.click('[data-action=ddone]'); pg.wait_for_timeout(500)
    pg.locator('[data-action=build][data-id=brekkie]').first.click(); pg.wait_for_timeout(1200)
    print('brekkie not-for-you chips:', pg.evaluate("[...document.querySelectorAll('.bchip[data-nofit]')].map(c=>c.dataset.k)"), '| hint:', pg.locator('#b-hint').inner_text().replace('\n', ' '))
    for g, k in [('fruit', 'pomegranate'), ('top', 'nibs'), ('sweet', 'honey')]: pg.locator(f'.bchip[data-g={g}][data-k={k}]').click(); pg.wait_for_timeout(350)
    pg.wait_for_timeout(600); pg.screenshot(path=f'{OUT}/w_brekkie.png'); print('after honey hint:', pg.locator('#b-hint').inner_text().replace('\n', ' '))
    pg.locator('.bchip[data-g=sweet][data-k=dates]').click(); pg.wait_for_timeout(300); pg.click('#b-add'); pg.wait_for_timeout(900)
    pg.locator('[data-action=build][data-id=buddha]').first.click(); pg.wait_for_timeout(1200)
    for g, k in [('pro', 'tofu'), ('veg', 'tomato'), ('dress', 'herb'), ('crunch', 'crispy')]: pg.locator(f'.bchip[data-g={g}][data-k={k}]').click(); pg.wait_for_timeout(350)
    pg.wait_for_timeout(700); pg.screenshot(path=f'{OUT}/w_buddha.png'); print('buddha amount:', pg.locator('#b-amt').inner_text())
    pg.click('#b-add'); pg.wait_for_timeout(900)
    pg.evaluate("addItem('masalachai'); addItem('cappuccino')"); pg.wait_for_timeout(300)
    pg.click('#cart-bar'); pg.wait_for_timeout(700); pg.evaluate("document.querySelector('#place-btn-alt').click()"); pg.wait_for_timeout(2500)
    print('phone ERRS', errs)
    kot.wait_for_timeout(5000)
    print('chits printed:', kot.evaluate('window.__prints'), '| chits in last job:', kot.evaluate("document.querySelectorAll('#print .chit').length"), '| sections:', kot.evaluate("[...document.querySelectorAll('#print .c-st')].map(x=>x.innerText)"))
    kot.screenshot(path=f'{OUT}/w_kot.png'); print('kot ERRS', ke)
    k = b.new_page(viewport={'width': 1280, 'height': 900}); kerr = []; k.on('pageerror', lambda e: kerr.append(str(e)))
    login(k, B + '/app/kitchen.html')
    print('kitchen tabs:', k.evaluate("[...document.querySelectorAll('[data-act=stn]')].map(b=>b.innerText)"))
    k.screenshot(path=f'{OUT}/w_pass.png')
    k.click('[data-act=stn][data-v=chai]'); k.wait_for_timeout(800)
    print('chai sees:', k.evaluate("[...document.querySelectorAll('#board .ticket .line')].map(x=>x.innerText)"), '| also:', k.evaluate("(document.querySelector('.others')||{}).innerText"))
    k.screenshot(path=f'{OUT}/w_chai.png')
    k.locator('[data-act=sdone]').first.click(); k.wait_for_timeout(2500)
    print('chai after done, waiting col:', k.evaluate("document.querySelector('#h-wait').innerText"))
    for st in ['coffee', 'juice', 'cold']:
        k.click(f'[data-act=stn][data-v={st}]'); k.wait_for_timeout(700); k.locator('[data-act=sdone]').first.click(); k.wait_for_timeout(2200)
    k.click('[data-act=stn][data-v=all]'); k.wait_for_timeout(1200)
    print('pass ready column:', k.evaluate("document.querySelector('#h-ready').innerText"), '| kitchen ERRS', kerr)
    k.screenshot(path=f'{OUT}/w_pass_ready.png')
    b.close()
