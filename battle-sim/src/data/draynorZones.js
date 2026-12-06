// The parts of the Draynor estate that are maps of their own, each smaller and closer-drawn than the old estate
// they were cut from, all in the house's dark gothic Victorian manner (gas lamps, iron, honey stone, weeping
// statuary, dead trees):
//
//   zoo      the Zoological Gardens and the Abyssal Aquarium: eight paddocks round the Menagerie conservatory, and
//            the aquarium's tanks under glass, open by a sluice to the tidal lagoon
//   harbour  the Yacht Harbour: the black lake, the boathouse and its pier, the yachts at their moorings, the
//            promenade and its pavilions, the submarine pen, the isle of the shrine and the thing in the lake
//   opera    the Grand Opera and Theatre: foyer, auditorium, two tiers of boxes, the stage and its fly galleries,
//            the dressing rooms, the forecourt and its fountains
//   plot     Morgan's Plot: the cemetery and its crypts, the livery stables, the hounds' kennels, the Observatory
//            with the Gamesman's chessboard, and the ruined chapel
//
// Built with the estate's kit (manorKit in data/manor.js) and run by the same engine (engine/manor.js).
import { manorKit } from './manor.js';

const GRASS = 0, SAND = 1, SHALLOW = 2, DEEP = 3, FORD = 4; // as in terrain.js
export const ZONE_SIZE = { zoo: 168, harbour: 144, opera: 128, plot: 144 };
const SK = (o) => ({ style: 'kingdom', look: 'kingdom', ...o });

function ground(S) { return new Uint8Array(S * S).fill(GRASS); }
const disc = (t, S, cx, cy, r, v) => { for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) if (x >= 0 && y >= 0 && x < S && y < S && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) t[y * S + x] = v; };
const box = (t, S, x0, y0, w, h, v) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < S && y < S) t[y * S + x] = v; };

// ---------- the zoo and the aquarium ----------
const ZOO = { cx: 52, cy: 66, rx: 33, ry: 42 };
const AQ = { x: 106, y: 40, w: 54, h: 56 };       // the aquarium hall
const LAGOON = { cx: 134, cy: 124, rx: 26, ry: 18 };
function zooTerrain(S) {
  const t = ground(S);
  // the paddocks: the desert's sand, the rainforest's stream, the reptile house's wallow; the menagerie's pond
  box(t, S, 66, 89, 18, 16, SAND);
  for (let x = 77; x < 94; x++) { const y = 66 + Math.round(3 * Math.sin(x * 0.55)); box(t, S, x, y, 1, 2, FORD); }
  disc(t, S, 15, 62, 3, FORD); disc(t, S, 52.5, 70, 2.5, SHALLOW);
  // the aquarium's tanks: the Abyssal Trench, the kelp and polar rounds, the jellyfish rotunda, the sluice to the lagoon
  box(t, S, AQ.x + 6, AQ.y + 24, 33, 14, DEEP);
  disc(t, S, AQ.x + 10, AQ.y + 12, 7, DEEP); box(t, S, AQ.x + 9, AQ.y + 18, 3, 7, DEEP);
  disc(t, S, AQ.x + 44, AQ.y + 12, 7, DEEP); box(t, S, AQ.x + 38, AQ.y + 18, 3, 7, DEEP);
  disc(t, S, AQ.x + 27, AQ.y + 10, 5, DEEP); box(t, S, AQ.x + 26, AQ.y + 14, 3, 11, DEEP);
  box(t, S, AQ.x + 24, AQ.y + 37, 6, 30, DEEP);
  for (let y = LAGOON.cy - LAGOON.ry - 3; y <= LAGOON.cy + LAGOON.ry + 3; y++) for (let x = LAGOON.cx - LAGOON.rx - 3; x <= LAGOON.cx + LAGOON.rx + 3; x++) {
    if (x < 0 || y < 0 || x >= S || y >= S) continue;
    const a = Math.atan2(y - LAGOON.cy, x - LAGOON.cx), wob = 1 + 0.06 * Math.sin(a * 5), d = Math.hypot((x + 0.5 - LAGOON.cx) / (LAGOON.rx * wob), (y + 0.5 - LAGOON.cy) / (LAGOON.ry * wob));
    if (d < 0.85) t[y * S + x] = DEEP; else if (d < 1) t[y * S + x] = SHALLOW; else if (d < 1.08 && t[y * S + x] === GRASS) t[y * S + x] = SAND;
  }
  return t;
}

// ---------- the harbour ----------
const LAKE = { cx: 76, cy: 62, rx: 52, ry: 40 };
const ISLE = { x: 104, y: 52, r: 7 };
function harbourTerrain(S) {
  const t = ground(S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = Math.atan2(y - LAKE.cy, x - LAKE.cx), wob = 1 + 0.05 * Math.sin(a * 5) + 0.04 * Math.sin(a * 9 + 1);
    const d = Math.hypot((x + 0.5 - LAKE.cx) / (LAKE.rx * wob), (y + 0.5 - LAKE.cy) / (LAKE.ry * wob));
    if (d < 0.88) t[y * S + x] = DEEP; else if (d < 1) t[y * S + x] = SHALLOW; else if (d < 1.05) t[y * S + x] = SAND;
  }
  disc(t, S, ISLE.x + 0.5, ISLE.y + 0.5, ISLE.r + 2, SHALLOW); disc(t, S, ISLE.x + 0.5, ISLE.y + 0.5, ISLE.r + 1, SAND); disc(t, S, ISLE.x + 0.5, ISLE.y + 0.5, ISLE.r, GRASS);
  for (let x = ISLE.x + ISLE.r; x < LAKE.cx + LAKE.rx + 3; x++) for (let y = ISLE.y - 1; y <= ISLE.y + 1; y++) if (t[y * S + x] === DEEP || t[y * S + x] === SHALLOW) t[y * S + x] = FORD;
  disc(t, S, 22.5, 58.5, 11, SAND); disc(t, S, 22.5, 58.5, 10, GRASS); // the round quay the rotunda stands on
  box(t, S, 30, 96, 10, 14, DEEP); // the submarine pen's slip, cut into the south shore
  return t;
}

// ---------- the opera ----------
function operaTerrain(S) { const t = ground(S); box(t, S, 52, 104, 24, 5, SHALLOW); return t; }

// ---------- Morgan's Plot ----------
function plotTerrain(S) { const t = ground(S); disc(t, S, 118, 30, 6, DEEP); disc(t, S, 118, 30, 8, SHALLOW); disc(t, S, 118, 30, 6, DEEP); return t; }

export function zoneTerrain(kind, S) {
  if (S !== ZONE_SIZE[kind]) return ground(S);
  return { zoo: zooTerrain, harbour: harbourTerrain, opera: operaTerrain, plot: plotTerrain }[kind](S);
}

/** what every zone shares: the woods, the host's ground, the armies, the scenario */
function finish(ctx, kind, S, kit, o) {
  const { r, seed, defId, attId, D, A, site, muster, leaderOf, encodeMask } = ctx;
  const { occ, paths, out, points, perks, residents, place, floor, P } = kit;
  const dep = o.deploy;
  floor(dep.x, dep.y, dep.w, dep.h);
  P(dep.x + (dep.w >> 1), dep.y + dep.h - 3, 0, 'hq', o.hq || 'The approach');
  P(dep.x + 6, dep.y + 4, 0, 'camp', 'West camp'); P(dep.x + dep.w - 6, dep.y + 4, 0, 'camp', 'East camp');
  // the dead wood: everywhere that is not a place, a path or the host's ground
  const KEEP = [...o.keep, [dep.x - 6, dep.y - 6, dep.w + 12, dep.h + 10]];
  const clear = (x, y) => KEEP.some(([kx, ky, kw, kh]) => x >= kx && y >= ky && x < kx + kw && y < ky + kh);
  const pathNear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (paths[(y + j) * S + x + i]) return true; return false; };
  for (let k = 0, n = 0; k < 6000 && n < (o.trees ?? 420); k++) {
    const x = r.int(2, S - 3), y = r.int(2, S - 3);
    if (clear(x, y) || pathNear(x, y) || occ[y * S + x]) continue;
    if (place(r.chance(0.3) ? 'pine' : 'tree', x, y)) n++;
  }
  const pts = site.points;
  const garrison = muster(D.army, (pts * (o.hold ?? 0.85)) / (D.cost || 1), r);
  const host = muster({ ...A.army, ...A.assault }, (pts * site.edge) / (A.cost || 1), r);
  const sides = [
    { name: `${A.adj} host`, posture: 'attack', groups: host, placed: [], leader: leaderOf(attId), faction: attId, ships: o.fleets ? o.fleets[0] : [] },
    { name: o.defName || 'Draynor household', posture: 'defend', groups: garrison, placed: [], leader: leaderOf(defId), faction: defId, ships: o.fleets ? o.fleets[1] : [] },
  ];
  return {
    name: `${o.title}: ${A.adj} assault on the ${D.adj.toLowerCase()} household`,
    mode: 'field', seed, site: kind, defender: defId, attacker: attId,
    scn: {
      size: S, shape: `draynor:${kind}`, biome: 'gothic', terrainSeed: 1 + r.int(0, 9998),
      roads: encodeMask(paths), relief: { hills: 0, cliffs: 0 },
      structures: out.map((st) => {
        let type = st.type;
        if (type === 'tree' || type === 'pine') { const h = ((st.x * 73856093) ^ (st.y * 19349663)) >>> 0; type = h % 5 === 0 ? 'hauntedTree' : h % 5 === 4 ? 'graveThorn' : 'deadTree'; }
        return { style: 'kingdom', look: 'kingdom', ...st, type };
      }),
      sides, points, neutrals: { camps: [], lairs: o.lairs || [] },
      manor: { deploy: dep, perks, residents, pets: o.pets || [], map: kind, rooms: o.rooms, muster: o.muster },
      berths: o.berths || [[], []], moored: o.moored || [], deep: { ents: o.deep || [] }, clearWater: true, gothic: true,
      style: defId, look: D.look || defId, maxTicks: site.maxTicks || 7000, transit: false,
    },
  };
}
/** the Victorian dressing of a path: gas lamps every so often along it */
const lamps = (place, pts) => { for (const [x, y] of pts) place('drLamppost', x, y, SK({})); };

// =====================================================================================================
// THE ZOOLOGICAL GARDENS AND THE ABYSSAL AQUARIUM
// =====================================================================================================
export function generateZoo(ctx) {
  const S = ZONE_SIZE.zoo, T = zooTerrain(S), kit = manorKit(ctx, S, T);
  const { place, floor, road, run, wall, ring, nearAngle, P, perk, folk, scatter } = kit;
  const lairs = [], pets = [], deep = [];
  const pet = (unit, spots, rad = 7) => { for (const [x, y] of spots) pets.push({ unit, x, y, r: rad }); };
  // ---- the Menagerie: a walled conservatory under a glass atrium, a catwalk round two sides ----
  {
    const m = { x: 38, y: 54, w: 29, h: 25 };
    wall(true, m.y, m.x, m.x + m.w, [[50, 55]]); wall(true, m.y + m.h - 1, m.x, m.x + m.w, [[50, 55]]);
    wall(false, m.x, m.y + 1, m.y + m.h - 1, [[64, 68]]); wall(false, m.x + m.w - 1, m.y + 1, m.y + m.h - 1, [[64, 68]]);
    place('drFloor', m.x + 1, m.y + 1, SK({ len: m.w - 2, wid: m.h - 2, skin: 'tiles' }), true); floor(m.x, m.y, m.w, m.h);
    place('tower', 63, 74);
    run('manorGallery', true, 76, 40, 63); run('manorGallery', false, 64, 56, 74); run('manorGallery', false, 40, 56, 76);
    place('glassHouse', 45, 55, { len: 15, wid: 10 }, true);
    for (const [px, py] of [[42, 57], [48, 58], [57, 58], [62, 57], [42, 72], [46, 64], [59, 64]]) place('pillar', px, py);
    place('cageWagon', 43, 60); place('cageWagon', 59, 60); place('drStatue', 52, 64, SK({}));
    for (const [cx, cy] of [[41, 66], [62, 68]]) place('drCage', cx, cy, SK({}), true);
    for (const [px, py] of [[44, 74], [60, 74]]) place('drPlant', px, py, SK({}), true);
    P(52, 74, 1, 'hq', 'The Menagerie');
    perk('The Menagerie', { units: [['manor_handler', 2], ['manor_mastiff', 3]], text: 'The menagerie: the shadow-hound handlers and their mastiffs' });
    for (let k = 0; k < 720; k++) { const a = (k / 720) * Math.PI * 2; floor(Math.round(ZOO.cx + Math.cos(a) * 20) - 1, Math.round(ZOO.cy + Math.sin(a) * 26) - 1, 3, 3); } // the ring walk
    lamps(place, Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2 + 0.13; return [Math.round(ZOO.cx + Math.cos(a) * 23), Math.round(ZOO.cy + Math.sin(a) * 29)]; }));
  }
  // ---- the eight paddocks, each a beast lair: the animals are loose and hostile to both armies ----
  const have = (list) => list.filter(([id]) => !ctx.units || ctx.units[id]);
  const PADDOCKS = [
    ['Twilight Nocturnal Cavern', 0, -1, [['bat', 3], ['spider', 2]], 'cavern'],
    ['Boreal Taiga and Predator Ravine', 0.7, -0.7, [['alphaWolf', 1], ['wolf', 3], ['kurgan_caveBear', 1]], 'taiga'],
    ['Equatorial Rainforest and Primate Canopy', 1, 0, [['silverthrone_stakeApe', 3], ['emerald_jaguar', 2]], 'rainforest'],
    ['Arid Desert and Canyon Badlands', 0.7, 0.7, [['westmark_menagerieLion', 2], ['khemet_scorpion', 1]], 'desert'],
    ['Great Beasts Paddock', 0, 1, [['goldsands_elephant', 1], ['verdant_stag', 2]], 'plain'],
    ['Alpine Cliff Sanctuary', -0.7, 0.7, [['gorge_yeti', 1], ['velikaya_snowLeopard', 2]], 'alpine'],
    ['Reptile House', -1, 0, [['nagavar_basilisk', 1], ['deeproot_frog', 3]], 'reptile'],
    ['Cloud-Forest Aviary Dome', -0.7, -0.7, [['aethel_eagle', 2], ['glimmer_owl', 2]], 'aviary'],
  ];
  for (const [name, ux, uy, kinds, theme] of PADDOCKS) {
    const cx = Math.round(ZOO.cx + ux * ZOO.rx), cy = Math.round(ZOO.cy + uy * ZOO.ry), bx = cx - 10, by = cy - 9, w = 20, h = 18;
    const gx = [cx - 2, cx + 2], gy = [cy - 2, cy + 2];
    run('ironFence', true, by, bx, bx + w, Math.abs(uy) > 0.5 ? [gx] : []);
    run('ironFence', true, by + h - 1, bx, bx + w, Math.abs(uy) > 0.5 ? [gx] : []);
    run('ironFence', false, bx, by + 1, by + h - 1, Math.abs(ux) > 0.5 ? [gy] : []);
    run('ironFence', false, bx + w - 1, by + 1, by + h - 1, Math.abs(ux) > 0.5 ? [gy] : []);
    const beasts = have(kinds);
    if (beasts.length && place('beastLair', cx - 1, cy - 1, { lair: lairs.length, biome: 'temperate' })) { lairs.push({ biome: 'temperate', name, x: bx, y: by, w, h, beasts }); place('lairBones', cx + 3, cy + 2); }
    const ix = bx + 1, iy = by + 1, iw = w - 2, ih = h - 2;
    if (theme === 'cavern') { scatter('rock', ix, iy, iw, ih, 9); place('drWeb', bx + 2, by + 2, SK({}), true); }
    if (theme === 'taiga') scatter('pine', ix, iy, iw, ih, 30);
    if (theme === 'rainforest') { place('tower', bx + 2, cy + 4); run('manorGallery', true, cy + 4, bx + 4, bx + w - 2); scatter('tree', ix, iy, iw, ih, 30); }
    if (theme === 'desert') { place('tierRock1', bx + 2, by + 2, { len: 7, wid: 5 }); place('tierRock2', bx + 3, by + 3, { len: 4, wid: 3 }, true); place('tierRock1', bx + 12, by + 11, { len: 6, wid: 5 }); scatter('rock', ix, iy, iw, ih, 4); }
    if (theme === 'plain') { place('feedTrough', cx - 6, cy + 5); scatter('rock', ix, iy, iw, ih, 2); scatter('tree', ix, iy, iw, ih, 3); }
    if (theme === 'alpine') { place('tierRock1', bx + 2, by + 1, { len: 16, wid: 6 }); place('tierRock2', bx + 5, by + 2, { len: 10, wid: 4 }, true); place('tierRock3', bx + 8, by + 3, { len: 4, wid: 2 }, true); scatter('pine', ix, iy, iw, ih, 5); }
    if (theme === 'reptile') { scatter('rock', ix, iy, iw, ih, 5); scatter('tree', ix, iy, iw, ih, 6); }
    if (theme === 'aviary') { place('glassDome', bx, by, { len: w, wid: h }, true); scatter('tree', ix, iy, iw, ih, 10); }
    road(cx - Math.round(ux * 9), cy - Math.round(uy * 9), ZOO.cx + Math.round(ux * 21), ZOO.cy + Math.round(uy * 27), 3);
    place('drStatue', cx + Math.round(ux * 11) - (ux > 0 ? 1 : 0), cy + Math.round(uy * 10), SK({}));
  }
  P(ZOO.cx, ZOO.cy - 30, 2, 'post', 'North Paddocks'); P(ZOO.cx, ZOO.cy + 32, 2, 'post', 'South Paddocks');
  perk('North Paddocks', { supply: 15, text: "The keepers' stores" }); perk('South Paddocks', { supply: 15, text: "The keepers' stores" });
  // ---- the Abyssal Aquarium: a hall over the tanks, piers across the trench a floor up, a gallery two floors up ----
  {
    const { x, y, w, h } = AQ;
    run('gothicWall', true, y, x, x + w, [], 4, SK({})); run('gothicWall', false, x, y + 1, y + h, [[y + 40, y + 44]], 4, SK({})); run('gothicWall', false, x + w - 1, y + 1, y + h, [[y + 40, y + 44]], 4, SK({}));
    run('gothicWall', true, y + h - 1, x, x + w, [[x + 20, x + 34]], 4, SK({}));
    floor(x + 1, y + 1, w - 2, h - 2);
    place('pierWood1', x + 6, y + 30, { len: 33, wid: 2 }, true);
    place('pierWood2', x + 21, y + 22, { len: 3, wid: 8 }, true);
    place('pierWood1', x + 23, y + 50, { len: 8, wid: 2 }, true);
    place('glassDome', x + 2, y + 4, { len: 17, wid: 17 }, true); place('glassDome', x + 36, y + 4, { len: 17, wid: 17 }, true); place('glassDome', x + 21, y + 4, { len: 12, wid: 12 }, true);
    for (let px = x + 4; px <= x + w - 4; px += 4) if (px < x + 22 || px > x + 31) place('drColumn', px, y + 40, SK({}));
    for (const [cx, cy] of [[x + 3, y + 46], [x + w - 5, y + 46], [x + 14, y + 50], [x + 38, y + 50]]) place('drCabinet', cx, cy, SK({}), true);
    for (const [cx, cy] of [[x + 8, y + 44], [x + 44, y + 44], [x + 26, y + 46]]) place('drChandelier', cx, cy, SK({}), true);
    lamps(place, [[x + 18, y + h + 1], [x + 35, y + h + 1]]);
    P(x + 14, y + 46, 2, 'post', 'Abyssal Aquarium');
    perk('Abyssal Aquarium', { assets: 'beasts', units: [['manor_diver', 3]], text: 'The aquarium: the sea beasts of the tanks and the lagoon, and the Abyssal Divers' });
    P(x + 46, y + 22, 2, 'post', 'Polar Ice Grotto');
    perk('Polar Ice Grotto', { mage: 'manor_frostMage', text: 'The polar grotto: the Rime-Seer and his rime elementals' });
    ring('rock', x + 44.5, y + 12.5, 9.5, (a) => nearAngle(a, Math.PI / 2, 0.5) || Math.floor(a * 3) % 2 === 0);
    road(x + 27, y + h, x + 27, y + h + 6, 5); road(ZOO.cx + 33, ZOO.cy, x, y + 42, 3);
    const CR = ctx.creatures || {};
    const exhibit = (unit, ex, ey, rad, name) => { if (CR[unit]) deep.push({ unit, side: 2, x: ex, y: ey, home: { x: ex, y: ey, r: rad }, name, tag: 'beasts' }); };
    exhibit('glassAngler', x + 22, y + 31, 12, 'Abyssal Trench Tank'); exhibit('lagoonSquid', x + 10, y + 12, 6, 'Kelp Forest Dome');
    exhibit('narwhal', x + 44, y + 12, 6, 'Polar Ice Grotto'); exhibit('astralNautilus', x + 27, y + 10, 4, 'Jellyfish Rotunda');
    exhibit('elasmosaurus', LAGOON.cx, LAGOON.cy, 16, 'The tidal lagoon');
  }
  // ---- the lagoon shore: a promenade with lamps and benches ----
  for (let k = 0; k < 360; k += 30) { const a = (k / 180) * Math.PI, px = Math.round(LAGOON.cx + Math.cos(a) * (LAGOON.rx + 3)), py = Math.round(LAGOON.cy + Math.sin(a) * (LAGOON.ry + 3)); if (px < S - 3 && py < S - 3) place(k % 60 ? 'drBench2' : 'drLamppost', px, py, SK({}), false); }
  folk('manor_keeper', 'zoo', [[50, 80], [56, 80]], 'manor_werewolf');
  pet('manor_whitePeacock', [[30, 112], [74, 112]], 8); pet('manor_peacock', [[90, 40], [92, 100]], 8); pet('manor_whiteStag', [[96, 70]], 8);
  const deploy = { x: 14, y: 140, w: 72, h: 20 };
  road(52, 108, 52, 140, 5);
  return finish(ctx, 'zoo', S, kit, {
    title: 'Draynor Zoological Gardens', deploy, lairs, pets, deep, defName: 'Draynor keepers',
    keep: [[ZOO.cx - 46, ZOO.cy - 56, 96, 112], [AQ.x - 4, AQ.y - 4, AQ.w + 8, AQ.h + 12], [LAGOON.cx - LAGOON.rx - 6, LAGOON.cy - LAGOON.ry - 6, LAGOON.rx * 2 + 12, LAGOON.ry * 2 + 12]],
    rooms: [{ x: 39, y: 55, w: 27, h: 23 }, { x: AQ.x + 2, y: AQ.y + 40, w: AQ.w - 4, h: 14 }], muster: { x: 52, y: 66 }, trees: 360,
  });
}

// =====================================================================================================
// THE YACHT HARBOUR
// =====================================================================================================
export function generateHarbour(ctx) {
  const S = ZONE_SIZE.harbour, T = harbourTerrain(S), kit = manorKit(ctx, S, T);
  const { place, floor, road, run, wall, P, perk, folk, scatter } = kit;
  const pets = [];
  // ---- the yacht dock on the west shore: the rotunda on its round quay, colonnades along the bank either side,
  //      and the long pier out to the yachts ----
  {
    const cx = 22, cy = 58;
    for (let y = cy - 9; y <= cy + 9; y++) for (let x = cx - 9; x <= cx + 9; x++) if (Math.hypot(x + 0.5 - cx - 0.5, y + 0.5 - cy - 0.5) < 9.2) floor(x, y, 1, 1);
    place('drFloor', cx - 6, cy - 6, SK({ len: 13, wid: 13, skin: 'flag' }), true);
    place('drRotunda', cx - 7, cy - 7, SK({}), true);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; place('drBlank', Math.round(cx + 1 + Math.cos(a) * 6.5) - 1, Math.round(cy + 1 + Math.sin(a) * 6.5) - 1, SK({}), true); }
    place('pierWood1', cx + 9, cy - 1, { len: 24, wid: 4 }, true); place('pierWood2', cx + 31, cy - 5, { len: 4, wid: 12 }, true);
    for (let px = cx + 10; px < cx + 32; px += 6) place('drTorch', px, cy - 1, SK({}), true);
    for (const [tx, ty] of [[cx + 8, cy - 3], [cx + 8, cy + 4], [cx - 2, cy + 9], [cx + 3, cy - 9]]) place('drTorch', tx, ty, SK({}), true);
    for (const [kx, ky] of [[cx + 5, cy + 5], [cx + 6, cy + 5], [cx + 5, cy + 6]]) place('drCrate', kx, ky, SK({}), true);
    for (const [kx, ky] of [[cx + 5, cy - 5], [cx + 6, cy - 5]]) place('drCasks', kx, ky, SK({}), true);
    run('drColonnade', false, 12, 26, 46, [], 4, SK({})); run('drColonnade', false, 12, 71, 87, [], 4, SK({}));
    for (const by of [23, 46, 68, 87]) place('drColBlock', 11, by, SK({}), true);
    floor(8, 23, 8, 67);
    P(cx + 1, cy + 1, 1, 'hq', 'Yacht Dock');
    perk('Yacht Dock', { assets: 'yacht', units: [['manor_mariner', 4]], text: 'The yacht dock: the Draynor yachts and the Sable Mariners' });
  }
  // ---- the promenade along the south shore: pavilions, lamps, benches, statues ----
  {
    road(10, 108, 134, 108, 4);
    for (let px = 14; px < 132; px += 8) place(px % 16 ? 'drBench2' : 'drLamppost', px, 105, SK({}), false);
    for (let px = 18; px < 132; px += 16) place('drStatue', px, 112, SK({}));
    for (const [gx, gy] of [[60, 112], [96, 112]]) { place('gazebo', gx, gy) || place('pavilion', gx, gy); }
    place('drFountainS', 78, 114, SK({}), true);
    P(80, 110, 2, 'post', 'The Promenade');
    perk('The Promenade', { supply: 15, units: [['manor_muse', 2]], text: 'The promenade: the band-stand muses and the stores of the pavilions' });
  }
  // ---- the submarine pen on the south shore ----
  {
    place('dockhouse', 22, 96); place('pierWood1', 40, 96, { len: 2, wid: 14 }, true); floor(18, 92, 26, 18);
    for (const [cx, cy] of [[20, 104], [21, 104], [42, 92]]) place('drCrate', cx, cy, SK({}), true);
    P(26, 106, 2, 'post', 'Submarine Pen');
    perk('Submarine Pen', { assets: 'subs', text: 'The submarine pen: the diving boats' });
  }
  // ---- the isle of the shrine, and the ford to it from the east shore ----
  {
    place('shrine', ISLE.x - 1, ISLE.y - 2); place('drStatue', ISLE.x + 3, ISLE.y + 2, SK({})); place('drGrave', ISLE.x - 3, ISLE.y + 3, SK({}));
    scatter('tree', ISLE.x - 6, ISLE.y - 6, 13, 13, 6);
    P(ISLE.x, ISLE.y + 3, 2, 'post', 'Isle of the Shrine');
    perk('Isle of the Shrine', { mage: 'manor_waterMage', text: 'The shrine: the Tide-Witch and her water elementals' });
  }
  // ---- the yacht club on the north shore: a two-storey clubhouse with a viewing gallery over the water ----
  {
    const cx = 62, cy = 8, w = 28, h = 12;
    run('gothicWall', true, cy, cx, cx + w, [], 4, SK({})); run('gothicWall', false, cx, cy + 1, cy + h, [], 4, SK({})); run('gothicWall', false, cx + w - 1, cy + 1, cy + h, [], 4, SK({}));
    run('gothicWall', true, cy + h, cx, cx + w, [[cx + 11, cx + 17]], 4, SK({}));
    place('drFloor', cx + 1, cy + 1, SK({ len: w - 2, wid: h - 1, skin: 'parquet' }), true); floor(cx, cy, w, h + 1);
    place('drFloor', cx + 6, cy + 5, SK({ len: 16, wid: 3, skin: 'rug' }), true);
    place('drBanquet', cx + 10, cy + 5, SK({}), true); place('drFireplace', cx + 1, cy + 5, SK({ face: 1, rot: 1 }), true);
    for (const [ax, ay] of [[cx + 3, cy + 2], [cx + 24, cy + 2], [cx + 3, cy + 9], [cx + 24, cy + 9]]) place('drArmchair', ax, ay, SK({}), true);
    place('drChandelier', cx + 13, cy + 5, SK({}), true); place('drPortrait', cx + 12, cy + 1, SK({}), true); place('billiardTable', cx + 19, cy + 6);
    place('pierWood2', cx + 6, cy + h + 1, { len: 16, wid: 4 }, true);
    P(cx + 14, cy + h + 2, 2, 'post', 'Yacht Club');
    perk('Yacht Club', { supply: 25, units: [['manor_courtesan', 2]], text: 'The yacht club: its cellar and its guests' });
  }
  pets.push({ unit: 'manor_whitePeacock', x: 30, y: 116, r: 8 }, { unit: 'manor_silverFox', x: 122, y: 100, r: 6 });
  folk('manor_servant', 'harbour', [[20, 70], [26, 70]]);
  // ---- the water: ships on the surface, submarines and beasts beneath ----
  const SH = ctx.ships || {}, CR = ctx.creatures || {};
  const lightest = (F) => (F.ships || []).filter((id) => SH[id] && !SH[id].beast && SH[id].kind !== 'submersible').sort((a, b) => SH[a].len - SH[b].len)[0] || (SH.sloop ? 'sloop' : null);
  const diver = (id) => { const u = ctx.undersea ? ctx.undersea(id) : null; return u && (SH[u] || CR[u]) ? u : ['aurelia_diver', 'skar_sub'].find((q) => SH[q]) || null; };
  const yacht = SH.velvet_yacht ? 'velvet_yacht' : lightest(ctx.D);
  const fleets = [[], []], berths = [[], []];
  const aBoat = lightest(ctx.A), dBoat = lightest(ctx.D);
  if (aBoat) { fleets[0].push({ unit: aBoat, count: 2 }); berths[0].push({ x: 70, y: 92, heading: -Math.PI / 2 }, { x: 90, y: 92, heading: -Math.PI / 2 }); }
  if (dBoat) { fleets[1].push({ unit: dBoat, count: 1 }); berths[1].push({ x: 80, y: 30, heading: Math.PI / 2 }); }
  const moored = yacht ? [{ unit: yacht, x: 58, y: 54, heading: 0, tag: 'yacht' }, { unit: yacht, x: 58, y: 66, heading: 0, tag: 'yacht' }, { unit: yacht, x: 44, y: 40, heading: 0.4, tag: 'yacht' }] : [];
  const deep = [];
  const aSub = diver(ctx.attId), dSub = diver(ctx.defId);
  for (const [u, x] of [[aSub, 32], [dSub || aSub, 36]]) if (u) deep.push({ unit: u, side: 2, x, y: 102, tag: 'subs', dormant: true });
  if (CR.elasmosaurus) deep.push({ unit: 'elasmosaurus', side: 2, x: 80, y: 62, home: { x: 80, y: 62, r: 30 }, name: 'The Draynor lake monster', tag: 'beasts' });
  P(84, 104, 2, 'post', 'The Black Lake');
  perk('The Black Lake', { assets: 'beasts', text: 'The lake: the thing that lives in it follows whoever holds the water' });
  const deploy = { x: 36, y: 122, w: 72, h: 18 };
  road(72, 112, 72, 122, 5);
  return finish(ctx, 'harbour', S, kit, {
    title: 'Draynor Yacht Harbour', deploy, pets, deep, fleets, berths, moored, defName: 'Draynor boatmen',
    keep: [[0, 0, S, 118]], rooms: [{ x: 16, y: 52, w: 13, h: 13 }, { x: 63, y: 9, w: 26, h: 10 }], muster: { x: 23, y: 59 }, trees: 120,
  });
}

// =====================================================================================================
// THE GRAND OPERA AND THEATRE
// =====================================================================================================
export function generateOpera(ctx) {
  const S = ZONE_SIZE.opera, T = operaTerrain(S), kit = manorKit(ctx, S, T);
  const { place, floor, road, run, P, perk, folk } = kit;
  const x0 = 14, x1 = 114, y0 = 10, y1 = 82;
  const W = (h, f, a, b, gaps, skin) => run('drWall', h, f, a, b, gaps || [], 4, SK({ skin }));
  const O = (h, f, a, b, gaps, face) => run('drOuter', h, f, a, b, gaps || [], 4, SK({ face, skin: 'crimson', tall: 1 }));
  O(true, y0, x0, x1, [], 2); O(true, y1 - 1, x0, x1, [[58, 70]], 0); O(false, x0, y0 + 1, y1 - 1, [[42, 47]], 3); O(false, x1 - 1, y0 + 1, y1 - 1, [[42, 47]], 1);
  place('drFrontDoor', 59, y1 - 1, SK({ side: 1 }), true); place('drFrontDoor', 64, y1 - 1, SK({ side: 1 }), true);
  place('drDoor', x0, 43, SK({ side: 1, face: 3, rot: 1 }), true); place('drDoor', x1 - 1, 43, SK({ side: 1, face: 1, rot: 1 }), true);
  // the Foyer (south): marble, the grand stair to the dress circle, the bar
  W(true, 64, x0 + 1, x1 - 1, [[30, 36], [58, 70], [92, 98]], 'crimson');
  place('drFloor', x0 + 1, 65, SK({ len: x1 - x0 - 2, wid: 16, skin: 'flag' }), true); place('drFloor', 58, 65, SK({ len: 12, wid: 16, skin: 'crimson' }), true);
  for (const cx of [40, 86]) place('drChandelier', cx, 72, SK({}), true);
  for (const [sx, sy] of [[18, 66], [18, 78], [108, 66], [108, 78]]) place('drStatue', sx, sy, SK({}));
  place('tonicBar', 20, 72); place('tonicBar', 102, 72); place('tierStone1', 46, 66, { len: 6, wid: 4 }); place('tierStone1', 76, 66, { len: 6, wid: 4 }); // the stairs to the circle
  for (const [cx, cy] of [[30, 70], [96, 70], [36, 76], [90, 76]]) place('drChaise', cx, cy, SK({}), true);
  P(64, 74, 1, 'hq', 'Grand Foyer');
  // the Auditorium: stalls, the orchestra pit, the boxes in two tiers along both sides
  place('drFloor', x0 + 1, y0 + 1, SK({ len: 78, wid: 53, skin: 'parquet' }), true);
  for (let bx = 30; bx <= 76; bx += 3) for (let by = 30; by <= 58; by += 4) if (bx < 50 || bx > 54) place('theatreBench', bx, by, SK({ rot: 1 }));
  place('drFloor', 50, 30, SK({ len: 5, wid: 33, skin: 'crimson' }), true);
  place('tierWood1', 18, 14, { len: 8, wid: 48 }); place('tierWood2', 18, 14, { len: 4, wid: 48 }, true);    // the boxes, west
  place('tierWood1', 80, 14, { len: 8, wid: 48 }); place('tierWood2', 84, 14, { len: 4, wid: 48 }, true);    // and east
  for (let by = 16; by < 62; by += 6) { place('drDrape', 24, by, SK({ face: 1, rot: 1 }), true); place('drDrape', 82, by, SK({ face: 3, rot: 1 }), true); }
  run('balustrade', true, 26, 28, 80, [], 6, SK({}));                                                         // the orchestra pit rail
  for (const cx of [40, 64]) place('drChandelier', cx, 40, SK({}), true);
  P(53, 44, 2, 'post', 'Grand Auditorium');
  perk('Grand Auditorium', { units: [['manor_muse', 4]], text: 'The auditorium: the Lyric Muses of the Velvet Opera' });
  P(20, 38, 2, 'post', 'West Boxes'); P(86, 38, 2, 'post', 'East Boxes');
  perk('West Boxes', { units: [['manor_courtesan', 2]], text: 'The boxes: the Astral Courtesans' }); perk('East Boxes', { supply: 15, text: 'The boxes: the patrons\' purses' });
  // the Stage, its proscenium curtain and the fly galleries over it
  W(true, 24, 28, 80, [[34, 74]], 'violet');
  place('tierWood1', 28, 11, { len: 52, wid: 12 });
  run('manorGallery', true, 12, 28, 80); run('manorGallery', true, 22, 28, 34); run('manorGallery', true, 22, 74, 80);
  for (let dx = 34; dx < 74; dx += 2) place('drDrape', dx, 23, SK({ face: 0 }), true);
  for (const [cx, cy] of [[30, 13], [76, 13], [52, 13]]) place('drCrate', cx, cy, SK({}), true);
  P(54, 17, 2, 'post', 'The Stage');
  perk('The Stage', { units: [['manor_dancer', 3]], mage: 'manor_magus', text: 'The stage: the Shadow-Veiled Dancers and the Astral Magus who lights them' });
  // the dressing rooms and the wardrobe, east of the stage
  W(false, 92, y0 + 1, 64, [[20, 24], [48, 52]], 'gold'); W(true, 36, 93, x1 - 1, [[100, 104]], 'gold');
  place('drFloor', 93, y0 + 1, SK({ len: 20, wid: 53, skin: 'boards' }), true);
  for (let vy = 13; vy < 34; vy += 5) place('drVanity', 110, vy, SK({ face: 3, rot: 1 }), true);
  for (let wy = 40; wy < 62; wy += 5) place('drWardrobe', 110, wy, SK({ face: 3, rot: 1 }), true);
  place('drScreen', 96, 20, SK({}), true); place('drSofa', 96, 28, SK({ face: 0 }), true); place('drLamp', 100, 14, SK({}), true);
  P(102, 30, 2, 'post', 'Dressing Rooms');
  perk('Dressing Rooms', { supply: 15, units: [['manor_lotus', 2]], text: 'The dressing rooms: the attendants and the wardrobe\'s stores' });
  // the forecourt: fountains, lamps, statues, the carriage turn
  floor(30, y1, 68, 22); road(64, y1, 64, 108, 6);
  place('drFountain', 61, 88, SK({}), true);
  for (const [fx, fy] of [[36, 92], [88, 92]]) place('drFountainS', fx, fy, SK({}), true);
  for (let lx = 32; lx <= 96; lx += 8) place('drLamppost', lx, 85, SK({}));
  for (const [sx, sy] of [[46, 100], [82, 100], [30, 100], [98, 100]]) place('drStatue', sx, sy, SK({}));
  for (const [tx, ty] of [[40, 86], [86, 86]]) place('drTopiary', tx, ty, SK({}), true);
  P(64, 96, 2, 'post', 'Forecourt');
  perk('Forecourt', { mage: 'manor_fireMage', text: 'The forecourt: the Pyromancer of the gaslights' });
  folk('manor_servant', 'opera', [[40, 70], [88, 70], [64, 68]]);
  const deploy = { x: 28, y: 110, w: 72, h: 16 };
  return finish(ctx, 'opera', S, kit, {
    title: 'Draynor Grand Opera', deploy, defName: 'Draynor company',
    keep: [[x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 30]], rooms: [{ x: 28, y: 28, w: 50, h: 34 }, { x: 15, y: 65, w: 98, h: 15 }, { x: 28, y: 11, w: 52, h: 12 }], muster: { x: 64, y: 70 }, trees: 220,
  });
}

// =====================================================================================================
// MORGAN'S PLOT: the cemetery, the crypts, the stables and kennels, the Observatory, the ruined chapel
// =====================================================================================================
export function generatePlot(ctx) {
  const S = ZONE_SIZE.plot, T = plotTerrain(S), kit = manorKit(ctx, S, T);
  const { place, floor, road, run, wall, tierDisc, P, perk, folk, scatter } = kit;
  // ---- the cemetery: rows of graves in an iron fence, the crypts, the mausoleum avenue ----
  {
    const x0 = 10, x1 = 74, y0 = 10, y1 = 70;
    run('ironFence', true, y0, x0, x1, [], 8, SK({})); run('ironFence', true, y1, x0, x1, [[40, 46]], 8, SK({}));
    run('ironFence', false, x0, y0 + 1, y1, [], 8, SK({})); run('ironFence', false, x1 - 1, y0 + 1, y1, [[38, 43]], 8, SK({}));
    floor(41, y0, 4, y1 - y0 + 2); floor(x0, 39, x1 - x0, 3);
    for (let gx = x0 + 3; gx < x1 - 2; gx += 3) for (let gy = y0 + 3; gy < y1 - 2; gy += 4) if (Math.abs(gx - 42) > 3 && Math.abs(gy - 40) > 2) place('drGrave', gx, gy, SK({}));
    for (const [cx, cy] of [[14, 13], [60, 13], [14, 58], [60, 58]]) place('crypt', cx, cy);
    for (let sy = 16; sy < 66; sy += 8) { place('drStatue', 39, sy, SK({})); place('drStatue', 46, sy, SK({})); }
    for (const [sx, sy] of [[24, 40], [28, 40], [56, 40], [60, 40]]) place('sarcophagus', sx, sy);
    place('drCanopy', 41, 36, SK({}), true);
    for (const [lx, ly] of [[38, 30], [47, 30], [38, 50], [47, 50]]) place('drLamppost', lx, ly, SK({}));
    P(42, 46, 2, 'post', "Morgan's Crypts");
    perk("Morgan's Crypts", { units: [['manor_zombie', 10], ['manor_ghoul', 5], ['manor_abomination', 1]], mage: 'manor_necromancer', text: 'The crypts: zombies, ghouls, an abomination and the Crypt Necromancer' });
    folk('manor_gardener', 'plot', [[30, 30], [54, 30], [30, 52]]);
  }
  // ---- the ruined chapel: roofless, its lancets empty, the black pool behind it ----
  {
    const cx = 96, cy = 14;
    run('gothicWall', false, cx, cy, cy + 26, [[cy + 20, cy + 24]], 4, SK({})); run('gothicWall', false, cx + 14, cy, cy + 26, [[cy + 6, cy + 9]], 4, SK({}));
    run('gothicWall', true, cy, cx, cx + 15, [[cx + 6, cx + 9]], 4, SK({})); run('gothicWall', true, cy + 26, cx, cx + 15, [[cx + 5, cx + 10]], 4, SK({}));
    place('drFloor', cx + 1, cy + 1, SK({ len: 13, wid: 25, skin: 'flag' }), true); floor(cx, cy, 15, 27);
    for (let py = cy + 4; py < cy + 24; py += 5) { place('drColumn', cx + 3, py, SK({}), true); place('drColumn', cx + 11, py, SK({}), true); }
    place('drCandelabra', cx + 6, cy + 3, SK({}), true); place('drCandelabra', cx + 8, cy + 3, SK({}), true); place('altar', cx + 6, cy + 2) || place('drCanopy', cx + 6, cy + 2, SK({}), true);
    for (const [px, py] of [[cx + 5, cy + 12], [cx + 9, cy + 15], [cx + 6, cy + 19]]) place('drCrate', px, py, SK({}), true);
    P(cx + 7, cy + 22, 2, 'post', 'Ruined Chapel');
    perk('Ruined Chapel', { mage: 'manor_earthMage', text: 'The chapel: the Stone-Speaker and his gravestone elementals' });
  }
  // ---- the livery stables: stalls, the loft, the carriage house of dead horses ----
  {
    const x0 = 12, x1 = 58, y0 = 82, y1 = 106;
    wall(true, y0, x0, x1); wall(true, y1 - 1, x0, x1, [[30, 38]]); wall(false, x0, y0 + 1, y1 - 1); wall(false, x1 - 1, y0 + 1, y1 - 1, [[92, 96]]);
    wall(false, 26, y0 + 1, y1 - 1, [[90, 94], [100, 103]]); wall(false, 42, y0 + 1, y1 - 1, [[88, 92], [100, 104]]);
    place('drFloor', x0 + 1, y0 + 1, SK({ len: x1 - x0 - 2, wid: y1 - y0 - 2, skin: 'boards' }), true); floor(x0, y0, x1 - x0, y1 - y0);
    for (const sy of [85, 88, 91, 94]) place('balustrade', 13, sy, { rot: 0, len: 6 });
    place('tierWood1', 13, 97, { len: 13, wid: 7 }); place('forge', 30, 84); place('feedTrough', 31, 90); place('weaponRack', 35, 84);
    folk('manor_boneSteed', 'stable', [[45, 85], [49, 85], [53, 85], [45, 90]]); folk('manor_ghostSteed', 'stable', [[49, 90], [53, 90], [45, 95], [49, 95]]);
    P(34, 98, 2, 'post', 'Livery Stables');
    perk('Livery Stables', { supply: 10, residents: 'stable', lore: 'death', mage: 'manor_fireMage', text: 'The stables: the skeleton and ghost horses, and the Pyromancer of the Forge' });
    // the hounds keeper's yard beside them
    run('ironFence', true, 82, 62, 80, [[70, 73]], 8, SK({})); run('ironFence', true, 94, 62, 80, [[70, 73]], 8, SK({}));
    run('ironFence', false, 62, 83, 94, [], 8, SK({})); run('ironFence', false, 79, 83, 94, [], 8, SK({})); floor(62, 82, 18, 13);
    for (const [kx, ky] of [[64, 84], [64, 88], [76, 84], [76, 88]]) place('kennel', kx, ky);
    P(71, 90, 2, 'post', 'Hounds Kennels');
    folk('manor_hound', 'kennel', [[67, 85], [67, 89], [74, 85], [74, 89], [70, 86]], 'manor_warHound');
    folk('manor_keeper', 'kennel', [[64, 96], [77, 96]], 'manor_werewolf');
    perk('Hounds Kennels', { residents: 'kennel', lore: 'death', text: 'The kennels: the keepers turn werewolf and their hounds become war hounds' });
  }
  // ---- the Observatory: three tiers, the Gamesman's chessboard on the top one ----
  {
    const cx = 110.5, cy = 84.5;
    tierDisc('tierStone1', cx, cy, 14); tierDisc('tierStone2', cx, cy, 10); tierDisc('tierChess3', cx, cy, 6);
    for (const [sx, sy] of [[107, 81], [113, 81], [107, 87], [113, 87]]) place('statue', sx, sy, {}, true);
    place('drTelescope', 101, 83, SK({}), true); place('orrery', 116, 83, {}, true);
    floor(94, 68, 34, 34);
    P(110, 100, 2, 'post', "Gamesman's Hall");
    perk("Gamesman's Hall", { mage: 'manor_stormMage', units: [['manor_sentinel', 2]], text: 'The Observatory: the Storm-Caller and the Astrolabe Sentinels' });
  }
  road(42, 72, 42, 82, 3); road(74, 40, 96, 40, 3); road(80, 88, 96, 86, 3); road(104, 42, 108, 70, 3); road(34, 106, 34, 116, 4); road(110, 100, 90, 118, 3);
  scatter('rock', 80, 50, 12, 20, 4);
  const deploy = { x: 30, y: 118, w: 84, h: 20 };
  return finish(ctx, 'plot', S, kit, {
    title: "Draynor: Morgan's Plot", deploy, defName: 'Draynor sextons',
    keep: [[6, 6, 72, 68], [90, 8, 30, 36], [8, 78, 76, 32], [92, 66, 38, 38]], rooms: [{ x: 13, y: 83, w: 44, h: 21 }, { x: 97, y: 15, w: 13, h: 24 }], muster: { x: 34, y: 92 }, trees: 300,
  });
}

export const ZONES = { zoo: generateZoo, harbour: generateHarbour, opera: generateOpera, plot: generatePlot };
