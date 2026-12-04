// Morgrain Manor: deployment (battle.js createBattle). The host forms up on the drive inside the south edge,
// the nearest ground to the estate gate first; the garrison, when it is not spread over its posts, fills the
// house's rooms from the Banquet Hall outwards. Layout: src/data/manor.js.
import { DEPLOY, ROOMS, HOUSE } from '../data/manor.js';

export function manorSpawnTiles(b, scn, side, open) {
  const W = b.W, tiles = [];
  if (side === 0) {
    const d = scn.manor?.deploy || DEPLOY, gx = d.x + d.w / 2;
    for (let y = d.y; y < Math.min(b.H - 1, d.y + d.h); y++) for (let x = d.x; x < d.x + d.w; x++) {
      if (!open(x, y) || b.level[y * W + x] > 0) continue;
      tiles.push({ i: y * W + x, k: Math.hypot(x - gx, (y - d.y) * 1.3) });
    }
  } else {
    const hx = HOUSE.x + 30, hy = HOUSE.y + 60;
    for (const r of ROOMS) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (!open(x, y) || b.level[y * W + x] > 0) continue;
      tiles.push({ i: y * W + x, k: Math.hypot(x - hx, y - hy) });
    }
  }
  tiles.sort((a, c) => a.k - c.k);
  return tiles.map((t) => t.i);
}
