// The panel: beside the map on a wide screen, a sheet over its foot on a phone that slides open and
// shut and can be dragged to half or full height. Call setup() once; it wires the controls and folds
// the sheet away on a phone. calm() says whether to skip the motion (the Display setting).
import { snapSheet } from './ui.js';

const $ = id => document.getElementById(id);
const opts = { calm: () => false };

// Minimised, the panel is just the search box, play/pause and the button to open it again.
export const setMinimised = min => {
  if (!min && phone()) dispatchEvent(new Event('sheetopen'));  // on a phone the open sheet and the station card take turns
  $('panel').classList.toggle('min', min);
  $('full').inert = min;  // folded away: out of the tab order and hidden from screen readers
  $('toggle').setAttribute('aria-expanded', String(!min));
  $('toggle').setAttribute('aria-label', min ? 'Show the whole panel' : 'Minimise the panel');
  $('toggle').title = min ? 'Maximise' : 'Minimise';
};
// On a phone the sheet slides up out of its bar when opened and back down into it when closed.
export function slide(min) {
  const p = $('panel'), still = opts.calm() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (p.getAnimations().length) return;  // already sliding
  if (!phone() || still) return setMinimised(min);
  const ease = { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' };
  if (!min) {
    const from = p.offsetHeight;
    setMinimised(false);
    p.animate([{ transform: `translateY(${p.offsetHeight - from}px)` }, { transform: 'none' }], ease);
    return;
  }
  const down = p.animate([{ transform: 'none' }, { transform: `translateY(${$('full').offsetHeight}px)` }], { ...ease, easing: 'ease-in', fill: 'forwards' });
  down.finished.then(() => { setMinimised(true); down.cancel(); layout(); });
}
let sheetDrag = false;  // the map's padding waits until the sheet settles
export const phone = () => matchMedia('(max-width: 600px)').matches;
export function layout() {
  if (sheetDrag) return;
  const open = !$('panel').classList.contains('min') && !document.documentElement.classList.contains('embed'), h = $('panel').offsetHeight;
  document.body.classList.toggle('rail', open && !phone());
  document.documentElement.style.setProperty('--sheet', `${phone() ? h : 0}px`);
  if (window.map) window.map.setPadding(phone() ? { left: 0, bottom: h } : { left: open ? 340 : 0, bottom: 0 });
}
// On a phone the grip drags the sheet. Let go, it settles closed, at half the screen or open in full:
// the nearest, or the next one the way it was flicked. A tap on the grip opens or closes it.
function drag(e) {
  const p = $('panel'), grip = e.currentTarget;
  if (!phone() || p.getAnimations().length) return;
  grip.setPointerCapture(e.pointerId);
  const was = p.classList.contains('min'), h0 = p.offsetHeight, y0 = e.clientY;
  let h = h0, v = 0, last = [e.timeStamp, y0], stops = null;
  const move = ev => {
    if (!stops && Math.abs(ev.clientY - y0) < 6) return;
    if (!stops) {  // the first real move: hold the sheet at its height and unfold what it covers
      sheetDrag = true;
      p.style.height = `${h0}px`;
      p.classList.remove('half');
      setMinimised(false);
      const closed = $('full').offsetTop + parseFloat(getComputedStyle(p).paddingBottom);
      const open = Math.max(closed, Math.min(innerHeight * 0.7, closed + $('full').firstElementChild.scrollHeight));
      stops = [closed, Math.min(Math.max(closed, innerHeight * 0.45), open), open];
    }
    h = Math.min(Math.max(h0 + y0 - ev.clientY, stops[0]), stops[2]);
    p.style.height = `${h}px`;
    const dt = ev.timeStamp - last[0];
    if (dt > 0) v = 0.6 * v + 0.4 * (last[1] - ev.clientY) / dt;
    last = [ev.timeStamp, ev.clientY];
  };
  const up = ev => {
    for (const [type, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) grip.removeEventListener(type, f);
    if (!stops) { slide(!was); return layout(); }
    if (ev.timeStamp - last[0] > 100) v = 0;  // held still before letting go: not a flick
    const to = snapSheet(h, v, stops), end = () => {
      setMinimised(to === stops[0]);
      p.classList.toggle('half', to === stops[1] && to !== stops[2]);
      p.style.height = '';
      sheetDrag = false;
      layout();
    };
    if (opts.calm() || matchMedia('(prefers-reduced-motion: reduce)').matches) return end();
    const a = p.animate([{ height: `${h}px` }, { height: `${to}px` }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
    a.finished.then(() => { end(); a.cancel(); });
  };
  for (const [ev, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) grip.addEventListener(ev, f);
}

export function setup({ calm }) {
  opts.calm = calm;
  $('toggle').addEventListener('click', () => { slide(!$('panel').classList.contains('min')); layout(); });
  $('panel').querySelector('.grip').addEventListener('pointerdown', drag);  // not the trip card's
  addEventListener('resize', layout);
  if (phone()) { $('more').open = false; setMinimised(true); }  // leave a phone's screen to the map
}
