// Six frames, 100 ms apart, for the "motion" line of the visual gate. With the dev server running:
// node tools/shot.mjs .shots/motion tools/motion.mjs 960x540 "http://localhost:5199/?test"
export default async ({ page, shot }) => {
  await page.evaluate(() => { const G = window.__game; G.run(0.5); G.place(76, 30, 0, 32); G.run(0.7, { throttle: 1 }); });
  for (let i = 0; i < 6; i++) { await page.evaluate(() => { const G = window.__game, k = { throttle: 1, steer: 0.25 }; G.run(5 / 60, k); G.draw(); G.run(1 / 60, k); G.draw(); }); await shot(`motion-${i + 1}`); }
};
