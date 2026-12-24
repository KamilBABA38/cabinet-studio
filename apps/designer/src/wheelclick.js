/* Two quick presses of the mouse wheel. The browser has no double-click event for the middle button,
   so the presses are measured here. A press that moves is a drag of the view and never counts. */
export function wheelClicks({ time = 500, move = 6 } = {}) {
  let first = null,
    press = null;
  const near = (a, x, y) => Math.hypot(a.x - x, a.y - y) <= move;
  return {
    down(t, x, y) {
      press = { t, x, y, second: !!first && t - first.t <= time && near(first, x, y) };
      first = null;
    },
    /* true when this ends the second press */
    up(x, y) {
      const p = press;
      press = null;
      if (!p || !near(p, x, y)) return false;
      if (!p.second) first = p;
      return p.second;
    },
    /* another button was pressed in between */
    reset() {
      first = press = null;
    },
  };
}
