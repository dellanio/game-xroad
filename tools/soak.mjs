// Drives at random for some minutes of game time without drawing, and checks after every second that nothing breaks.
// Use: node tools/shot.mjs <out-dir> tools/soak.mjs
const MINUTES = Number(process.env.MINUTES ?? 3), SEED = Number(process.env.SEED ?? 1);
export default async ({ page, shot }) => {
  const total = { broken: 0, crashes: 0, flying: 0, ms: 0, ticks: 0, worst: 0, spots: new Set() }; const bad = [];
  for (let part = 0; part < MINUTES * 3; part++) {
    const r = await page.evaluate(({ part, seed }) => {
      const G = window.__game, out = { bad: [], ms: 0, ticks: 0, worst: 0, crashes: 0, flying: 0, spots: [] }; let s = seed * 7919 + part * 104729; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      let cmd = {}; if (part % 3 === 0) G.place([1.85, 76, 118, 25][(part / 3) % 4], (part * 97) % 1440, 0, 15);
      for (let sec = 0; sec < 20; sec++) {
        if (sec % 2 === 0) { const h = G.hero, x = h.now.p.x; const back = x > 150 ? 1 : x < -15 ? -1 : 0; cmd = { throttle: rnd() < 0.9 ? 1 : -1, steer: back || (rnd() < 0.45 ? (rnd() - 0.5) * 1.6 : 0), handbrake: rnd() < 0.12, boost: rnd() < 0.3 }; }
        const t = performance.now(); G.run(1, cmd); const ms = performance.now() - t; out.ms += ms; out.ticks += 60; out.worst = Math.max(out.worst, ms / 60); if (sec % 5 === 4 && G.hero.speed < 1.5) G.hero.reset();
        const p = G.hero.now.p, all = [p.x, p.y, p.z, G.hero.mph, ...G.traffic.cars.flatMap((c) => [c.p1.x, c.p1.y, c.p1.z]), ...G.people.people.flatMap((q) => [q.p.x, q.p.y, q.p.z]), ...G.pool.live.flatMap((o) => o.p1.toArray())];
        if (!all.every(Number.isFinite)) out.bad.push('not a number'); if (p.y < -3 || p.y > 30 || p.x < -30 || p.x > 190) out.bad.push(`car at ${p.toArray().map(Math.round)}`); if (G.pool.live.length > 120 || G.pool.litter.length > 161 || G.particles.alive > 600) out.bad.push('over a limit'); if (G.pool.live.length + G.pool.free.length !== 120) out.bad.push(`bodies lost: ${G.pool.live.length} + ${G.pool.free.length}`); if (Math.abs(p.z) > 1440 * 4.2) out.bad.push('strip did not start over'); const away = G.traffic.cars.filter((c) => c.state !== 'out' && Math.abs(c.p1.z - p.z) > 330).length; if (away > 2) out.bad.push(`${away} cars left behind`);
        out.crashes = Math.max(out.crashes, G.traffic.cars.filter((c) => c.smoke > 0).length); out.flying = Math.max(out.flying, G.people.people.filter((q) => q.state === 'fly').length); out.spots.push(G.hero.surface);
      }
      out.broken = G.pool.count; return out;
    }, { part, seed: SEED });
    bad.push(...r.bad); total.broken = r.broken; total.ms += r.ms; total.ticks += r.ticks; total.worst = Math.max(total.worst, r.worst); total.crashes = Math.max(total.crashes, r.crashes); total.flying = Math.max(total.flying, r.flying); r.spots.forEach((x) => total.spots.add(x));
  }
  await page.evaluate(() => { const G = window.__game; G.draw(); G.draw(); }); await shot(`soak-${SEED}`);
  console.log(JSON.stringify({ seed: SEED, minutes: MINUTES, broken: total.broken, crashed: total.crashes, tumbling: total.flying, surfaces: [...total.spots], cpuMsPerStep: +(total.ms / total.ticks).toFixed(2), worstSecond: +total.worst.toFixed(2), bad: [...new Set(bad)] }));
  if (bad.length) process.exitCode = 1;
};
