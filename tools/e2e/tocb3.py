# TOCB dish marks and lunch hours on the guest phone. Expects `npm run demo` on :8780.
# Runs the phone at 10 am and at 1 pm (browser clock) to see lunch dishes locked, then open.
import json, os, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B = 'http://localhost:8780'; OUT = '/tmp/e2e'; os.makedirs(OUT, exist_ok=True)
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(urllib.request.Request(B + '/api/auth/login', data=json.dumps({'handle': 'owner', 'pin': '482916'}).encode(), headers={'content-type': 'application/json', 'origin': B}))
tok = {p['id']: p['token'] for p in json.load(op.open(B + '/api/staff/qr'))['places']}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for label, iso in [('10am', '2026-11-30T10:00:00'), ('1pm', '2026-11-30T13:00:00')]:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Kolkata')
        ctx.add_init_script(f"(() => {{ const T = new Date('{iso}+05:30').getTime(), D = Date, off = T - D.now(); class FD extends D {{ constructor(...a) {{ a.length ? super(...a) : super(D.now() + off); }} static now() {{ return D.now() + off; }} }} window.Date = FD; }})();")
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '/o/' + tok['G06']); pg.wait_for_timeout(1500)
        for sel in ['[data-action="start"]', '[data-action="enter"]', '.wl-go', 'text=See the menu', 'text=Start']:
            if pg.locator(sel).count(): pg.locator(sel).first.click(); break
        pg.wait_for_timeout(900)
        pg.locator('#chips [data-cat=soup]').click(); pg.wait_for_timeout(700)
        print(label, 'soup slot:', pg.evaluate("(document.querySelector('[data-slot=moringa]')||{}).innerText"), '| tags:', pg.evaluate("[...document.querySelectorAll('.item-card')][0].querySelector('.item-tags').innerText.replace(/\\n/g,' / ')"))
        pg.screenshot(path=f'{OUT}/m_soup_{label}.png')
        pg.locator('#chips [data-cat=pizza]').click(); pg.wait_for_timeout(500)
        print(label, 'pizza card:', pg.evaluate("document.querySelector('.bcard .item-foot').innerText.replace(/\\n/g,' ')"))
        pg.locator('#chips [data-cat=eggs]').click(); pg.wait_for_timeout(500)
        print(label, 'egg mark:', pg.evaluate("document.querySelector('.item-top svg').getAttribute('aria-label')"), '| ERRS', errs)
        ctx.close()
    b.close()
