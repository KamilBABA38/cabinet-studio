/* The page that a customer opens: the kitchen in 3D to look at. It draws with the same code as the
   app. `vite build --mode viewer` leaves everything else of the app out (see vite.config.js). */
import '../view3d.js';
import { K } from '../core.js';
import * as M from '../moldings.js';
import { readShared } from '../links/share.js';
import { openPicture } from './picture.js';
import { ground, inTheWay, near, step } from './walk.js';

const $ = (s) => document.querySelector(s),
  V = K.view,
  EYE = 62,
  DOOR = 95,
  TRAY = 10,
  UPDOWN = 1.2;
let P,
  view,
  free,
  walking = false,
  at = [0, 0],
  look = 0,
  tilt = 0,
  goal = null,
  last = 0,
  loop = 0;
const held = new Set();

function message(title, text) {
  $('#wait').replaceChildren(
    Object.assign(document.createElement('b'), { textContent: title }),
    Object.assign(document.createElement('p'), { textContent: text }),
  );
  $('#wait').hidden = false;
}

/* ----- Doors and drawers ----- */
const opens = (i) =>
  i.src === 'cab' &&
  !M.isMold(i) &&
  (K.isCorner(i) || K.fronts(i).some((f) => f.k === 'door' || f.k === 'glass'));
const slides = (i, n) => i.src === 'cab' && ['drawer', 'pull'].includes(K.fronts(i)[n]?.k);
function setDoors(i, open) {
  if (!opens(i)) return;
  if (open) Object.assign(i, { open: DOOR, ...(i.boxes && { pull: TRAY }) });
  else {
    delete i.open;
    delete i.pull;
  }
}
const anyOpen = () => P.items.some((i) => (i.open && opens(i)) || i.slid?.length);
/* ids: the cabinets whose doors moved */
function redraw(ids) {
  view.change(V.own.renew(ids));
  $('#doors').textContent = anyOpen() ? 'Close all' : 'Open all';
}
function tapped({ id, front, point }) {
  const i = P.items.find((q) => q.id === id);
  if (i && slides(i, front)) {
    const old = i.slid ?? [];
    i.slid = old.includes(front) ? old.filter((n) => n !== front) : [...old, front];
  } else if (i && opens(i)) setDoors(i, !i.open);
  else {
    /* a tap on the floor walks there */
    if (walking && !i && point && point[1] < 1) {
      goal = near(free, [point[0], point[2]]);
      run();
    }
    return;
  }
  redraw([i.id]);
}

/* ----- Walking ----- */
function place() {
  const r = Math.cos(tilt) * 10;
  V.setView({
    pos: [at[0], EYE, at[1]],
    target: [at[0] + Math.cos(look) * r, EYE + Math.sin(tilt) * 10, at[1] + Math.sin(look) * r],
    fov: innerWidth < innerHeight ? 75 : 62,
  });
}
const on = (...keys) => (keys.some((k) => held.has(k)) ? 1 : 0);
function move(now) {
  loop = 0;
  if (!walking) return;
  const t = Math.min(0.05, Math.max(0.001, (now - last) / 1000)),
    ahead = on('w', 'arrowup', 'ahead') - on('s', 'arrowdown', 'back'),
    aside = on('d') - on('a'),
    turn = on('arrowright', 'right') - on('arrowleft', 'left');
  last = now;
  if (ahead || aside) {
    goal = null;
    at = step(free, at, look, ahead * 62 * t, aside * 62 * t);
  }
  look += turn * 1.4 * t;
  if (goal) {
    const [dx, dy] = [goal[0] - at[0], goal[1] - at[1]],
      k = t * 4;
    if (Math.hypot(dx, dy) < 0.5) goal = null;
    else at = [at[0] + dx * k, at[1] + dy * k];
  }
  place();
  if (goal || held.size) loop = requestAnimationFrame(move);
}
function run() {
  if (loop || !walking) return;
  last = performance.now();
  loop = requestAnimationFrame(move);
}
function setMode(walk) {
  walking = walk;
  goal = null;
  held.clear();
  V.controls.enabled = !walk;
  V.controls.maxPolarAngle = Math.PI * (walk ? 1 : 0.56);
  if (walk) {
    V.camera('eye');
    const { pos, target } = V.getView();
    at = near(free, [pos[0], pos[2]], 200) ?? [pos[0], pos[2]];
    look = Math.atan2(target[2] - at[1], target[0] - at[0]);
    tilt = -0.12;
    place();
  } else {
    V.camera('auto');
    /* a phone held upright needs more distance to show the whole kitchen */
    const { pos, target, fov } = V.getView(),
      k = Math.max(1, (1.25 * innerHeight) / innerWidth);
    V.setView({ pos: pos.map((v, n) => target[n] + (v - target[n]) * k), target, fov });
  }
  document.body.classList.toggle('walk', walk);
  $('#walk').setAttribute('aria-pressed', walk);
  $('#over').setAttribute('aria-pressed', !walk);
  $('#help').textContent = walk
    ? 'Drag to look around. Tap the floor to walk there. Tap a cabinet to open it.'
    : 'Drag to turn. Pinch or scroll to zoom. Tap a cabinet to open it.';
}
function controls() {
  const gl = $('#gl');
  let from = null;
  gl.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) from = [e.clientX, e.clientY];
  });
  addEventListener('pointermove', (e) => {
    if (!walking || !from || !e.isPrimary) return;
    /* the kitchen follows the finger */
    look -= ((e.clientX - from[0]) / innerHeight) * 1.6;
    tilt += ((e.clientY - from[1]) / innerHeight) * 1.6;
    tilt = Math.max(-UPDOWN, Math.min(UPDOWN, tilt));
    from = [e.clientX, e.clientY];
    place();
  });
  for (const k of ['pointerup', 'pointercancel'])
    addEventListener(k, (e) => {
      if (e.isPrimary) from = null;
    });
  gl.addEventListener(
    'wheel',
    (e) => {
      if (!walking) return;
      e.preventDefault();
      goal = null;
      at = step(free, at, look, -Math.sign(e.deltaY) * 6);
      place();
    },
    { passive: false },
  );
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (!walking || e.ctrlKey || e.metaKey || !/^(arrow\w+|[wasd])$/.test(k)) return;
    e.preventDefault();
    held.add(k);
    run();
  });
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  addEventListener('blur', () => held.clear());
  for (const b of document.querySelectorAll('#pad button')) {
    b.addEventListener('pointerdown', () => {
      held.add(b.dataset.go);
      run();
    });
    for (const k of ['pointerup', 'pointerleave', 'pointercancel'])
      b.addEventListener(k, () => held.delete(b.dataset.go));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  $('#walk').onclick = () => setMode(true);
  $('#over').onclick = () => setMode(false);
  $('#doors').onclick = () => {
    const open = !anyOpen(),
      look = (i) => [i.open, i.slid?.length].join(),
      moved = P.items.filter((i) => {
        const was = look(i);
        setDoors(i, open);
        if (!open) delete i.slid;
        return look(i) !== was;
      });
    redraw(moved.map((i) => i.id));
  };
  addEventListener('kdsel', (e) => tapped(e.detail));
  /* a phone that was turned */
  matchMedia('(orientation: portrait)').addEventListener('change', () =>
    setTimeout(() => (walking ? place() : setMode(false)), 150),
  );
}

async function start() {
  const id = location.pathname.match(/^\/k\/([\w-]{22})$/)?.[1];
  let data = null;
  if (id) {
    try {
      const r = await fetch('/api/links/' + id);
      if (r.ok) data = readShared(await r.json());
      else if (r.status !== 404)
        return message('Please try again later', 'The kitchen could not be loaded right now.');
    } catch {
      return message('No connection', 'Check your internet and open the link again.');
    }
  }
  if (!data) return message('This link is not active', 'Ask for a new link.');
  P = data;
  for (const m of data.mats) K.MATS.set(m.id, m);
  K.open(P);
  K.accBoxes = (i) => i.boxes ?? [];
  free = ground(P, {
    boxOf: K.box,
    solid: (i) => !K.OPEN.has(i.type) && !M.isMold(i) && inTheWay(i),
    passage: (i) => i.type === 'door' || i.type === 'opening',
  });
  try {
    view = await openPicture(V, $('#gl'), P);
    controls();
    setMode(false);
  } catch (e) {
    console.error(e);
    return message('3D does not work here', 'Try another browser, or another phone or computer.');
  }
  $('#bar').hidden = false;
  $('#wait').hidden = true;
}
start();
