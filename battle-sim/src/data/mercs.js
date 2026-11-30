// Neutrals: mercenary camps and beast lairs (the engine side is src/engine/neutrals.js).
//
// A mercenary camp hoards the Supply it is paid and never spends it. Scouts bring tribute to its
// tribute spot; the camp's companies fight for whichever side has paid more in all, and change sides
// only when the other side has paid more. A side that raids the hoard makes the camp its enemy for
// good. Its guards stay home round the hoard and come back over time.
//
// The Morbus carnival is the flagship camp: a travelling plague-fair of tents, sideshow booths, a
// wheel, a strength-test bell, a balloon, a jester cannon and caged wagons drawn up round its strongbox.
// Its people are new units below (merc_*). Their models name bodies of their own for wave 2 to sculpt;
// until then `alt` is a body that renders today (the Morbus sculpts in src/render/bodies/plague*.js,
// or a plain humanoid).
//
// Beast lairs hold monsters native to the map's biome, drawn from the existing beast units. They roam
// out to carry off big unguarded Supply and hoard it at home, where hunters come to take it back.

// ---------- the carnival's people ----------
// [id, name, base unit, model, mods]. mods: k scales hp (and the stats by its square root, as realms.js
// does), anything else overrides the base unit's fields.
const BODY = (base, look = {}) => ({ ...base, ...look }); // a stand-in body: an existing sculpt in new colours
const MORBUS_SKIN = 0x8a9a5a;
const CARNIVAL_UNITS = [
  ['merc_plagueJester', 'Plague Jester', 'morbus_piper',
    { body: 'plagueJester', cloth: 0xc8a032, cloth2: 0x5e7a36, cloth3: 0x5e2864, skin: 0xd2c4ae, bells: true,
      alt: BODY({ body: 'gutPiper', skin: 0x9aa86a, cloth: 0xc8402a, cloth2: 0x3a6a8a, cloth3: 0xd8b84a, scale: 1 }) },
    { k: 1.3, abilities: [{ type: 'aura', effect: 'frenzy', radius: 4, every: 4 }, { type: 'poison', damage: 3, chance: 0.45 }] }],
  ['merc_carnivalImp', 'Carnival Imp', 'morbus_mites',
    { body: 'carnivalImp', skin: 0xc8a4ac, hat: 0x5e2864, scale: 0.9,
      alt: BODY({ body: 'miteSwarm', skin: 0x8aa04a, scale: 0.8 }) },
    { k: 1.0 }],
  ['merc_ringmaster', 'Ringmaster of Rot', 'morbus_tallier',
    { body: 'ringmaster', skin: 0xa8848e, coat: 0x8a8436, hat: 0x5a2a6e, beard: 0xc8a0a0, cloth: 0x3a2030, cloth2: 0x8a5a6a, whip: true, scale: 1.1,
      alt: BODY({ body: 'humanoid', species: 'human', skin: MORBUS_SKIN, cloth: 0x7a1a24, cloth2: 0x1a1a1a, armor: 0x6a5a3a, trim: 0xd8b84a, outfit: 'gothicHabit', weapon: 'staff', helm: true, scale: 1.15 }) },
    { k: 3.2, abilities: [{ type: 'aura', effect: 'inspire', radius: 5, every: 4 }, { type: 'cleave', radius: 1, mult: 0.5 }, { type: 'regen', amount: 3, every: 5 }] }],
  ['merc_sideshowBrute', 'Sideshow Brute', 'ogre',
    { body: 'sideshowBrute', skin: 0xc8b468, cloth: 0x5e2864, cloth2: 0xc8a032, stripe: 0x8e3a26, chain: true, scale: 1.6,
      alt: BODY({ body: 'humanoid', species: 'ogre', skin: 0x9aa66a, cloth: 0x6a2a6a, cloth2: 0xd8b84a, armor: 0x5a4a34, trim: 0xa08a3a, outfit: 'bloat', weapon: 'club', build: 'heavy', scale: 1.7 }) },
    { k: 1.5, abilities: [{ type: 'cleave', radius: 1, mult: 0.5 }, { type: 'siege', mult: 3 }, { type: 'poison', damage: 3, chance: 0.4 }] }],
  ['merc_stiltWalker', 'Stilt-Walker', 'halberdier',
    { body: 'stiltWalker', skin: 0xb08a90, cloth: 0x8e3a26, cloth2: 0xc8a032, stilts: true, scale: 1.05,
      alt: BODY({ body: 'humanoid', species: 'human', skin: MORBUS_SKIN, cloth: 0x3a6a8a, cloth2: 0xd8b84a, armor: 0x6a5a3a, trim: 0xa08a3a, outfit: 'rags', weapon: 'halberd', hood: true, scale: 1.6 }) },
    { k: 1.4, move: 2, abilities: [{ type: 'cleave', radius: 1, mult: 0.45 }, { type: 'charge', mult: 1.4 }] }],
  ['merc_cannonAct', 'Jester Cannon Act', 'morbus_bileThrower',
    { body: 'jesterCannon', wood: 0x4e2a4a, barrel: 0x7a3a22, skin: 0x7a9a3a, scale: 1,
      alt: BODY({ body: 'bileThrower', wood: 0x6a2a6a, scale: 1 }) },
    { k: 1.2, projectile: 'cannon' }],
];

/** the merc units, built from the roster (realms included): { id: def } */
export function mercUnits(BASE) {
  const out = {};
  for (const [id, name, baseId, model, mods = {}] of CARNIVAL_UNITS) {
    const b = BASE[baseId];
    if (!b) throw new Error(`mercs: ${id} is based on an unknown unit "${baseId}"`);
    const { k = 1, ...over } = mods, r = Math.sqrt(k);
    const u = { ...b, name, category: 'Mercenaries', model, merc: true };
    delete u.id; delete u.trades; delete u.realm;
    u.hp = Math.max(1, Math.round(b.hp * k));
    for (const s of ['att', 'str', 'def', 'rng', 'mag']) if (b[s] > 1) u[s] = Math.max(1, Math.round(b[s] * r));
    u.bonus = Object.fromEntries(Object.entries(b.bonus || {}).map(([key, v]) => [key, Math.round(v * (v > 0 ? r : 1))]));
    u.abilities = (b.abilities || []).map((a) => ({ ...a }));
    Object.assign(u, over);
    out[id] = u;
  }
  return out;
}

// ---------- camp types ----------
// guards: who stands round the hoard (they come back over time, up to these numbers).
// company: who marches out for the side that has paid most (one lot on hiring, then one unit at a
// time up to `cap`). hire: the Supply a side must have paid in all before the camp works for it.
// hoard: what the camp starts with. BALANCE: hire raised from 3-4 to 5-6, cap cut from 6-8 to 4-5 and the
// first company cut by a third, so a hired camp helps without deciding the battle (wages: neutrals.js WAGE).
// pieces: which structure plays each part of the camp's layout.
export const CAMP_TYPES = {
  carnival: {
    name: 'The Festering Carnival', realm: 'morbus', hire: 5, hoard: 6, cap: 5,
    // TROUPE: two of the imps are now troupe acts (src/data/carnivalTroupe.js), one-for-one, so the camp is no stronger
    guards: [['merc_ringmaster', 1], ['merc_sideshowBrute', 2], ['merc_plagueJester', 2], ['merc_stiltWalker', 2], ['merc_carnivalImp', 2], ['troupe_knifeThrower', 1], ['troupe_fireEater', 1], ['merc_cannonAct', 1]],
    company: [['merc_sideshowBrute', 1], ['merc_plagueJester', 1], ['merc_carnivalImp', 1], ['troupe_fireEater', 1]],
    reinforce: ['merc_carnivalImp', 'troupe_fireEater', 'merc_plagueJester', 'troupe_knifeThrower', 'merc_stiltWalker', 'troupe_swordSwallower', 'merc_sideshowBrute', 'troupe_ironLifter', 'merc_cannonAct'],
    pieces: { hoard: 'carnivalHoard', ring: 'cageWagon', bigTop: 'carnivalBigTop', tent: 'carnivalTent', booth: 'sideshowBooth', tribute: 'ticketBooth',
      tall: 'ferrisWheel', mast: 'carnivalBalloon', bell: 'strengthBell', gun: 'jesterCannon' },
  },
  freeCompany: {
    name: 'Free Company of the Marches', realm: 'westmark', hire: 5, hoard: 5, cap: 5,
    guards: [['principalities_legion', 3], ['westmark_pikeW', 3], ['westmark_shotW', 3], ['principalities_xbowT', 2]],
    company: [['westmark_pikeW', 2], ['westmark_shotW', 1], ['principalities_duellist', 1]],
    reinforce: ['westmark_pikeW', 'westmark_shotW', 'principalities_duellist', 'principalities_legion'],
    pieces: { hoard: 'mercHoard', ring: 'mercStockade', bigTop: 'mercPavilion', tent: 'tent', booth: 'crates', tribute: 'tributeTable', tall: 'tower', mast: 'mercBanner', bell: 'mercBanner', gun: 'ballistaProp' },
  },
  ogreBand: {
    name: 'Gut-Hire Ogre Band', realm: 'gorge', hire: 6, hoard: 6, cap: 4,
    guards: [['gorge_ironGut', 2], ['gorge_bull', 3], ['gorge_leadBelcher', 2], ['gorge_scrapling', 3]],
    company: [['gorge_bull', 1], ['gorge_leadBelcher', 1], ['gorge_scrapling', 1]],
    reinforce: ['gorge_bull', 'gorge_scrapling', 'gorge_leadBelcher', 'gorge_ironGut'],
    pieces: { hoard: 'mercHoard', ring: 'mercStockade', bigTop: 'mercPavilion', tent: 'mercYurt', booth: 'crates', tribute: 'tributeTable', tall: 'mercTotem', mast: 'mercBanner', bell: 'mercTotem', gun: 'ballistaProp' },
  },
  herdstone: {
    name: 'Herdstone Warband', realm: 'cloven', hire: 5, hoard: 5, cap: 5,
    guards: [['cloven_bestigor', 3], ['cloven_gor', 4], ['cloven_minotaurC', 1], ['cloven_shamanC', 2]],
    company: [['cloven_gor', 2], ['cloven_bestigor', 2]],
    reinforce: ['cloven_gor', 'cloven_bestigor', 'cloven_ungor', 'cloven_minotaurC'],
    pieces: { hoard: 'mercHoard', ring: 'mercStockade', bigTop: 'mercPavilion', tent: 'tent', booth: 'rock', tribute: 'tributeTable', tall: 'mercTotem', mast: 'mercBanner', bell: 'mercTotem', gun: 'ballistaProp' },
  },
};
export const OTHER_CAMPS = ['freeCompany', 'ogreBand', 'herdstone'];

// ---------- beast lairs ----------
// per biome: the beasts that live there (they come back to the lair over time, up to these numbers)
export const LAIR_BEASTS = {
  temperate: [[['alphaWolf', 1], ['wolf', 3]], [['troll', 1], ['wolf', 2]], [['cyclops', 1], ['alphaWolf', 1]]],
  swamp: [[['broodmother', 1], ['spider', 2]], [['balor_fenBeast', 1], ['spider', 2]], [['troll', 2]]],
  jungle: [[['greenhide_greatSpider', 1], ['spider', 1]], [['cloven_boar', 3]], [['minotaur', 1], ['cloven_boar', 1]]],
  desert: [[['cyclops', 1], ['westmark_menagerieLion', 2]], [['minotaur', 1], ['westmark_menagerieLion', 1]]],
  snow: [[['gorge_frostTusker', 1]], [['gorge_yeti', 2], ['wolf', 2]], [['frostGolem', 1], ['wolf', 2]]],
  volcanic: [[['hellhound', 3], ['fireElemental', 1]], [['pitFiend', 1], ['hellhound', 2]]],
};
export const LAIR_HOARD = 3; // what a lair holds when the battle starts

// ---------- layouts ----------
// Offsets inside the camp's box (CAMP_W x CAMP_H tiles). The hoard sits in the middle inside a ring
// of `ring` pieces with a gap on every face; the tribute spot is outside the ring on the south side.
export const CAMP_W = 17, CAMP_H = 15;
const CAMP_LAYOUT = [
  ['hoard', 8, 6],
  // the ring: north and south faces (rot 0) and the west and east faces (rot 1), a three-tile gap in each
  ['ring', 5, 3, 0], ['ring', 11, 3, 0], ['ring', 5, 11, 0], ['ring', 11, 11, 0],
  ['ring', 5, 4, 1], ['ring', 5, 8, 1], ['ring', 13, 4, 1], ['ring', 13, 8, 1],
  ['bigTop', 0, 0], ['tent', 14, 0], ['tent', 0, 12], ['tent', 15, 12],
  ['booth', 4, 0], ['booth', 10, 0], ['booth', 3, 14], ['booth', 12, 14],
  ['tribute', 8, 14],
  ['tall', 15, 5], ['mast', 1, 5], ['bell', 15, 9], ['gun', 2, 9],
];
export const LAIR_W = 9, LAIR_H = 9;
const LAIR_LAYOUT = [['beastLair', 3, 3], ['rock', 0, 1], ['rock', 7, 0], ['rock', 0, 6], ['lairBones', 6, 6]];

const SCENERY = new Set(['tree', 'pine', 'rock']);

function rng(seed) {
  let a = (seed >>> 0) || 1;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

/**
 * Lay out the map's mercenary camps and beast lairs once everything else is planned. `p` is worldgen's
 * plan; `fp(type, rot)` gives a structure's footprint. Camps go out on the flanks between the armies, lairs
 * toward the map's edges, all clear of the rally points. Trees and boulders where they stand are cleared.
 * Returns scn.neutrals: { camps: [{ type, x, y, w, h }], lairs: [{ biome, x, y, w, h, beasts }] }.
 */
export function placeNeutrals(p, { S, biome, seed, points = [], fp, units = null }) {
  const r = rng((seed >>> 0) * 2246822519 + 977);
  const out = { camps: [], lairs: [] };
  const built = new Uint8Array(S * S); // what stands and must not be built over (scenery may be cleared)
  for (const st of p.out) {
    if (SCENERY.has(st.type)) continue;
    const [w, h] = fp(st.type, st.rot || 0, st.len, st.wid);
    for (let y = st.y; y < st.y + h; y++) for (let x = st.x; x < st.x + w; x++) if (x >= 0 && y >= 0 && x < S && y < S) built[y * S + x] = 1;
  }
  const taken = [];
  const fits = (x0, y0, w, h, gap) => {
    if (x0 < 3 || y0 < 3 || x0 + w > S - 3 || y0 + h > S - 3) return false;
    for (let y = y0 - gap; y < y0 + h + gap; y++) for (let x = x0 - gap; x < x0 + w + gap; x++) {
      if (x < 0 || y < 0 || x >= S || y >= S) return false;
      if (built[y * S + x] || p.paths[y * S + x]) return false;
      if (!p.land(x, y)) return false;
    }
    for (const q of points) if (Math.hypot(q.x - (x0 + w / 2), q.y - (y0 + h / 2)) < Math.max(w, h) / 2 + 9) return false;
    for (const t of taken) if (Math.abs(t.x + t.w / 2 - (x0 + w / 2)) < (t.w + w) / 2 + 6 && Math.abs(t.y + t.h / 2 - (y0 + h / 2)) < (t.h + h) / 2 + 6) return false;
    return true;
  };
  // the best free box in a band of the map, searched from a random start
  const find = (w, h, bands) => {
    for (const [fx0, fx1, fy0, fy1] of bands) {
      const xs = [], ys = [];
      for (let x = Math.round(S * fx0); x <= Math.round(S * fx1) - w; x += 2) xs.push(x);
      for (let y = Math.round(S * fy0); y <= Math.round(S * fy1) - h; y += 2) ys.push(y);
      const cand = [];
      for (const x of xs) for (const y of ys) cand.push([x, y]);
      for (let i = cand.length - 1; i > 0; i--) { const j = r.int(0, i); [cand[i], cand[j]] = [cand[j], cand[i]]; }
      for (const [x, y] of cand) if (fits(x, y, w, h, 1)) return [x, y];
    }
    return null;
  };
  const clear = (x0, y0, w, h) => {
    p.out = p.out.filter((st) => {
      if (!SCENERY.has(st.type)) return true;
      const [sw, sh] = fp(st.type, st.rot || 0);
      return st.x + sw <= x0 - 1 || st.y + sh <= y0 - 1 || st.x >= x0 + w + 1 || st.y >= y0 + h + 1;
    });
    p.mark(x0, y0, w, h, 1);
  };
  const exists = (id) => !units || !!units[id];

  // camps: the carnival first, then others; out on the flanks between the two armies
  const nCamps = S >= 200 ? 3 : S >= 128 ? 2 : 1;
  const others = OTHER_CAMPS.slice();
  for (let i = others.length - 1; i > 0; i--) { const j = r.int(0, i); [others[i], others[j]] = [others[j], others[i]]; }
  const campBands = [[0.3, 0.7, 0.03, 0.24], [0.3, 0.7, 0.76, 0.97], [0.3, 0.7, 0.03, 0.97]];
  for (let k = 0; k < nCamps; k++) {
    const type = k === 0 ? 'carnival' : others[(k - 1) % others.length];
    const T = CAMP_TYPES[type];
    if (!T.guards.every(([id]) => exists(id))) continue;
    const bands = k % 2 ? [campBands[1], campBands[0], campBands[2]] : [campBands[0], campBands[1], campBands[2]];
    const at = find(CAMP_W, CAMP_H, bands);
    if (!at) continue;
    const [X, Y] = at, ci = out.camps.length;
    clear(X, Y, CAMP_W, CAMP_H);
    taken.push({ x: X, y: Y, w: CAMP_W, h: CAMP_H });
    for (const [part, dx, dy, rot = 0] of CAMP_LAYOUT) {
      const type2 = T.pieces[part];
      if (!type2) continue;
      p.out.push({ type: type2, x: X + dx, y: Y + dy, rot, camp: ci, part });
    }
    out.camps.push({ type, x: X, y: Y, w: CAMP_W, h: CAMP_H });
  }

  // lairs: toward the map's edges, in the beasts' own country
  const kinds = LAIR_BEASTS[biome] || LAIR_BEASTS.temperate;
  const nLairs = S >= 200 ? 4 : S >= 128 ? 2 : S >= 96 ? 2 : 1;
  const lairBands = [[0.3, 0.7, 0.02, 0.2], [0.3, 0.7, 0.8, 0.98], [0.3, 0.7, 0.02, 0.98]];
  for (let k = 0; k < nLairs; k++) {
    const beasts = kinds[k % kinds.length].filter(([id]) => exists(id));
    if (!beasts.length) continue;
    const bands = k % 2 ? [lairBands[0], lairBands[1], lairBands[2]] : [lairBands[1], lairBands[0], lairBands[2]];
    const at = find(LAIR_W, LAIR_H, bands);
    if (!at) continue;
    const [X, Y] = at, li = out.lairs.length;
    clear(X, Y, LAIR_W, LAIR_H);
    taken.push({ x: X, y: Y, w: LAIR_W, h: LAIR_H });
    for (const [type, dx, dy] of LAIR_LAYOUT) p.out.push({ type, x: X + dx, y: Y + dy, rot: 0, lair: li, ...(type === 'beastLair' ? { biome } : {}) });
    out.lairs.push({ biome, x: X, y: Y, w: LAIR_W, h: LAIR_H, beasts });
  }
  return out;
}
