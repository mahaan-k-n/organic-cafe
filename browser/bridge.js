// Loaded first by every screen in the in-browser version. The screens are unchanged: their API calls and live streams are
// handed to the server running in the launcher page (window.parent.TOCB) instead of going over the network.
(function () {
  var host = window.parent && window.parent !== window ? window.parent : null;
  var T = host && host.TOCB;
  if (!T) {
    if (!host) { document.addEventListener('DOMContentLoaded', function () { document.body.innerHTML = '<p style="font:16px sans-serif;padding:32px">Open this screen from the TOCB launcher.</p>'; }); return; }
    // the browser restored this screen before the café system finished starting: wait for it, then start the screen
    try { window.stop(); } catch (e) { /* fine */ }
    document.documentElement.innerHTML = '<body style="font:15px sans-serif;padding:24px;color:#566457">Starting…</body>';
    var w = setInterval(function () { if (host.TOCB) { clearInterval(w); location.reload(); } }, 250);
    throw new Error('waiting for the café system');   // stop this page's other scripts
  }
  var q = new URLSearchParams(location.search), page = location.pathname.split('/').pop();
  if (page === 'customer.html') {
    var place = q.get('place') || 'G01', p = (T.placeList || []).find(function (x) { return x.id === place; }) || { id: place, label: place, kind: 'table' };
    window.KC_REMOTE = { role: 'guest', place: p.id, placeLabel: p.label, placeKind: p.kind, token: T.token(p.id) };
    // a real phone hides its scrollbars until you scroll; the desktop browser running the artifact draws them inside the phone frame
    var hide = document.createElement('style');
    hide.textContent = '*{scrollbar-width:none}*::-webkit-scrollbar{display:none;width:0;height:0}';
    document.documentElement.appendChild(hide);
  } else window.KC_REMOTE = { role: 'staff' };

  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, o) {
    o = o || {};
    var url = typeof input === 'string' ? input : input.url;
    if (url.indexOf('/api/') !== 0 && url.indexOf('/health') !== 0) return realFetch(input, o);
    var body; try { body = o.body ? JSON.parse(o.body) : undefined; } catch (e) { body = undefined; }
    return T.request(o.method || 'GET', url, body).then(function (r) { return new Response(r.status === 204 ? null : (r.body || null), { status: r.status, headers: r.headers }); });
  };

  function Stream(url) {
    var self = this; this.l = {}; this.readyState = 1; this.onerror = null; this.onmessage = null;
    this.stop = T.stream(url, function (ev, data) {
      (self.l[ev] || []).forEach(function (f) { try { f({ data: data, type: ev }); } catch (e) { console.error(e); } });
      if (ev === 'message' && self.onmessage) self.onmessage({ data: data });
    }, function () { self.readyState = 2; if (self.onerror) self.onerror({}); });
  }
  Stream.prototype.addEventListener = function (ev, f) { (this.l[ev] = this.l[ev] || []).push(f); };
  Stream.prototype.removeEventListener = function (ev, f) { this.l[ev] = (this.l[ev] || []).filter(function (g) { return g !== f; }); };
  Stream.prototype.close = function () { this.readyState = 2; this.stop(); };
  window.EventSource = Stream;

  // links between screens switch the launcher's view instead of loading a page inside the frame
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    var to = (a.getAttribute('href') || '').split('?')[0].split('/').pop();
    var map = { 'index.html': 'all', 'counter.html': 'counter', 'kitchen.html': 'kitchen', 'kot.html': 'kot', 'qr.html': 'all', 'staff.html': 'counter' };
    if (map[to] && host.TOCBShow) { e.preventDefault(); host.TOCBShow(map[to]); }
  }, true);
  window.print = function () { if (host.TOCBPrinted) host.TOCBPrinted(); };   // the artifact frame cannot print; the launcher says so
})();
