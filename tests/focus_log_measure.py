"""Render build/web in headless Chrome and print Focus Log layout measurements as JSON.
Used by tests/focus-log-spacing.test.cjs."""
import json, sys, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

root = sys.argv[1]

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

srv = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/" % srv.server_address[1]

JS = r"""() => {
  const p = document.getElementById('focus-log-diff');
  const a = p.querySelector('a');
  const tops = [];
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    if (!n.textContent.trim()) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    for (const q of r.getClientRects()) if (q.width > 0) tops.push(q.top);
  }
  const lines = [];
  for (const t of tops.sort((x, y) => x - y)) if (!lines.some(l => Math.abs(l - t) < 6)) lines.push(t);
  const steps = [];
  for (let i = 1; i < lines.length; i++) steps.push(Math.round((lines[i] - lines[i-1]) * 10) / 10);
  const rg = document.createRange(); rg.selectNodeContents(a);
  const tr = rg.getBoundingClientRect();
  const ar = a.getBoundingClientRect();
  const cx = ar.left + ar.width / 2, cy = ar.top + ar.height / 2;
  const hit = (dx, dy) => { const e = document.elementFromPoint(cx + dx, cy + dy); return !!(e && (e === a || a.contains(e))); };
  let up = 0; while (up < 60 && hit(0, -(up + 1))) up++;
  let down = 0; while (down < 60 && hit(0, down + 1)) down++;
  let left = 0; while (left < 120 && hit(-(left + 1), 0)) left++;
  let right = 0; while (right < 120 && hit(right + 1, 0)) right++;
  return { steps, text: { left: tr.left, top: tr.top, right: tr.right, bottom: tr.bottom },
           tapHeight: up + down + 1, tapWidth: left + right + 1 };
}"""

RING = r"""() => {
  const a = document.querySelector('#focus-log-diff a');
  const cs = getComputedStyle(a);
  const r = a.getBoundingClientRect();
  const off = parseFloat(cs.outlineOffset) || 0, ow = parseFloat(cs.outlineWidth) || 0;
  return { focusVisible: a.matches(':focus-visible'), style: cs.outlineStyle, width: ow,
           box: { left: r.left - off - ow, top: r.top - off - ow, right: r.right + off + ow, bottom: r.bottom + off + ow } };
}"""

out = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    for name, opts in [("1280", {"viewport": {"width": 1280, "height": 800}}),
                       ("390-touch", {"viewport": {"width": 390, "height": 844}, "has_touch": True, "is_mobile": True, "device_scale_factor": 2})]:
        ctx = b.new_context(**opts)
        pg = ctx.new_page()
        pg.goto(url, wait_until="load")
        pg.wait_for_timeout(600)
        m = pg.evaluate(JS)
        focused = False
        for _ in range(8):
            pg.keyboard.press("Tab")
            if pg.evaluate("() => document.activeElement === document.querySelector('#focus-log-diff a')"):
                focused = True
                break
        m.update({"mode": name, "focusedByTab": focused, "ring": pg.evaluate(RING)})
        out.append(m)
        ctx.close()
    b.close()
print(json.dumps(out))
