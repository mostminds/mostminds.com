// Morgrain Manor: deployment (battle.js createBattle). The host forms up in the forecourt before the main door,
// the nearest ground to the gate first; the garrison, when it is not spread over its posts, fills the house's
// rooms, nearest the headquarters first. Layout: src/data/manor.js.
import { MANOR_ORIGIN, ROOMS } from '../data/manor.js';

export function manorSpawnTiles(b, scn, side, open) {
  const W = b.W, ox = MANOR_ORIGIN.x, oy = MANOR_ORIGIN.y;
  const gate = { x: ox + 30, y: oy + 88 };
  const tiles = [];
  if (side === 0) {
    // the forecourt: south of the house's south front, from the gate outwards
    for (let y = oy + 92; y < b.H - 2; y++) for (let x = ox - 10; x < ox + 72; x++) {
      if (!open(x, y)) continue;
      tiles.push({ i: y * W + x, k: Math.hypot(x - gate.x, (y - gate.y) * 1.2) });
    }
  } else {
    // the rooms of the house
    for (const k of Object.keys(ROOMS)) {
      const r = ROOMS[k];
      for (let y = r.y + oy; y < r.y + r.h + oy; y++) for (let x = r.x + ox; x < r.x + r.w + ox; x++) {
        if (!open(x, y)) continue;
        tiles.push({ i: y * W + x, k: Math.hypot(x - gate.x, (y - gate.y) * 0.6) });
      }
    }
  }
  tiles.sort((a, c) => a.k - c.k);
  return tiles.map((t) => t.i);
}
