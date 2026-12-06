"""Look reviews: gallery screenshots per theme and a theme grid contact sheet
(each theme at hole sizes 1, 4, 10 and 20 m). Writes PNGs to test/out/."""
import asyncio, os
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
ROOT = '/home/claude/bhs'; OUT = f'{ROOT}/test/out'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
THEMES = ['city', 'nature', 'garden', 'alien']; SIZES = [1, 4, 10, 20]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        pg = await b.new_page(viewport={'width': 1240, 'height': 900})
        for t in THEMES:
            await pg.goto(f'file://{ROOT}/dist/gallery.html#{t}'); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=f'{OUT}/gallery_{t}.png', full_page=True)
        pg2 = await b.new_page(viewport={'width': 640, 'height': 400})
        await pg2.goto(f'file://{ROOT}/dist/index.html'); await pg2.wait_for_timeout(300)
        for t in THEMES:
            await pg2.evaluate('(t) => { window.__bhs.startLevel({type:"expedition", params:{theme:t, goal:"devour", size:"large", seed:"grid"}}); const g = window.__bhs.game; g.setQuality = () => {}; g.quality = "high"; }', t)
            for s in SIZES:
                await pg2.evaluate('''(s) => { const g = window.__bhs.game; g.ui.hideTip(); g.ui.clearToasts(); document.getElementById('hud').style.display = 'none';
                    const r = s / 2; g.player.r = r; g.player.rDisp = r; const W = g.W; g.player.x = W * (0.35 + 0.1 * Math.log2(s)); g.player.z = W * 0.55; g.updateCamera(1, true); }''', s)
                await pg2.wait_for_timeout(700)
                await pg2.screenshot(path=f'{OUT}/grid_{t}_{s}.png')
        await b.close()
    # contact sheet
    w, h, pad, top = 640, 400, 8, 34
    sheet = Image.new('RGB', (pad + len(SIZES) * (w // 2 + pad), top + len(THEMES) * (h // 2 + top)), (21, 19, 17))
    d = ImageDraw.Draw(sheet)
    try: f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 16)
    except Exception: f = None
    for j, s in enumerate(SIZES): d.text((pad + j * (w // 2 + pad) + 6, 8), f'hole {s} m', fill=(245, 241, 234), font=f)
    for i, t in enumerate(THEMES):
        y = top + i * (h // 2 + top)
        d.text((pad + 4, y - 4 + (0 if i == 0 else 0)), '', fill=(245, 241, 234), font=f)
        for j, s in enumerate(SIZES):
            im = Image.open(f'{OUT}/grid_{t}_{s}.png').resize((w // 2, h // 2))
            sheet.paste(im, (pad + j * (w // 2 + pad), y + 8))
        d.text((pad + 6, y + 12), t.upper(), fill=(255, 179, 92), font=f)
    sheet.save(f'{OUT}/theme_grid.png')
    print('look: gallery + theme grid written')

asyncio.run(main())
