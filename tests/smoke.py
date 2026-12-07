"""Browser smoke test: plays a full match in a landscape phone-sized window.
Run from the repo root:  python3 tests/smoke.py   (needs playwright + a Chrome/Chromium).
Writes screenshots to tests/out/. Exits non-zero on any page error or if the match doesn't finish."""
import asyncio, os, subprocess, sys, time, shutil
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'out'); os.makedirs(OUT, exist_ok=True)
PORT = 8765
CHROME = shutil.which('google-chrome') or shutil.which('chromium') or None

AUTOPLAY = """setInterval(() => {
  const G = window.__slog.game.getG();
  if (G.mode === 'bat' && G.ph === 'flight' && !G.sw && window.__slog.game.now() - G.rel >= G.thit - 0.14 + (Math.random() - .5) * .1)
    window.__slog.game.shot(Math.random() < .8 ? G.d.best : (G.d.best === 'leg' ? 'off' : 'leg'));
}, 3)"""

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    errors = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else await p.chromium.launch()
            pg = await b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=2, has_touch=True)
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('console', lambda m: m.type == 'error' and 'fonts.g' not in m.text and errors.append(m.text))
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(600)
            await pg.screenshot(path=f'{OUT}/0-start.png')
            await pg.click('#start'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'{OUT}/1-menu.png')
            await pg.click('#qm'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'{OUT}/1b-setup.png')
            await pg.click('#play'); await pg.wait_for_timeout(2500)
            await pg.screenshot(path=f'{OUT}/2-opposition.png')
            await pg.click('#skip'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'{OUT}/3-innings-break.png')
            await pg.click('#cgo')
            await pg.evaluate(AUTOPLAY)
            await pg.wait_for_function("window.__slog.game.getG().ph==='flight' && window.__slog.game.now()-window.__slog.game.getG().rel > window.__slog.game.getG().thit*.7", timeout=30000)
            await pg.screenshot(path=f'{OUT}/4-delivery.png')
            await pg.wait_for_function("window.__slog.game.getG().ph==='hit'", timeout=60000); await pg.wait_for_timeout(250)
            await pg.screenshot(path=f'{OUT}/5-hit.png')
            for _ in range(15):
                await pg.wait_for_function("!document.getElementById('cardv').hidden || window.__slog.game.getG().mode==='end'", timeout=180000)
                if await pg.evaluate("window.__slog.game.getG().mode==='end'"): break
                await pg.click('#cgo')
            await pg.screenshot(path=f'{OUT}/6-result.png')
            scroll = await pg.evaluate("[...document.querySelectorAll('.scr')].filter(e => !e.hidden).map(e => e.scrollHeight - e.clientHeight)")
            assert all(x <= 1 for x in scroll), f'screen scrolls: {scroll}'
            result = await pg.evaluate("document.getElementById('eh').textContent + ' / ' + document.getElementById('ep').textContent")
            sw = await pg.evaluate("navigator.serviceWorker.getRegistration().then(r => !!r)")
            print('Result:', result); print('Service worker registered:', sw)
            await b.close()
    finally:
        srv.terminate()
    if errors:
        print('Page errors:'); [print(' ', e) for e in errors]; sys.exit(1)
    print('Smoke test passed.')

asyncio.run(main())
