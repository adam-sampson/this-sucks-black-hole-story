"""Tech and scripted tests with rendering on: frame budget, memory, console
errors, inputs, screen sizes, saves, label overlap, stuck/creative scripts.
Writes test/out/tech.json and screenshots to test/out/screens/."""
import asyncio, json, os
from playwright.async_api import async_playwright
ROOT = '/home/claude/bhs'; URL = f'file://{ROOT}/dist/index.html'
OUT = f'{ROOT}/test/out'; os.makedirs(f'{OUT}/screens', exist_ok=True)
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info']
T = {}
def rec(name, ok, detail=''): T[name] = {'ok': bool(ok), 'detail': detail}; print(('PASS ' if ok else 'FAIL ') + name, detail)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800})
        pg = await ctx.new_page()
        console = []
        pg.on('console', lambda m: console.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: console.append(f'pageerror: {e}'))
        await pg.goto(URL); await pg.wait_for_timeout(400)
        await pg.evaluate('() => { const g = window.__bhs.game; g.setQuality = () => {}; g.quality = "high"; }')

        # 17. frame budget at the largest size, per theme
        worst = {'calls': 0, 'tris': 0}; det = []
        for th in ['city', 'nature', 'garden', 'alien']:
            await pg.evaluate('(th) => window.__bhs.startLevel({type:"expedition", params:{theme:th, goal:"devour", size:"large", seed:"tech"}})', th)
            for r in [0.5, 12]:
                info = await pg.evaluate('''async (r) => { const g = window.__bhs.game; g.setQuality = () => {}; g.player.r = r; g.player.rDisp = r; g.player.x = g.W/2; g.player.z = g.W/2; g.updateCamera(1, true);
                    await new Promise(res => setTimeout(res, 300)); const i = g.renderer.info.render; return { calls: i.calls, tris: i.triangles }; }''', r)
                worst['calls'] = max(worst['calls'], info['calls']); worst['tris'] = max(worst['tris'], info['tris'])
                det.append(f"{th} r{r}: {info['calls']} calls, {info['tris']//1000}k tris")
        rec('17 frame budget', worst['calls'] < 200 and worst['tris'] < 300000, f"worst {worst['calls']} calls, {worst['tris']//1000}k tris; " + '; '.join(det))

        # 18. memory across 10 level loads
        mem = []
        for i in range(10):
            await pg.evaluate('(i) => window.__bhs.startLevel({type:"expedition", params:{theme:["city","nature","garden","alien"][i%4], goal:"devour", size:"medium", seed:"mem"+(i%4)}})', i)
            await pg.wait_for_timeout(250)
            mem.append(await pg.evaluate('() => { const m = window.__bhs.game.renderer.info.memory; return { geo: m.geometries, tex: m.textures, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0 }; }'))
        # compare the same theme four loads apart (themes differ in how many meshes they need)
        grow = max(mem[i + 4]['geo'] - mem[i]['geo'] for i in range(1, 6))
        base = min(mem[i]['geo'] for i in range(1, 6))
        rec('18 memory', grow <= max(8, base * 0.1) and mem[-1]['tex'] <= mem[1]['tex'] + 4, f"same-theme growth {grow} geometries (loads: {', '.join(str(m['geo']) for m in mem)}), textures {mem[1]['tex']}→{mem[-1]['tex']}, heap {mem[1]['heap']}→{mem[-1]['heap']} MB")

        # 20. inputs
        await pg.evaluate('() => window.__bhs.startLevel({type:"tutorial", idx:0})')
        await pg.wait_for_timeout(300)
        x0 = await pg.evaluate('() => window.__bhs.game.player.x')
        await pg.keyboard.down('d'); await pg.wait_for_timeout(700); await pg.keyboard.up('d')
        kb = (await pg.evaluate('() => window.__bhs.game.player.x')) - x0
        z0 = await pg.evaluate('() => window.__bhs.game.player.z')
        await pg.mouse.move(640, 120); await pg.mouse.down(); await pg.wait_for_timeout(700); await pg.mouse.up()
        ms = z0 - (await pg.evaluate('() => window.__bhs.game.player.z'))
        x1 = await pg.evaluate('() => window.__bhs.game.player.x')
        await pg.evaluate('''() => { const c = document.getElementById('view'); const ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, {pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true}));
            ev('pointerdown', 300, 500); ev('pointermove', 260, 500); window.__ev = ev; }''')
        await pg.wait_for_timeout(700); await pg.evaluate('() => window.__ev("pointerup", 260, 500)')
        tc = x1 - (await pg.evaluate('() => window.__bhs.game.player.x'))
        dash_hidden = await pg.evaluate('() => { const g = window.__bhs.game; g.player.dashCharge = 1; g.tryDash(); return g.player.dashT <= 0 && document.getElementById("dashBtn").classList.contains("hidden"); }')
        await pg.evaluate('() => window.__bhs.startLevel({type:"expedition", params:{theme:"city", goal:"predator", size:"small", seed:"dash"}})')
        dash_ok = await pg.evaluate('() => { const g = window.__bhs.game; g.player.dashCharge = 1; g.tryDash(); return g.player.dashT > 0; }')
        rec('20 inputs', kb > 0.5 and ms > 0.5 and tc > 0.5 and dash_hidden and dash_ok, f"keyboard {kb:.1f} m, mouse {ms:.1f} m, touch {tc:.1f} m, dash hidden w/o rival {dash_hidden}, dash with rival {dash_ok}")

        # 23. label overlap (levers, plates, vault, rival labels vs each other and HUD)
        overl = []
        for spec, rr in [({'type':'tutorial','idx':1}, [1, 3, 8]), ({'type':'expedition','params':{'theme':'alien','goal':'breach','size':'medium','seed':'lbl'}}, [1, 4, 10])]:
            await pg.evaluate('(s) => window.__bhs.startLevel(s)', spec)
            for r in rr:
                n = await pg.evaluate('''async (r) => { const g = window.__bhs.game, T = window.__bhs.THREE; g.ui.hideTip(); g.player.r = r; g.player.rDisp = r;
                    const v = g.level.vault; g.player.x = v.x; g.player.z = v.z + v.L / 2 + 6 + r; g.updateCamera(1, true); await new Promise(res => setTimeout(res, 150));
                    const rects = []; const W = innerWidth, H = innerHeight, v3 = new T.Vector3();
                    g.scene.traverse((o) => { if (!o.isSprite || !o.visible) return; o.getWorldPosition(v3); const d = v3.distanceTo(g.camera.position); const p = v3.clone().project(g.camera); if (p.z > 1) return;
                      const hpx = (H / 2) / Math.tan((g.camera.fov * Math.PI / 180) / 2); const w = o.scale.x * hpx / d, h = o.scale.y * hpx / d; const cx = (p.x + 1) / 2 * W, cy = (1 - p.y) / 2 * H;
                      if (cx < 0 || cy < 0 || cx > W || cy > H) return; rects.push({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, kind: 'label' }); });
                    for (const id of ['.goalbox', '.stat', '#timer', '#pauseBtn']) { const e = document.querySelector(id).getBoundingClientRect(); rects.push({ x0: e.left, x1: e.right, y0: e.top, y1: e.bottom, kind: 'hud' }); }
                    let n = 0; for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a.kind === 'hud' && b.kind === 'hud') continue;
                      if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 6 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 6) n++; } return n; }''', r)
                overl.append(n)
        rec('23 labels', sum(overl) == 0, f"overlaps per view {overl}")

        # 15/16. scripted stuck and creative cases
        await pg.evaluate('() => window.__bhs.startLevel({type:"tutorial", idx:1})')
        st = await pg.evaluate('''() => { const g = window.__bhs.game; let shown = 0; g.ui.showStuck = () => { shown++; }; for (const o of g.objects) if (!o.wall && !o.pylon) { o.state = 3; g.gridRemove(o); }
            g.player.r = 2.0; g.stuckTimer = 0; g.update(0.02); return shown; }''')
        await pg.evaluate('() => window.__bhs.startLevel({type:"expedition", params:{theme:"city", goal:"biggame", size:"small", seed:"stk"}})')
        st2 = await pg.evaluate('''() => { const g = window.__bhs.game; let shown = 0; g.ui.showStuck = () => { shown++; }; for (const o of g.objects) if (!o.landmark && !o.wall && !o.pylon) { o.state = 3; g.gridRemove(o); } g.stuckTimer = 0; g.update(0.02); return shown; }''')
        await pg.evaluate('() => window.__bhs.startLevel({type:"expedition", params:{theme:"nature", goal:"predator", size:"small", seed:"stk"}})')
        st3 = await pg.evaluate('''() => { const g = window.__bhs.game; let shown = 0; g.ui.showStuck = () => { shown++; }; g.rival.r = 15; g.rival.x = 3; g.rival.z = 3; g.player.x = g.W - 5; g.player.z = g.W - 5; g.stuckTimer = 0; g.update(0.02); return shown; }''')
        rec('15 stuck detector (real dead ends)', st == 1 and st2 == 1 and st3 == 1, f"crates gone {st}, landmark out of reach {st2}, rival too big {st3}")
        await pg.evaluate('() => window.__bhs.startLevel({type:"tutorial", idx:1})')
        cr = await pg.evaluate('''() => { const g = window.__bhs.game; let res = null; g.ui.showResult = (x) => { res = x; }; const v = g.level.vault; g.player.r = 5; g.player.x = v.x; g.player.z = v.z - v.L/2 - 3;
            for (let i = 0; i < 400 && g.running; i++) { g.player.z += 0.05; g.update(1/30); } return { win: g.result && g.result.win, creative: g.result && g.result.creative }; }''')
        rec('16 creative route', cr.get('win') and cr.get('creative'), json.dumps(cr))

        # 22. saves
        await pg.evaluate('() => { localStorage.setItem("bhs-save-v1", JSON.stringify({ stars: { t1: 2 }, settings: { quality: "low", sound: false } })); }')
        await pg.reload(); await pg.wait_for_timeout(400)
        await pg.click('#goTutorial'); await pg.wait_for_timeout(150)
        stars = await pg.evaluate('() => document.querySelector(".levelcard .stars").textContent.replace(/[^★]/g, "").length')
        ctx2 = await b.new_context(viewport={'width': 800, 'height': 600})
        await ctx2.add_init_script('Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });')
        pg2 = await ctx2.new_page(); e2 = []
        pg2.on('pageerror', lambda e: e2.append(str(e)))
        await pg2.goto(URL); await pg2.wait_for_timeout(400)
        await pg2.click('#goTutorial'); await pg2.click('.levelcard >> nth=0'); await pg2.wait_for_timeout(500)
        playing = await pg2.evaluate('() => window.__bhs.game.running')
        rec('22 saves', stars >= 2 and playing and not e2, f"stars after reload {stars}; storage blocked: playing {playing}, errors {e2[:1]}")
        await ctx2.close()

        # 21. screens (desktop, portrait, landscape, rotate mid-level)
        sres = []
        for name, vw in [('desktop', (1280, 800)), ('portrait', (390, 844)), ('landscape', (844, 390))]:
            c = await b.new_context(viewport={'width': vw[0], 'height': vw[1]}, has_touch=name != 'desktop', is_mobile=name != 'desktop', device_scale_factor=2 if name != 'desktop' else 1)
            q = await c.new_page(); await q.goto(URL); await q.wait_for_timeout(300)
            await q.screenshot(path=f'{OUT}/screens/{name}_title.png')
            await q.evaluate('() => { window.__bhs.startLevel({type:"expedition", params:{theme:"garden", goal:"breach", size:"medium", seed:"scr"}}); window.__bhs.game.ui.hideTip(); }')
            await q.wait_for_timeout(900)
            await q.screenshot(path=f'{OUT}/screens/{name}_play.png')
            chk = await q.evaluate('''() => { const W = innerWidth, H = innerHeight; const bad = []; if (document.documentElement.scrollWidth > W + 1) bad.push('horizontal scroll');
                const rs = ['.goalbox', '.stat', '#timer', '#pauseBtn'].map(s => [s, document.querySelector(s).getBoundingClientRect()]);
                for (const [s, r] of rs) if (r.left < 0 || r.top < 0 || r.right > W + 1 || r.bottom > H + 1) bad.push(s + ' off-screen');
                for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i][1], b = rs[j][1]; if (Math.min(a.right, b.right) > Math.max(a.left, b.left) + 2 && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 2) bad.push(rs[i][0] + ' overlaps ' + rs[j][0]); }
                return bad; }''')
            if name == 'portrait':
                await q.set_viewport_size({'width': 844, 'height': 390}); await q.wait_for_timeout(400)
                asp = await q.evaluate('() => window.__bhs.game.camera.aspect')
                if abs(asp - 844/390) > 0.05: chk.append('camera did not follow rotate')
                await q.screenshot(path=f'{OUT}/screens/rotated_play.png')
            sres.append(f"{name}: {'ok' if not chk else ', '.join(chk)}")
            await c.close()
        rec('21 screens', all(s.endswith('ok') for s in sres), '; '.join(sres))

        # 19. console errors over a rendered bot run
        await pg.add_script_tag(content=open(f'{ROOT}/test/bot.js').read())
        for spec in [{'type':'expedition','params':{'theme':'nature','goal':'predator','size':'small','seed':'con'}}, {'type':'expedition','params':{'theme':'garden','goal':'breach','size':'small','seed':'con'}}]:
            await pg.evaluate('(s) => window.__bhs.startLevel(s)', spec)
            await pg.evaluate('() => window.__runBot(60, 1/20)')
        bad = [c for c in console if 'GPU stall' not in c and 'GL Driver' not in c]
        rec('19 console', not bad, f"{len(bad)} messages {bad[:3]}")
        await b.close()
    json.dump(T, open(f'{OUT}/tech.json', 'w'))

asyncio.run(main())
