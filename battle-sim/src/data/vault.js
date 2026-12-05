// The Subterranean Vault: the third map of the Morgrain Manor mode. "The Guardian's Repository", from its plan,
// north up. Everything is cut from the rock: what is not a room is solid wall (level-3 `bedrock`).
//
//   Brass Elevator landing (the host arrives here)            Rare Manuscripts Chamber
//        |  stairs                                                     |
//   Astrolabe Sentinel Guardroom                         .--- Spatial-Loop Security Corridor ---.
//        |  stairs                                       |                                      |
//        '---- corridor ---- [Astrolabe Vault Door] ---- |      Central Rotunda Gallery         | ---- Reliquaries and
//        |  (a service passage round the door)           |                                      |      Fine Art Wing
//        '.  sappers' tunnel                             '--------------------------------------'
//          '------------ Private Viewing Salon ------'        |                  '.
//                                                Gemstones and Bullion Treasury    Arcane Containment Alcove
//
// Built with the estate's kit (manorKit) and run by the same engine (engine/manor.js).
import { manorKit } from './manor.js';

export const VAULT_SIZE = 144;
const DEPLOY = { x: 8, y: 6, w: 35, h: 19 };
const ROT = { cx: 94.5, cy: 64.5 };      // the rotunda's centre
const ALC = { cx: 119.5, cy: 89.5, r: 7.5 };

export function vaultTerrain(S) { return new Uint8Array(S * S); } // dry stone throughout

export function generateVault(ctx) {
  const { r, seed, defId, attId, D, A, site, muster, leaderOf, encodeMask } = ctx;
  const S = VAULT_SIZE, T = vaultTerrain(S);
  const { paths, out, points, perks, residents, place, floor, P, perk, folk } = manorKit(ctx, S, T);
  const open = new Uint8Array(S * S); // 1 = floor; everything else is rock
  const cut = (x, y) => { if (x > 1 && y > 1 && x < S - 2 && y < S - 2) { open[y * S + x] = 1; paths[y * S + x] = 1; } };
  const room = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cut(x, y); };
  const disc = (c, rad, rIn = 0, pred = () => true) => { for (let y = Math.floor(c.cy - rad) - 1; y <= c.cy + rad + 1; y++) for (let x = Math.floor(c.cx - rad) - 1; x <= c.cx + rad + 1; x++) { const d = Math.hypot(x + 0.5 - c.cx, y + 0.5 - c.cy); if (d <= rad && d >= rIn && pred(x + 0.5 - c.cx, y + 0.5 - c.cy)) cut(x, y); } };
  const tunnel = (x0, y0, x1, y1, wide = 3) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let k = 0; k <= n; k++) { const cx = Math.round(x0 + ((x1 - x0) * k) / n), cy = Math.round(y0 + ((y1 - y0) * k) / n); room(cx - (wide >> 1), cy - (wide >> 1), cx - (wide >> 1) + wide, cy - (wide >> 1) + wide); } };
  const put = (type, x, y, extra) => place(type, x, y, extra, true);
  const pets = [];
  const polar = (c, rad, deg) => [Math.floor(c.cx + Math.cos((deg * Math.PI) / 180) * rad), Math.floor(c.cy + Math.sin((deg * Math.PI) / 180) * rad)];

  // ---------------- the plan ----------------
  room(8, 6, 43, 25);                    // the elevator landing
  room(22, 25, 29, 32);                  // stairs
  room(12, 32, 39, 51);                  // the Astrolabe Sentinel Guardroom
  room(22, 51, 29, 61);                  // stairs
  room(22, 61, 47, 68);                  // the corridor to the door
  room(47, 55, 56, 74); room(57, 55, 65, 74); room(56, 63, 57, 66);   // the door hall: a wall across it, the door in the wall
  room(50, 74, 52, 80); room(50, 78, 63, 80); room(61, 74, 63, 80);   // the service passage round the door
  room(65, 61, 77, 68);                  // into the security corridor
  disc(ROT, 12);                         // the gallery
  disc(ROT, 18.5, 13.6);                 // the Spatial-Loop Security Corridor
  disc(ROT, 13.7, 11.9, (dx, dy) => Math.abs(dx) < 2.5 || Math.abs(dy) < 2.5);   // the gallery's four doors
  room(91, 41, 98, 47); room(83, 22, 106, 41);      // north: the Rare Manuscripts Chamber
  room(112, 61, 121, 68); room(121, 48, 139, 81);   // east: the Reliquaries and Fine Art Wing
  room(91, 82, 98, 90); room(82, 90, 107, 112);     // south: the Gemstones and Bullion Treasury
  room(50, 86, 75, 101); tunnel(75, 90, 82, 78, 4); // south-west: the Private Viewing Salon
  disc(ALC, ALC.r); tunnel(107, 78, 114, 84, 4);    // south-east: the Arcane Containment Alcove
  tunnel(24, 67, 30, 84, 3); tunnel(30, 84, 50, 93, 3);   // the sappers' tunnel to the salon

  // ---------------- the rock: every tile that is not floor, as the fewest slabs ----------------
  {
    const slabs = new Map();
    for (let y = 1; y < S - 1; y++) {
      const seen = new Set();
      for (let x = 1, start = -1; x <= S - 1; x++) {
        const solid = x < S - 1 && !open[y * S + x];
        if (solid && start < 0) start = x;
        if (!solid && start >= 0) {
          // long runs are cut so no slab is drawn as one vast block
          for (let a = start; a < x; a += 24) { const len = Math.min(24, x - a), key = `${a}:${len}`; seen.add(key); if (slabs.has(key) && slabs.get(key).wid < 24) slabs.get(key).wid++; else { if (slabs.has(key)) put('bedrock', slabs.get(key).x, slabs.get(key).y, { len: slabs.get(key).len, wid: slabs.get(key).wid }); slabs.set(key, { x: a, y, len, wid: 1 }); } }
          start = -1;
        }
      }
      for (const [key, q] of [...slabs]) if (!seen.has(key)) { put('bedrock', q.x, q.y, { len: q.len, wid: q.wid }); slabs.delete(key); }
    }
    for (const q of slabs.values()) put('bedrock', q.x, q.y, { len: q.len, wid: q.wid });
  }

  // ---------------- the Brass Elevator landing ----------------
  place('brassElevator', 23, 7);
  for (const [x, y] of [[10, 8], [40, 8], [10, 22], [40, 22], [18, 14], [32, 14]]) place('gothicPillar', x, y);
  for (const [x, y] of [[9, 12], [9, 13], [10, 12], [41, 16], [41, 17], [40, 17], [14, 23], [36, 23]]) place('crates', x, y);
  for (const [x, y] of [[20, 8], [29, 8], [20, 24], [30, 24]]) place('brazier', x, y);
  place('statuary', 15, 7); place('statuary', 35, 7); put('mosaicGreat', 22, 15);
  P(25, 14, 0, 'hq', 'Brass Elevator Landing');
  P(14, 18, 0, 'camp', 'West landing');
  P(36, 18, 0, 'camp', 'East landing');

  // ---------------- the Astrolabe Sentinel Guardroom ----------------
  for (const x of [14, 17, 20, 31, 34]) place('weaponRack', x, 33);
  for (const y of [36, 40, 44]) { place('weaponRack', 13, y, { rot: 1 }); place('weaponRack', 37, y, { rot: 1 }); }
  place('feastTable', 15, 46); place('feastTable', 31, 46); place('manorBunk', 15, 38); place('manorBunk', 17, 38); place('manorBunk', 34, 38); place('manorBunk', 36, 38);
  for (const [x, y] of [[13, 49], [37, 49], [21, 33], [29, 33]]) place('brazier', x, y);
  put('runeWard', 24, 27); put('runeWard', 24, 55); put('mosaicGreat', 22, 38);
  P(25, 44, 2, 'post', 'Astrolabe Sentinel Guardroom');
  folk('manor_sentinel', 'guard', [[15, 35], [35, 35], [15, 42], [35, 42], [19, 49], [31, 49]]);
  perk('Astrolabe Sentinel Guardroom', { supply: 15, residents: 'guard', lore: 'storm', text: 'The guardroom: its racks of arms, and the Astrolabe Sentinels wake for a new master' });

  // ---------------- the Circular Astrolabe Vault Door ----------------
  put('vaultDoor', 56, 63, { rot: 1, side: 1 });
  for (const [x, y] of [[48, 56], [48, 72], [54, 56], [54, 72], [58, 56], [58, 72], [63, 56], [63, 72]]) place('gothicPillar', x, y);
  for (const [x, y] of [[50, 60], [50, 68], [60, 60], [60, 68], [40, 64], [33, 64], [69, 64]]) put('runeWard', x, y);
  place('brazier', 53, 61); place('brazier', 53, 67); place('statuary', 59, 61); place('statuary', 59, 67);
  P(61, 64, 1, 'post', 'Astrolabe Vault Door');

  // ---------------- the Central Rotunda Gallery and the corridor round it ----------------
  for (let k = 0; k < 12; k++) { const [x, y] = polar(ROT, 9.2, k * 30 + 15); place('gothicPillar', x, y); }
  for (let k = 0; k < 8; k++) { const [x, y] = polar(ROT, 6.2, k * 45 + 22.5); place(k % 2 ? 'statuary' : 'displayCase', x, y); }
  place('tierObsidian1', 92, 62, { len: 5, wid: 5 }); put('orrery', 93, 63);
  for (const deg of [45, 135, 225, 315]) { const [x, y] = polar(ROT, 4.6, deg); put('astrolabe', x, y); const [bx, by] = polar(ROT, 10.6, deg); place('brazier', bx, by); }
  for (let k = 0; k < 12; k++) { const [x, y] = polar(ROT, 16, k * 30 + 15); put('runeWard', x - 1, y - 1); }
  for (const deg of [30, 60, 120, 150, 210, 240, 300, 330]) { const [x, y] = polar(ROT, 17.6, deg); place('statuary', x, y); }
  P(94, 70, 1, 'hq', 'Central Rotunda Gallery');
  P(94, 48, 1, 'post', 'Spatial-Loop Security Corridor');

  // ---------------- the Rare Manuscripts Chamber ----------------
  for (const x of [85, 89, 99, 103]) for (const y of [24, 28, 32]) place('scrollRack', x, y);
  for (const y of [25, 30, 35]) { place('manorShelf', 83, y, { rot: 1 }); place('manorShelf', 105, y, { rot: 1 }); }
  place('feastTable', 91, 26); place('lectern', 94, 24); place('lectern', 92, 34); place('lectern', 97, 34); place('candelabra', 90, 30); place('candelabra', 98, 30);
  for (const x of [86, 90, 98, 102]) place('bookcase', x, 22);
  put('mosaicGreat', 91, 34); put('runeWard', 93, 43);
  P(94, 31, 2, 'post', 'Rare Manuscripts Chamber');
  folk('manor_archivist', 'scripts', [[86, 37], [102, 37], [87, 26], [101, 26], [88, 31]]);
  perk('Rare Manuscripts Chamber', { residents: 'scripts', lore: 'storm', mage: 'manor_magus', text: 'The manuscripts: the Astral Magus and the archivists who keep them' });

  // ---------------- the Reliquaries and Fine Art Wing ----------------
  for (const x of [124, 128, 132, 136]) for (const y of [52, 58, 70, 76]) place('displayCase', x, y);
  place('reliquary', 129, 49); place('reliquary', 129, 78); place('reliquary', 136, 63);
  for (const y of [51, 56, 61, 67, 72, 77]) place('painting', 138, y, { rot: 1 });
  for (const x of [122, 126, 133]) { place('painting', x, 48); place('painting', x, 80); }
  for (const [x, y] of [[122, 55], [122, 74], [134, 55], [134, 74]]) place('statuary', x, y);
  place('curioCabinet', 123, 62); place('curioCabinet', 123, 66); place('candelabra', 126, 62); place('candelabra', 126, 67);
  put('mosaicGreat', 127, 61); put('runeWard', 115, 63);
  P(130, 64, 2, 'post', 'Reliquaries & Fine Art Wing');
  folk('manor_reliquary', 'art', [[124, 50], [136, 50], [124, 78], [136, 78], [125, 56], [135, 72], [125, 72], [135, 56]]);
  perk('Reliquaries & Fine Art Wing', { supply: 20, residents: 'art', lore: 'death', text: 'The art wing: the Reliquary Guardians step down from their plinths' });
  pets.push({ unit: 'manor_panther', x: 131, y: 66, r: 6 });

  // ---------------- the Gemstones and Bullion Treasury ----------------
  put('strongbox', 93, 99);
  for (const [x, y] of [[83, 108], [86, 109], [89, 108], [84, 104], [100, 108], [103, 109], [104, 105], [98, 110], [83, 92], [104, 92]]) place('treasurePile', x, y);
  for (const [x, y] of [[84, 97], [84, 99], [84, 101], [103, 97], [103, 99], [103, 101], [88, 91], [99, 91]]) place('bullionStack', x, y);
  for (const [x, y] of [[88, 96], [100, 96], [88, 103], [100, 103], [91, 110], [96, 110], [87, 106], [101, 106], [86, 94], [102, 94]]) place('gemChest', x, y);
  for (const [x, y] of [[90, 93], [98, 93], [90, 106], [98, 106]]) place('candelabra', x, y);
  place('displayCase', 91, 100); place('displayCase', 96, 100); put('runeWard', 93, 85);
  P(94, 95, 2, 'post', 'Gemstones & Bullion Treasury');
  perk('Gemstones & Bullion Treasury', { supply: 45, units: [['manor_goldDragon', 1], ['manor_goldKnight', 6], ['manor_gemGolem', 3]], text: 'The treasury: its gold, the Gem-Clad Hoard Dragon, the Gilded Knights and the Gemstone Golems' });

  // ---------------- the Private Viewing Salon ----------------
  for (const x of [52, 56, 60, 64, 68]) { place('hookahLounge', x, 87); place('hookahLounge', x, 98); }
  place('painting', 54, 92, { rot: 1 }); place('painting', 54, 95, { rot: 1 }); place('manorHearth', 50, 91, { rot: 1 });
  place('tonicBar', 70, 93); place('wallFountain', 73, 99); place('steamUrn', 51, 87); place('steamUrn', 51, 99); place('candelabra', 60, 93); place('candelabra', 66, 95);
  put('mosaicGreat', 60, 90);
  P(63, 94, 2, 'post', 'Private Viewing Salon');
  folk('manor_dancer', 'salon', [[56, 90], [56, 96], [70, 89], [70, 97]]);
  folk('manor_courtesan', 'salon', [[58, 89], [68, 99], [53, 93], [72, 91]], 'manor_starWeaver');
  perk('Private Viewing Salon', { supply: 10, residents: 'salon', lore: 'storm', text: 'The viewing salon: the Shadow-Veiled Dancers, and the courtesans become Star-Weavers' });
  pets.push({ unit: 'manor_peacock', x: 62, y: 96, r: 5 }, { unit: 'manor_whitePeacock', x: 66, y: 90, r: 5 });

  // ---------------- the Arcane Containment Alcove: what it contains is already loose ----------------
  put('containCircle', 116, 86); put('demonGate', 119, 89);
  for (const deg of [20, 110, 200, 290]) { const [x, y] = polar(ALC, 6.3, deg); place('brazier', x, y); }
  P(119, 94, 2, 'post', 'Arcane Containment Alcove');
  perk('Arcane Containment Alcove', { mage: 'manor_warlock', text: 'The containment alcove: the Warlock, who binds the demons of the gate' });

  // ---------------- the armies ----------------
  const pts = site.points;
  const garrison = muster(D.army, (pts * (site.hold || 1)) / (D.cost || 1), r);
  const host = muster({ ...A.army, ...A.assault }, (pts * site.edge) / (A.cost || 1), r);
  const sides = [
    { name: `${A.adj} host`, posture: 'attack', groups: host, placed: [], leader: leaderOf(attId), faction: attId, ships: [] },
    { name: 'Morgrain vault-wardens', posture: 'defend', groups: garrison, placed: [], leader: leaderOf(defId), faction: defId, ships: [] },
  ];
  return {
    name: `Morgrain Vault: ${A.adj} assault on the ${D.adj.toLowerCase()} repository`,
    mode: 'field', seed, site: 'vault', defender: defId, attacker: attId,
    scn: {
      size: S, shape: 'vault', biome: 'gothic', terrainSeed: 1 + r.int(0, 9998),
      roads: encodeMask(paths), relief: { hills: 0, cliffs: 0 },
      structures: out.map((st) => ({ ...st, style: 'kingdom', look: 'kingdom' })),
      sides, points, neutrals: { camps: [], lairs: [] },
      manor: {
        deploy: DEPLOY, perks, residents, pets, map: 'vault',
        rooms: [{ x: 84, y: 54, w: 21, h: 21 }, { x: 57, y: 56, w: 8, h: 17 }, { x: 66, y: 61, w: 10, h: 7 }], muster: { x: 94, y: 66 },
      },
      berths: [[], []], moored: [], deep: { ents: [] }, clearWater: true, gothic: true,
      style: defId, look: D.look || defId, maxTicks: site.maxTicks || 7000,
      transit: false,
    },
  };
}
