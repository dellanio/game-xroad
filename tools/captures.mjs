// The pictures for the visual gate and the README, 1920 x 1080. Use, with the dev server running:
// node tools/shot.mjs docs/game/captures tools/captures.mjs 1920x1080 "http://localhost:5199/?test"   (SCENES=avenue,beach picks some)
const SCENES = {
  avenue: { place: [1.85, 92, 0, 15], seconds: 0.7, keys: { throttle: 1 } },
  beach: { place: [66, 320, -0.12, 31], seconds: 0.8, keys: { throttle: 1 } },
  jump: { place: [22, 58, -Math.PI / 2 + 0.55, 29], seconds: 1.16, keys: { throttle: 1, steer: 0.35 } },
  splash: { place: [119, 230, 0, 36], seconds: 1.3, keys: { throttle: 1, steer: 0.05 } },
  drift: { place: [1.85, 860, 0, 26], seconds: 0.95, keys: { throttle: 1, steer: 0.85, handbrake: true } },
  park: { place: [33, 880, 0, 20], seconds: 0.8, keys: { throttle: 1 } },
};
export default async ({ page, shot }) => {
  for (const name of (process.env.SCENES ?? Object.keys(SCENES).join()).split(',')) {
    const r = await page.evaluate((s) => { const G = window.__game; G.run(0.5); G.place(...s.place); G.run(s.seconds, s.keys); G.draw(); G.run(1 / 60, s.keys); G.draw(); document.querySelector('#hint').style.display = 'none'; /* gone after nine seconds of driving */ return { ...G.info, mph: Math.round(G.hero.mph), at: G.hero.now.p.toArray().map((v) => +v.toFixed(1)) }; }, SCENES[name]);
    await shot(name); console.log(name, JSON.stringify(r));
  }
};
