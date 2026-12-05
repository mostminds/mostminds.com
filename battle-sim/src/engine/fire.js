// Fire: timber, thatch and canvas catch light when they are badly hurt or caught in a big blast, burn down
// slowly, and throw embers onto whatever burnable stands close by. Stone does not burn. Repairs put a fire out.
//   s.fire  ticks the fire still has to run (absent when it is not burning)
// Events: { type: 'fire', s, on } when a fire starts (on: true) or goes out (on: false).
import { STRUCTURES } from '../data/structures.js';

const BURNS = /house|hut|inn|tent|Tent|workshop|barracks|market|palisade|tree|pine|crate|hay|stable|yurt|longhouse|hovel|brewery|dock|barricade|deck|tower|hall|booth|Booth|stall|Stall|bench|Bench|cart|wagon|hoarding|Hoarding|canvas|Canvas|fence|Fence|hedge|thorn|kennel|shack|warren|Warren|carousel|ride/;
const STONE = /stone|Stone|wall(?!Fountain)|keep|castle|Castle|bastion|pyramid|ziggurat|Ziggurat|monolith|spire|Spire|temple|cathedral|crypt|statue|tier|Tier|gate|Gate|pillar|rock|Rock|marble|basalt|obsidian|glass|Glass|mausoleum/;
const cache = new Map();
/** whether a structure type burns */
export function burns(type) {
  if (cache.has(type)) return cache.get(type);
  const d = STRUCTURES[type];
  const v = !!d && !d.weapon && !d.level && !!d.hp && BURNS.test(`${type} ${d.model || ''}`) && !STONE.test(type);
  cache.set(type, v);
  return v;
}

/** set a structure alight (if it can burn and is not already) */
export function ignite(b, idx) {
  const s = b.structures[idx];
  if (!s || s.destroyed || s.fire || !burns(s.type)) return false;
  s.fire = 40 + b.rng.int(0, 30);
  b.events.push({ type: 'fire', s: idx, on: true });
  return true;
}

/** a hit may start a fire: the worse the wound and the bigger the blow, the likelier */
export function maybeIgnite(b, idx, dmg) {
  const s = b.structures[idx];
  if (!s || s.fire || !s.maxHp || !burns(s.type)) return;
  const hurt = 1 - s.hp / s.maxHp;
  const p = (hurt > 0.5 ? 0.05 : 0) + (dmg >= 60 ? 0.12 : dmg >= 30 ? 0.04 : 0);
  if (p > 0 && b.rng.chance(p)) ignite(b, idx);
}

/** every tick: fires eat their buildings and spread */
export function fireTick(b, damageStructure) {
  if (b.tick % 2) return;
  for (let i = 0; i < b.structures.length; i++) {
    const s = b.structures[i];
    if (!s.fire) continue;
    if (s.destroyed) { s.fire = 0; continue; }
    s.fire -= 2;
    if (s.fire <= 0 || (s.hp >= s.maxHp && s.mended)) { s.fire = 0; s.mended = false; b.events.push({ type: 'fire', s: i, on: false }); continue; }
    damageStructure(b, i, Math.max(2, Math.round(s.maxHp * 0.018)), null);
    // embers on the wind: anything burnable within a couple of tiles of its edge may catch
    if (b.tick % 6 === 0 && b.rng.chance(0.22)) {
      const near = [];
      for (let j = 0; j < b.structures.length; j++) {
        const o = b.structures[j];
        if (j === i || o.destroyed || o.fire || !burns(o.type)) continue;
        const gx = Math.max(0, o.x - (s.x + s.w), s.x - (o.x + o.w)), gy = Math.max(0, o.y - (s.y + s.h), s.y - (o.y + o.h));
        if (gx <= 2 && gy <= 2) near.push(j);
      }
      if (near.length) ignite(b, near[b.rng.int(0, near.length - 1)]);
    }
  }
}
