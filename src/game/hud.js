const ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.4L12 18.5v-13L7.4 9.5z" fill="currentColor"/>', LOUD = '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8"/></svg>', OFF = '<path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

/** Speed, one line of help that goes away, sound button. Nothing else. */
export function createHud({ muted, onMute }) {
  const $ = (s) => document.querySelector(s), num = $('#speed b'), hint = $('#hint'), sound = $('#sound'), boost = $('#boost'), bar = $('#boost i'); let shown = -1, left = 9, was = 1; hint.innerHTML = '<b>WASD</b> Drive<i>•</i><b>Space</b> Drift<i>•</i><b>Shift</b> Boost<i>•</i><b>R</b> Reset'; const icon = (m) => { sound.innerHTML = ON + (m ? OFF : LOUD); sound.setAttribute('aria-pressed', String(!m)); }; icon(muted); sound.addEventListener('click', () => { icon(onMute()); sound.blur(); });
  return { icon, update(dt, mph, level, driving) { const v = Math.round(mph); if (v !== shown) { shown = v; num.textContent = v; } if (driving && left > 0) { left -= dt; if (left <= 0) hint.style.opacity = 0; } if (level !== was) { bar.style.transform = `scaleX(${level.toFixed(3)})`; boost.style.opacity = level < 0.995 ? 0.9 : 0; was = level; } } };
}
