// Combat motion shared by every body with a humanoid upper half (foot soldiers, riders, crews).
//
// The family animators (animate.js, bodies/*.js) pose a rig from a few numbers. This file adds, on top of them:
//   - which blow a fighter throws: by weapon (stab, slash, crush, overhead, throw, cast) and varied from blow to blow
//   - the tables those blows are played from (XMOVES for the weapon arm, XBODY for the trunk, off arm and feet)
//   - a layer applied after the family animator: footwork, flinches, blocks, parries, dodges, specials, emotes,
//     work (hammer, saw, bandage, haul), idle fidgets and the newer ways of falling
//
// Nothing here is keyframed from outside sources: every curve is written by hand for this game.
//
// What a view passes per unit (ctx.fx of animateUnit); every field is optional:
//   id, n      unit id and the count of its attacks so far: together they pick the blow
//   force      a variant or class name to play instead (previews)
//   special    'spin' | 'leap' | 'flurry': a leader's flourish on this blow
//   re         0..1 through the reload that follows a shot (crossbows and guns), else -1
//   react      { kind: 'flinch' | 'stagger' | 'block' | 'parry' | 'dodge', k: 0..1, s: +1 | -1 }
//   emote      { name: 'cheer' | 'taunt' | 'fear' | 'hammer' | 'saw' | 'bandage' | 'heal' | 'haul', k: 0..1 }
//   far        true at the coarse detail levels: fine motion is skipped
//   death, duel   as before (animate.js)

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const bell = (k) => Math.sin(clamp(k) * Math.PI);
function keys(t, ks) {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], ease((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])));
  return ks[ks.length - 1][1];
}

// ------------------------------------------------------------------------------------------------
//  weapons: what kind of blow each is made for
// ------------------------------------------------------------------------------------------------
const WCLASS = {
  spear: 'stab', pike: 'stab', rapier: 'stab', lance: 'stab', trident: 'stab', dagger: 'stab', javelin: 'stab', blowpipe: 'stab', harpoon: 'stab',
  sword: 'slash', longsword: 'slash', greatsword: 'slash', katana: 'slash', cutlass: 'slash', scimitar: 'slash', khopesh: 'slash', cleaver: 'slash',
  axe: 'slash', halberd: 'slash', glaive: 'slash', naginata: 'slash', macuahuitl: 'slash',
  club: 'crush', warhammer: 'crush', flail: 'crush', maul: 'crush', greataxe: 'crush', staff: 'crush',
};
const GUNS = new Set(['handgun', 'blunderbuss', 'repeater', 'axeGun']);
const SHAFTS = new Set(['spear', 'pike', 'lance', 'trident', 'javelin', 'harpoon', 'halberd', 'glaive', 'naginata']);
const SHOOTERS = new Set(['longbow', 'bow', 'crossbow', 'sling', 'chakram', 'blowpipe', 'staff', ...GUNS]);

const PROFILES = new Map();
/**
 * What the animators need to know about a kind of unit, worked out once from its definition:
 *   cls 'stab' | 'slash' | 'crush' | 'fist' | null, thrown 'throwJav' | 'throwAxe' | null, gun, magic, medic, engineer, elite
 */
export function combatProfile(def) {
  if (!def) return null;
  const o = def.model || {}, w = typeof o.weapon === 'string' ? o.weapon : '', ab = def.abilities || [];
  // (the same unit is also built empty-handed for deck figures, so what it carries is part of the key)
  const key = `${def.id}|${w}|${def.style}|${o.body || ''}`;
  let p = PROFILES.get(key);
  if (p) return p;
  const humanoid = !o.body || o.body === 'humanoid';
  const ranged = def.style === 'ranged', magic = def.style === 'magic';
  p = {
    cls: WCLASS[w] || (humanoid && (!w || w === 'none') && !magic && !ranged ? 'fist' : null),
    thrown: ranged && w && !SHOOTERS.has(w) && WCLASS[w] ? (SHAFTS.has(w) ? 'throwJav' : 'throwAxe') : null,
    gun: GUNS.has(w), xbow: w === 'crossbow', magic,
    medic: ab.some((a) => a.type === 'heal'), engineer: ab.some((a) => a.type === 'repair'),
    elite: !!(def.leader || def.boss),
  };
  PROFILES.set(key, p);
  return p;
}

// ------------------------------------------------------------------------------------------------
//  the blows. Weapon arm: [time, shoulder pitch, elbow bend, shoulder spread, weapon direction] (the format of
//  humanoid.js MOVES; null = the carry pose). Spread is + across the body, - out to the weapon side.
// ------------------------------------------------------------------------------------------------
export const XMOVES = {
  // backhand cut: wound up over the off shoulder, swept flat across to the weapon side
  cut: [[0, null, null, 0, null], [0.36, -1.25, -1.6, 0.62, [0.74, 0.55, -0.4]], [0.46, -1.35, -0.95, 0.34, [0.62, 0.26, 0.74]], [0.56, -1.3, -0.22, -0.3, [-0.5, 0.04, 0.86]], [0.74, -1.02, -0.32, -0.58, [-0.9, -0.08, 0.42]], [1, null, null, 0, null]],
  // rising cut: dropped low behind the hip, ripped upward across the body
  rise: [[0, null, null, 0, null], [0.36, 0.42, -0.35, -0.3, [-0.3, -0.72, -0.62]], [0.47, -0.55, -0.3, -0.08, [-0.05, -0.42, 0.9]], [0.57, -1.75, -0.4, 0.24, [0.26, 0.74, 0.62]], [0.76, -2.05, -0.65, 0.3, [0.4, 0.88, 0.18]], [1, null, null, 0, null]],
  // one-handed smash: hauled straight up and brought down on the crown
  smash: [[0, null, null, 0, null], [0.4, -2.7, -1.15, -0.1, [-0.04, 0.5, -0.86]], [0.5, -2.05, -0.65, -0.02, [0, 1, 0.22]], [0.58, -0.9, -0.12, 0.05, [0.02, -0.3, 0.95]], [0.78, -0.58, -0.28, 0.06, [0.05, -0.55, 0.83]], [1, null, null, 0, null]],
  // hooking blow: swung wide from the weapon side into the ribs
  hook: [[0, null, null, 0, null], [0.36, -1.3, -1.25, -0.9, [-0.88, 0.38, -0.28]], [0.47, -1.38, -0.8, -0.5, [-0.6, 0.2, 0.77]], [0.56, -1.4, -0.36, 0.16, [0.36, 0.08, 0.93]], [0.76, -1.2, -0.52, 0.46, [0.8, -0.04, 0.6]], [1, null, null, 0, null]],
  // lunge: point chambered at the hip, driven out to full reach and held
  lunge: [[0, null, null, 0, null], [0.2, 0.2, -1.3, -0.06, [0.02, 0.1, 1]], [0.32, 0.3, -1.55, -0.1, [0.02, 0.06, 1]], [0.52, -1.42, -0.06, 0.06, [0, 0, 1]], [0.66, -1.38, -0.1, 0.05, [0, -0.02, 1]], [1, null, null, 0, null]],
  // overhand stab: fist by the ear, point driven down and forward
  overstab: [[0, null, null, 0, null], [0.22, -1.9, -1.7, -0.2, [0.02, 0.02, 1]], [0.36, -2.3, -1.95, -0.26, [0.02, -0.08, 1]], [0.55, -1.72, -0.3, 0.02, [0, -0.36, 0.93]], [0.7, -1.6, -0.36, 0.04, [0, -0.4, 0.92]], [1, null, null, 0, null]],
  // two-handed sweep: a flat reaping stroke from the weapon side right round to the other
  sweep: [[0, null, null, 0, null], [0.36, -1.15, -1.2, -0.42, [-0.84, 0.34, -0.42]], [0.47, -1.25, -0.85, -0.12, [-0.5, 0.14, 0.85]], [0.56, -1.3, -0.55, 0.26, [0.5, 0.04, 0.86]], [0.76, -1.15, -0.7, 0.4, [0.86, -0.04, 0.5]], [1, null, null, 0, null]],
  // javelin and spear cast: carried back level by the ear, hurled, the arm following through across the body
  throwJav: [[0, null, null, 0, null], [0.2, -1.7, -1.6, -0.2, [0, 0.14, 1]], [0.38, -1.85, -2.05, -0.34, [0, 0.2, 0.98]], [0.52, -1.5, -0.2, 0.02, [0, 0.06, 1]], [0.7, -0.55, -0.3, 0.3, [0.1, -0.5, 0.86]], [1, null, null, 0, null]],
  // axe, knife and hammer: cocked back over the shoulder head-down, snapped forward to turn in the air
  throwAxe: [[0, null, null, 0, null], [0.2, -2.1, -1.5, -0.1, [0, 0.9, -0.44]], [0.38, -2.5, -2.0, -0.12, [0, 0.3, -0.95]], [0.52, -1.55, -0.25, 0.04, [0, 0.72, 0.7]], [0.7, -0.5, -0.3, 0.26, [0.1, -0.4, 0.9]], [1, null, null, 0, null]],
  // staff thrust: the head of the staff punched out at the foe and held while the spell leaves it
  castThrust: [[0, null, null, 0, null], [0.34, 0.1, -1.5, 0, [0, 0.5, 0.87]], [0.52, -1.4, -0.2, 0.05, [0, 0.26, 0.97]], [0.72, -1.36, -0.24, 0.05, [0, 0.3, 0.95]], [1, null, null, 0, null]],
  // overhead summons: the staff lifted high and upright, then swept down as the power falls
  castSummon: [[0, null, null, 0, null], [0.4, -2.6, -0.42, -0.18, [0, 1, 0]], [0.62, -2.72, -0.3, -0.2, [0, 0.99, 0.12]], [0.8, -1.2, -0.4, 0, [0, 0.74, 0.67]], [1, null, null, 0, null]],
};
// which family a variant belongs to, for the things the older code decides by attack style
const THRUSTY = new Set(['thrust', 'lunge', 'overstab', 'castThrust']);
export const isThrust = (v) => THRUSTY.has(v);

// Trunk, off arm and feet for each blow. tx: lean (+ forward), ty: twist (+ brings the weapon shoulder forward),
// la / lf / lz: off arm pitch, elbow and spread; step: how far the feet go with it; hop: lift off the ground.
const REST = [[0, 0], [1, 0]];
export const XBODY = {
  cut: { tx: [[0, 0], [0.36, 0.04], [0.56, 0.2], [0.76, 0.12], [1, 0]], ty: [[0, 0], [0.36, 0.55], [0.56, -0.5], [0.76, -0.62], [1, 0]], la: [[0, 0], [0.36, 0.3], [0.56, -0.4], [1, 0]], lf: -0.8, step: 0.8 },
  rise: { tx: [[0, 0], [0.36, 0.24], [0.57, -0.14], [0.76, -0.2], [1, 0]], ty: [[0, 0], [0.36, -0.45], [0.57, 0.4], [0.76, 0.5], [1, 0]], la: [[0, 0], [0.36, -0.45], [0.57, 0.35], [1, 0]], lf: -0.7, step: 0.7 },
  smash: { tx: [[0, 0], [0.4, -0.3], [0.58, 0.5], [0.78, 0.42], [1, 0]], ty: [[0, 0], [0.4, -0.22], [0.58, 0.26], [1, 0]], la: [[0, 0], [0.4, -0.75], [0.58, 0.45], [1, 0]], lf: -0.6, step: 1 },
  hook: { tx: [[0, 0], [0.36, 0.05], [0.56, 0.16], [1, 0]], ty: [[0, 0], [0.36, -0.65], [0.56, 0.55], [0.76, 0.62], [1, 0]], la: [[0, 0], [0.36, -0.55], [0.56, 0.4], [1, 0]], lf: -0.9, step: 0.8 },
  lunge: { tx: [[0, 0], [0.32, -0.06], [0.52, 0.34], [0.66, 0.3], [1, 0]], ty: [[0, 0], [0.32, -0.4], [0.52, 0.62], [0.66, 0.56], [1, 0]], la: [[0, 0], [0.32, -0.35], [0.52, 0.95], [0.66, 0.85], [1, 0]], lf: -0.35, lz: -0.25, step: 1.6 },
  overstab: { tx: [[0, 0], [0.36, -0.2], [0.55, 0.42], [0.7, 0.36], [1, 0]], ty: [[0, 0], [0.36, -0.36], [0.55, 0.36], [1, 0]], la: [[0, 0], [0.36, -0.65], [0.55, 0.3], [1, 0]], lf: -0.7, step: 1 },
  sweep: { tx: [[0, 0], [0.36, 0.06], [0.56, 0.2], [1, 0]], ty: [[0, 0], [0.36, -0.75], [0.56, 0.7], [0.76, 0.82], [1, 0]], la: REST, lf: -0.7, step: 0.9 },
  bash: { tx: [[0, 0], [0.35, -0.06], [0.55, 0.3], [0.75, 0.2], [1, 0]], ty: [[0, 0], [0.35, 0.3], [0.55, -0.6], [0.75, -0.42], [1, 0]], la: [[0, 0], [0.35, 0.1], [0.55, -1.35], [0.75, -1.0], [1, 0]], lf: -0.95, ra: [[0, 0], [0.35, -0.1], [0.55, 0.5], [1, 0]], step: 1.3 },
  punchR: { tx: [[0, 0], [0.34, -0.05], [0.54, 0.26], [1, 0]], ty: [[0, 0], [0.34, -0.45], [0.54, 0.55], [1, 0]], la: [[0, 0], [0.34, -0.9], [0.54, -0.5], [1, 0]], lf: -1.7, ra: [[0, 0], [0.34, 0.25], [0.54, -1.45], [0.68, -1.3], [1, 0]], rf: [[0, -0.2], [0.34, -1.9], [0.54, -0.12], [0.68, -0.3], [1, -0.2]], step: 1 },
  punchL: { tx: [[0, 0], [0.34, -0.05], [0.54, 0.26], [1, 0]], ty: [[0, 0], [0.34, 0.45], [0.54, -0.55], [1, 0]], la: [[0, 0], [0.34, 0.25], [0.54, -1.45], [0.68, -1.3], [1, 0]], lfk: [[0, -0.2], [0.34, -1.9], [0.54, -0.12], [0.68, -0.3], [1, -0.2]], ra: [[0, 0], [0.34, -0.9], [0.54, -0.5], [1, 0]], rf: [[0, -1.7], [1, -1.7]], step: 1 },
  throwJav: { tx: [[0, 0], [0.38, -0.2], [0.52, 0.3], [0.7, 0.42], [1, 0]], ty: [[0, 0], [0.38, -0.7], [0.52, 0.5], [0.7, 0.72], [1, 0]], la: [[0, 0], [0.38, -1.25], [0.52, -0.3], [0.7, 0.5], [1, 0]], lf: -0.3, step: 1.2 },
  throwAxe: { tx: [[0, 0], [0.38, -0.26], [0.52, 0.34], [0.7, 0.46], [1, 0]], ty: [[0, 0], [0.38, -0.4], [0.52, 0.36], [0.7, 0.5], [1, 0]], la: [[0, 0], [0.38, -1.0], [0.52, -0.2], [0.7, 0.45], [1, 0]], lf: -0.4, step: 1.1 },
  castThrust: { tx: [[0, 0], [0.34, -0.1], [0.52, 0.26], [0.72, 0.24], [1, 0]], ty: [[0, 0], [0.34, -0.3], [0.52, 0.36], [0.72, 0.34], [1, 0]], la: [[0, 0], [0.34, -0.3], [0.52, -1.3], [0.72, -1.25], [1, 0]], lf: -0.35, lz: -0.2, step: 0.9 },
  castSummon: { tx: [[0, 0], [0.4, -0.26], [0.62, -0.3], [0.8, 0.2], [1, 0]], ty: REST, la: [[0, 0], [0.4, -2.5], [0.62, -2.65], [0.8, -1.0], [1, 0]], lf: -0.3, lz: 0.3, ra: [[0, 0], [0.4, -2.5], [0.62, -2.65], [0.8, -1.0], [1, 0]], rz: -0.3, rf: [[0, -0.2], [0.5, -0.3], [1, -0.2]], step: 0, rise: 1 },
  castChannel: { tx: [[0, 0], [0.3, 0.06], [0.6, 0.16], [1, 0]], ty: REST, la: [[0, 0], [0.3, -1.3], [0.7, -1.45], [1, 0]], lf: -0.45, lz: -0.3, ra: [[0, 0], [0.3, -1.3], [0.7, -1.45], [1, 0]], rz: 0.3, rf: [[0, -0.2], [0.3, -0.7], [0.5, -0.3], [0.7, -0.4], [1, -0.2]], step: 0.5, pulse: 1 },
  // the wider spellbook (spellFx.js asks for these by name). lzk / rzk: the arms' spread, keyed (+ carries the left arm out, - the right)
  castWave: { tx: [[0, 0], [0.3, -0.12], [0.55, 0.24], [0.75, 0.2], [1, 0]], ty: [[0, 0], [0.3, -0.5], [0.55, 0.42], [0.75, 0.3], [1, 0]], la: [[0, 0], [0.3, 0.45], [0.55, -1.7], [0.75, -1.5], [1, 0]], lf: -0.25, lzk: [[0, 0], [0.3, 0.95], [0.55, 0.3], [0.75, 0.1], [1, 0]], ra: [[0, 0], [0.3, 0.45], [0.55, -1.7], [0.75, -1.5], [1, 0]], rzk: [[0, 0], [0.3, -0.95], [0.55, -0.3], [0.75, -0.1], [1, 0]], rf: [[0, -0.2], [0.3, -0.5], [0.55, -0.1], [1, -0.2]], step: 0.8 },
  castSurge: { tx: [[0, 0], [0.4, -0.26], [0.58, 0.36], [0.8, 0.3], [1, 0]], ty: REST, la: [[0, 0], [0.3, -0.6], [0.45, -0.9], [0.58, -1.55], [0.8, -1.5], [1, 0]], lfk: [[0, -0.2], [0.4, -1.9], [0.58, -0.05], [0.8, -0.1], [1, -0.2]], lz: -0.12, ra: [[0, 0], [0.3, -0.6], [0.45, -0.9], [0.58, -1.55], [0.8, -1.5], [1, 0]], rf: [[0, -0.2], [0.4, -1.9], [0.58, -0.05], [0.8, -0.1], [1, -0.2]], rz: 0.12, step: 0 },
  castAncient: { tx: [[0, 0], [0.25, 0.1], [0.45, -0.14], [0.62, 0.3], [0.8, 0.26], [1, 0]], ty: REST, la: [[0, 0], [0.25, -1.2], [0.45, -1.3], [0.62, -1.55], [0.8, -1.5], [1, 0]], lfk: [[0, -0.2], [0.25, -1.1], [0.45, -0.2], [0.62, -0.05], [1, -0.2]], lzk: [[0, 0], [0.25, -0.7], [0.45, 0.95], [0.62, -0.08], [0.8, -0.08], [1, 0]], ra: [[0, 0], [0.25, -1.2], [0.45, -1.3], [0.62, -1.55], [0.8, -1.5], [1, 0]], rf: [[0, -0.2], [0.25, -1.1], [0.45, -0.2], [0.62, -0.05], [1, -0.2]], rzk: [[0, 0], [0.25, 0.7], [0.45, -0.95], [0.62, 0.08], [0.8, 0.08], [1, 0]], step: 0.6 },
  castLow: { tx: [[0, 0], [0.3, 0.3], [0.55, 0.62], [0.75, 0.55], [1, 0]], ty: [[0, 0], [0.3, -0.3], [0.55, 0.35], [1, 0]], la: [[0, 0], [0.3, 0.4], [0.75, 0.5], [1, 0]], lf: -0.5, lz: 0.2, ra: [[0, 0], [0.3, -1.0], [0.55, -0.45], [0.75, -0.75], [1, 0]], rf: [[0, -0.2], [0.3, -0.9], [0.55, -0.1], [1, -0.2]], rzk: [[0, 0], [0.3, -0.5], [0.55, 0.2], [1, 0]], step: 0.9 },
  castGod: { tx: [[0, 0], [0.35, -0.16], [0.7, -0.18], [1, 0]], ty: REST, la: [[0, 0], [0.35, -0.45], [0.7, -0.5], [1, 0]], lf: -0.6, lz: 0.25, ra: [[0, 0], [0.35, -2.9], [0.7, -2.95], [1, 0]], rf: [[0, -0.2], [0.35, -0.1], [0.7, -0.1], [1, -0.2]], rz: -0.1, step: 0, rise: 1 },
  castBook: { tx: [[0, 0], [0.4, -0.14], [0.7, 0.1], [1, 0]], ty: [[0, 0], [0.3, -0.3], [0.6, 0.3], [1, 0]], la: [[0, 0], [0.3, -2.3], [0.75, -2.4], [1, 0]], lf: -0.35, lz: 0.2, ra: [[0, 0], [0.3, -0.4], [0.6, -1.6], [0.8, -1.2], [1, 0]], rf: [[0, -0.2], [0.3, -0.7], [0.6, -0.15], [1, -0.2]], rzk: [[0, 0], [0.3, -0.9], [0.6, 0.3], [1, 0]], step: 0.2, rise: 1 },
  castVeil: { tx: [[0, 0], [0.4, 0.16], [0.7, 0.12], [1, 0]], ty: REST, la: [[0, 0], [0.4, -1.1], [0.7, -1.0], [1, 0]], lf: -1.6, lz: -0.5, ra: [[0, 0], [0.4, -1.1], [0.7, -1.0], [1, 0]], rf: [[0, -0.2], [0.4, -1.6], [0.7, -1.6], [1, -0.2]], rz: 0.5, step: 0 },
  castHeal: { tx: [[0, 0], [0.4, 0.12], [0.7, 0.14], [1, 0]], ty: REST, la: [[0, 0], [0.4, -1.05], [0.7, -1.15], [1, 0]], lf: -0.55, lz: -0.1, ra: [[0, 0], [0.4, -0.9], [0.7, -1.0], [1, 0]], rz: 0.1, rf: [[0, -0.2], [0.4, -0.7], [1, -0.2]], step: 0.2 },
};
// footwork of the older styles (animate.js upperBody)
const STEP = { swing: 0.8, thrust: 1.3, slam: 1, claw: 0.7, cast: 0.25, shoot: 0 };

const FROM_STYLE = { swing: 'slash', thrust: 'stab', slam: 'crush' };
const hash = (id, n) => (Math.imul((id | 0) + 1, 73856093) ^ Math.imul((n | 0) + 7, 19349663)) >>> 0;

/** the blows a rig may throw, in the order they are drawn from; null = only the stock one */
function variantSet(rig, cp) {
  const hold = rig.hold || 'none', sh = !!(rig.shield && rig.shield[0]), ride = !!rig.mount || !!rig.mounted || !!rig.seated || !(rig.legs && rig.legs.length);
  const w = !!(rig.weapon && rig.weapon[0]);
  if (cp.thrown && w && (hold === 'one' || hold === 'pole' || hold === 'two')) return [cp.thrown];
  if (cp.magic) return hold === 'staff' && w ? ['cast', 'castThrust', 'castSummon'] : hold === 'none' ? ['castChannel', 'castSummon', 'cast'] : null;
  if (rig.attack === 'shoot' || rig.attack === 'claw' || rig.attack === 'bite') return null;
  if (cp.cls === 'fist') return hold === 'none' && rig.attack === 'swing' ? ['punchR', 'punchL'] : null;
  if (!w) return null;
  // a body whose definition names no weapon (the carnival's troupe, the sculpted champions) is read from how it was built
  switch (cp.cls || FROM_STYLE[rig.attack]) {
    case 'slash':
      if (hold === 'one') return ride ? ['swing', 'cut'] : sh ? ['swing', 'cut', 'rise', 'swing', 'cut', 'bash'] : ['swing', 'cut', 'rise'];
      if (hold === 'two') return ['swing', 'sweep', 'slam'];
      if (hold === 'pole') return ride || sh ? null : ['swing', 'sweep'];
      return null;
    case 'stab':
      if (hold === 'one') return sh && !ride ? ['lunge', 'overstab', 'lunge', 'bash'] : ['lunge', 'lunge', 'overstab'];
      if (hold === 'pole') return ride ? null : sh ? ['thrust', 'overstab', 'thrust', 'bash'] : ['thrust', 'thrust', 'overstab'];
      return null;
    case 'crush':
      if (hold === 'one') return ride ? ['smash', 'hook'] : sh ? ['smash', 'hook', 'smash', 'bash'] : ['smash', 'hook', 'swing'];
      if (hold === 'two' || hold === 'pole') return ride ? null : ['slam', 'sweep', 'slam'];
      return null;
    default: return null;
  }
}
const CLASS_FIRST = { stab: ['lunge', 'thrust', 'overstab'], slash: ['cut', 'swing', 'sweep'], crush: ['smash', 'slam', 'hook'] };
const SPECIAL_BLOW = { spin: ['sweep', 'cut', 'hook', 'swing'], leap: ['slam', 'smash', 'swing'], flurry: ['lunge', 'thrust', 'cut', 'swing'] };

/**
 * The blow this rig is throwing: a key of XBODY / XMOVES, or the stock style it was built with.
 * cur is the per-call state of animate.js ({ fx, cp, ... }); the answer is kept on it for the rest of the call.
 */
export function variantOf(rig, cur, style) {
  if (cur.vr === rig) return cur.v;
  const fx = cur.fx, cp = cur.cp;
  let v = style;
  if (fx && cp) {
    let set = rig._vs;
    if (set === undefined) set = rig._vs = variantSet(rig, cp);
    const pickFrom = (list) => { for (const k of list) if (set && set.includes(k)) return k; return null; };
    if (fx.force) v = (set && set.includes(fx.force)) || XBODY[fx.force] ? fx.force : (CLASS_FIRST[fx.force] && pickFrom(CLASS_FIRST[fx.force])) || style;
    else if (fx.special) v = pickFrom(SPECIAL_BLOW[fx.special] || []) || (set ? set[0] : style);
    else if (set) v = set[hash(fx.id, fx.n) % set.length];
  }
  cur.vr = rig; cur.v = v;
  return v;
}

/** which special a fighter of this profile makes with what it carries; null if it has none */
export function specialFor(cp, id, n) {
  if (!cp || !cp.cls || cp.cls === 'fist' || cp.thrown || cp.magic) return null;
  if (hash(id, n) % 3 !== 0) return null;
  return cp.cls === 'stab' ? 'flurry' : cp.cls === 'crush' ? 'leap' : (hash(id, n) >> 4) % 2 ? 'spin' : 'leap';
}
/** a flurry replays the thrust three times: attack progress 0..1 -> where in the single blow the arm is */
const FLURRY = [[0, 0], [0.2, 0.55], [0.32, 0.3], [0.46, 0.55], [0.58, 0.3], [0.74, 0.56], [1, 1]];
export function specialAtk(kind, a) {
  if (kind !== 'flurry' || a < 0) return a;
  let i = 1;
  while (i < FLURRY.length - 1 && a > FLURRY[i][0]) i++;
  return lerp(FLURRY[i - 1][1], FLURRY[i][1], (a - FLURRY[i - 1][0]) / (FLURRY[i][0] - FLURRY[i - 1][0]));
}
/** how each unit's swings are offset and paced, so a rank does not strike as one man */
export function swingTiming(id) {
  const h = hash(id, 3);
  return { off: (h % 23) / 100, rate: 0.86 + ((h >> 8) % 27) / 100 };
}

// ------------------------------------------------------------------------------------------------
//  additive posing that takes itself back: whatever this layer adds is removed before the next frame's
//  family animator runs, so it never builds up on joints an animator leaves alone
// ------------------------------------------------------------------------------------------------
function rot(top, n, x, y, z) {
  if (!n) return;
  n.rotation.x += x; if (y) n.rotation.y += y; if (z) n.rotation.z += z;
  (top._u || (top._u = [])).push(n, x, y || 0, z || 0);
}
/** ease a joint's pitch toward an absolute angle by w */
function toX(top, n, target, w) { if (n && w > 0) rot(top, n, (target - n.rotation.x) * w, 0, 0); }
function shift(top, inner, x, y, z, ry) {
  const o = top._o || (top._o = [0, 0, 0, 0, 0]);
  inner.position.x += x; inner.position.y += y; inner.position.z += z; inner.rotation.y += ry;
  o[0] += x; o[1] += y; o[2] += z; o[3] += ry; o[4] = 1;
}
/** move the body along its facing for this frame only */
export function nudge(top, inner, z) { shift(top, inner, 0, 0, z, 0); }
/** take back what the layer added last frame (call before the family animator) */
export function undoLayer(top, inner) {
  const u = top._u;
  if (u && u.length) {
    for (let i = 0; i < u.length; i += 4) { const r = u[i].rotation; r.x -= u[i + 1]; if (u[i + 2]) r.y -= u[i + 2]; if (u[i + 3]) r.z -= u[i + 3]; }
    u.length = 0;
  }
  const o = top._o;
  if (o && o[4]) { inner.position.x -= o[0]; inner.position.y -= o[1]; inner.position.z -= o[2]; inner.rotation.y -= o[3]; o[0] = o[1] = o[2] = o[3] = o[4] = 0; }
}

// ------------------------------------------------------------------------------------------------
//  the layer
// ------------------------------------------------------------------------------------------------
const FOOT = [[0, 0], [0.36, -0.35], [0.56, 1], [0.76, 0.7], [1, 0]];
/** feet and hips going with a blow: back on the wind-up, on to the leading foot as it lands */
function footwork(top, inner, c, v, sc) {
  const X = XBODY[v], st = X ? X.step : STEP[v] ?? 0.6;
  if (!st) return;
  const w = keys(c.atk, FOOT) * st, f = w > 0 ? w : 0, bk = w < 0 ? -w : 0;
  const L = top.legs, S = top.shins || [];
  rot(top, L[0], -0.5 * f + 0.12 * bk, 0, 0); rot(top, S[0], 0.42 * f, 0, 0);
  rot(top, L[1], 0.4 * f - 0.18 * bk, 0, 0); rot(top, S[1], 0.12 * f + 0.34 * bk, 0, 0);
  shift(top, inner, 0, -(0.045 * f + 0.022 * bk) * sc, (0.13 * f - 0.05 * bk) * sc, 0);
}

/** a leader's flourish laid over the blow */
function special(top, inner, ub, c, kind, legs, sc) {
  const a = c.atk;
  if (kind === 'spin') {
    // the whole body turns once on the leading foot as the blade comes round
    const k = ease(clamp((a - 0.22) / 0.42));
    shift(top, inner, 0, 0, 0, -Math.PI * 2 * k);
    if (ub.torso) rot(top, ub.torso, 0.1 * bell(k), 0, 0);
    if (legs) { rot(top, top.legs[1], -0.5 * bell(k), 0, 0); rot(top, top.shins && top.shins[1], 0.9 * bell(k), 0, 0); }
  } else if (kind === 'leap') {
    // off the ground on the wind-up, knees tucked, down with the blow, landing in a crouch
    const air = bell((a - 0.14) / 0.44), land = bell((a - 0.56) / 0.3);
    shift(top, inner, 0, (0.34 * air - 0.07 * land) * sc, 0.16 * ease(clamp((a - 0.14) / 0.44)) * (1 - ease(clamp((a - 0.75) / 0.25))) * sc, 0);
    if (legs) {
      const L = top.legs, S = top.shins || [];
      rot(top, L[0], -0.85 * air - 0.45 * land, 0, 0); rot(top, S[0], 1.3 * air + 0.8 * land, 0, 0);
      rot(top, L[1], -0.35 * air - 0.3 * land, 0, 0); rot(top, S[1], 1.5 * air + 0.75 * land, 0, 0);
    }
    if (ub.torso) rot(top, ub.torso, -0.16 * air + 0.22 * land, 0, 0);
  } else if (kind === 'flurry' && ub.torso) {
    rot(top, ub.torso, 0, Math.sin(a * Math.PI * 6) * 0.08, 0);
  }
}

/** struck, or turning a blow */
function react(top, inner, ub, c, r, legs, sc) {
  const A = ub.arms || [], F = ub.forearms || [], T = ub.torso, H = ub.head, s = r.s || 1;
  const L = legs ? top.legs : null, S = legs ? top.shins || [] : null;
  switch (r.kind) {
    case 'flinch': case 'stagger': {
      // the blow lands at once and is ridden out; a heavy one drives him back a step
      const big = r.kind === 'stagger' ? 1 : 0, w = keys(r.k, [[0, 0], [0.14, 1], [0.4, 0.75], [1, 0]]), m = 0.55 + 0.6 * big;
      if (T) rot(top, T, -0.34 * w * m, 0.3 * s * w * m, 0.1 * s * w);
      if (H) rot(top, H, -0.3 * w * m, -0.2 * s * w, 0.12 * s * w);
      rot(top, A[0], -0.25 * w * m, 0, 0.35 * w * m); rot(top, A[1], -0.2 * w * m, 0, -0.35 * w * m);
      shift(top, inner, 0.05 * s * w * big * sc, -0.025 * w * sc, -(0.07 + 0.16 * big) * w * sc, 0);
      if (L) {
        rot(top, L[0], 0.1 * w, 0, 0); rot(top, S[0], 0.3 * w * m, 0, 0);
        rot(top, L[1], (0.12 + 0.3 * big) * w, 0, 0); rot(top, S[1], (0.25 + 0.2 * big) * w, 0, 0);
      }
      break;
    }
    case 'block': {
      // shield thrown up between him and the blow, the body tucked in behind it
      const w = keys(r.k, [[0, 0], [0.2, 1], [0.6, 1], [1, 0]]), jolt = bell((r.k - 0.2) / 0.25);
      rot(top, A[0], -(0.75 - 0.2 * jolt) * w, 0, -0.3 * w); rot(top, F[0], -0.25 * w, 0, 0);
      if (T) rot(top, T, 0.14 * w - 0.1 * jolt, -0.3 * w, 0);
      if (H) rot(top, H, 0.18 * w, 0.22 * w, 0);
      shift(top, inner, 0, -0.03 * w * sc, -(0.03 * w + 0.05 * jolt) * sc, 0);
      if (L) { rot(top, L[0], -0.22 * w, 0, 0); rot(top, S[0], 0.4 * w, 0, 0); rot(top, L[1], 0.18 * w, 0, 0); rot(top, S[1], 0.22 * w, 0, 0); }
      break;
    }
    case 'parry': {
      // weapon swept up and across to turn the blow aside
      const w = keys(r.k, [[0, 0], [0.22, 1], [0.5, 0.9], [1, 0]]), beat = bell((r.k - 0.18) / 0.22);
      rot(top, A[1], -(0.95 + 0.15 * beat) * w, 0, (0.5 - 0.25 * beat) * w); rot(top, F[1], -0.35 * w, 0, 0);
      if (ub.hands && ub.hands[1]) rot(top, ub.hands[1], 0, 0, -0.5 * w);
      if (T) rot(top, T, -0.08 * w, -0.24 * w + 0.2 * beat, 0);
      if (H) rot(top, H, 0, 0.16 * w, 0);
      shift(top, inner, 0, 0, -0.06 * w * sc, 0);
      if (L) { rot(top, L[1], 0.2 * w, 0, 0); rot(top, S[1], 0.18 * w, 0, 0); }
      break;
    }
    default: {
      // dodge: a quick step off the line, leaning away
      const w = keys(r.k, [[0, 0], [0.28, 1], [0.55, 1], [1, 0]]);
      shift(top, inner, 0.2 * s * w * sc, -0.04 * w * sc, -0.07 * w * sc, 0);
      if (T) rot(top, T, 0.12 * w, 0.2 * s * w, -0.3 * s * w);
      if (H) rot(top, H, 0, 0, 0.22 * s * w);
      rot(top, A[0], 0, 0, 0.3 * w); rot(top, A[1], 0, 0, -0.3 * w);
      if (L) { rot(top, L[0], -0.12 * w, 0, 0.26 * s * w); rot(top, L[1], -0.12 * w, 0, 0.26 * s * w); rot(top, S[0], 0.4 * w, 0, 0); rot(top, S[1], 0.4 * w, 0, 0); }
    }
  }
}

/** cheers, taunts, fear and work */
function emote(top, inner, ub, c, e, legs, sc) {
  const A = ub.arms || [], F = ub.forearms || [], Hn = ub.hands || [], T = ub.torso, H = ub.head;
  const shield = !!(ub.shield && ub.shield[0]), armed = !!(ub.weapon && ub.weapon[0]);
  const L = legs ? top.legs : null, S = legs ? top.shins || [] : null;
  const w = Math.min(1, e.k * 7, (1 - e.k) * 7), t = c.t, ph = c.phase || 0;
  if (w <= 0) return;
  switch (e.name) {
    case 'cheer': {
      // weapon and fist punched at the sky, again and again, with a hop
      const b = Math.sin(t * 10 + ph * 3), up = 0.5 + 0.5 * b;
      toX(top, A[1], -2.45 - 0.3 * up, w); toX(top, F[1], -0.35 - 0.35 * (1 - up), w);
      if (armed && Hn[1]) rot(top, Hn[1], 1.25 * w, 0, 0);
      if (!shield) { toX(top, A[0], -2.3 - 0.35 * (1 - up), w); toX(top, F[0], -0.5 - 0.4 * up, w); rot(top, A[0], 0, 0, 0.25 * w); } else rot(top, A[0], -0.5 * w * up, 0, 0.2 * w);
      rot(top, A[1], 0, 0, -0.22 * w);
      if (T) rot(top, T, -0.14 * w, 0, 0);
      if (H) rot(top, H, -0.28 * w, Math.sin(t * 2.3 + ph) * 0.25 * w, 0);
      if (L) { const hop = Math.max(0, b); shift(top, inner, 0, 0.07 * hop * w * sc, 0, 0); rot(top, S[0], 0.3 * (1 - hop) * w, 0, 0); rot(top, S[1], 0.3 * (1 - hop) * w, 0, 0); rot(top, L[0], -0.15 * (1 - hop) * w, 0, 0); rot(top, L[1], -0.15 * (1 - hop) * w, 0, 0); }
      break;
    }
    case 'taunt': {
      // leaning in to bawl at them: weapon beaten on the shield, or shaken at arm's length with the fist pumping
      const b = Math.sin(t * 13 + ph * 3), beat = Math.max(0, b);
      if (T) rot(top, T, 0.2 * w, Math.sin(t * 3.1 + ph) * 0.12 * w, 0);
      if (H) rot(top, H, -0.22 * w, 0, Math.sin(t * 6.5 + ph) * 0.07 * w);
      if (ub.jaw) rot(top, ub.jaw, 0.35 * w, 0, 0);
      if (shield) {
        rot(top, A[0], -0.25 * w, 0, -0.2 * w);
        rot(top, A[1], (-0.75 - 0.1 * beat) * w, 0, (0.45 + 0.2 * beat) * w); rot(top, F[1], -0.3 * w, 0, 0);
      } else {
        toX(top, A[1], -1.5 - 0.22 * beat, w); toX(top, F[1], -0.3, w);
        if (armed && Hn[1]) rot(top, Hn[1], 0.5 * w, 0, 0);
        toX(top, A[0], -0.9 - 0.5 * beat, w); toX(top, F[0], -1.6 + 0.5 * beat, w);
      }
      if (L) { rot(top, L[0], -0.3 * w, 0, 0); rot(top, S[0], 0.36 * w, 0, 0); rot(top, L[1], 0.22 * w, 0, 0); shift(top, inner, 0, -0.03 * w * sc, 0.06 * w * sc, 0); }
      break;
    }
    case 'fear': {
      // shrinking back from it: guard arm up before the face, weight on the back foot, shaking
      const sh = Math.sin(t * 38 + ph) * 0.02 * w;
      if (T) rot(top, T, -0.24 * w + sh, 0.22 * w, sh);
      if (H) rot(top, H, 0.12 * w, -0.45 * w + Math.sin(t * 5 + ph) * 0.2 * w, 0);
      toX(top, A[0], -1.45, w); toX(top, F[0], -1.5, w); rot(top, A[0], 0, 0, -0.25 * w);
      rot(top, A[1], -0.3 * w, 0, -0.25 * w);
      shift(top, inner, 0, -0.05 * w * sc, -0.12 * w * sc, 0);
      if (L) { rot(top, L[0], -0.3 * w, 0, 0); rot(top, S[0], 0.3 * w, 0, 0); rot(top, L[1], 0.2 * w, 0, 0); rot(top, S[1], 0.5 * w, 0, 0); }
      break;
    }
    case 'hammer': {
      // bent to the work, the hammer rising and falling
      const cyc = (t * 2.4 + ph) % 1, sw = keys(cyc, [[0, 0], [0.45, 1], [0.6, 0], [1, 0]]);
      if (T) rot(top, T, (0.42 - 0.12 * sw) * w, 0.12 * sw * w, 0);
      if (H) rot(top, H, 0.25 * w, 0, 0);
      toX(top, A[1], -0.95 - 1.15 * sw, w); toX(top, F[1], -0.75 - 0.55 * sw, w);
      toX(top, A[0], -0.95, w); toX(top, F[0], -0.6, w); rot(top, A[0], 0, 0, -0.2 * w);
      if (L) { rot(top, L[0], -0.3 * w, 0, 0); rot(top, S[0], 0.5 * w, 0, 0); rot(top, L[1], 0.1 * w, 0, 0); rot(top, S[1], 0.3 * w, 0, 0); shift(top, inner, 0, -0.045 * w * sc, 0, 0); }
      break;
    }
    case 'saw': {
      // one hand steadying the timber, the other driving the saw out and back from the shoulder
      const sw = Math.sin(t * 9 + ph);
      if (T) rot(top, T, 0.5 * w, (0.1 + 0.1 * sw) * w, 0);
      if (H) rot(top, H, 0.2 * w, 0, 0);
      toX(top, A[1], -0.75 - 0.4 * sw, w); toX(top, F[1], -1.15 + 0.5 * sw, w);
      toX(top, A[0], -1.1, w); toX(top, F[0], -0.35, w); rot(top, A[0], 0, 0, -0.25 * w);
      if (L) { rot(top, L[0], -0.45 * w, 0, 0); rot(top, S[0], 0.6 * w, 0, 0); rot(top, L[1], 0.25 * w, 0, 0); rot(top, S[1], 0.2 * w, 0, 0); shift(top, inner, 0, -0.05 * w * sc, 0, 0); }
      break;
    }
    case 'bandage': {
      // down on one knee beside the hurt man, both hands winding the dressing
      const wind = t * 7 + ph, kn = L ? w : 0;
      if (L) {
        rot(top, L[0], -1.35 * kn, 0, 0); rot(top, S[0], 1.45 * kn, 0, 0);
        rot(top, L[1], 0.12 * kn, 0, 0); rot(top, S[1], 1.5 * kn, 0, 0);
        shift(top, inner, 0, -0.27 * kn * sc * (ub.build || 1), 0, 0);
      }
      if (T) rot(top, T, (L ? 0.4 : 0.55) * w, 0, 0);
      if (H) rot(top, H, 0.3 * w, 0, 0);
      toX(top, A[0], -0.95 + Math.sin(wind) * 0.12, w); toX(top, F[0], -0.75 + Math.cos(wind) * 0.2, w); rot(top, A[0], 0, 0, -0.22 * w);
      toX(top, A[1], -0.85 - Math.sin(wind) * 0.12, w); toX(top, F[1], -0.85 - Math.cos(wind) * 0.2, w); rot(top, A[1], 0, 0, 0.22 * w);
      break;
    }
    case 'heal': {
      // the healer's gesture: an open hand held out over the hurt, the other raised in blessing
      const br = Math.sin(t * 3 + ph) * 0.06;
      if (T) rot(top, T, 0.14 * w, 0, 0);
      if (H) rot(top, H, 0.16 * w, 0, 0);
      toX(top, A[0], -1.2 + br, w); toX(top, F[0], -0.3, w); rot(top, A[0], 0, 0, -0.12 * w);
      if (armed) rot(top, A[1], -0.5 * w, 0, -0.1 * w); else { toX(top, A[1], -1.9 - br, w); toX(top, F[1], -0.9, w); }
      break;
    }
    case 'haul': {
      // a crate on the shoulders, both hands up to it, bowed a little under the weight
      toX(top, A[0], -2.75, w); toX(top, F[0], -0.75, w); rot(top, A[0], 0, 0, 0.12 * w);
      toX(top, A[1], -2.75, w); toX(top, F[1], -0.75, w); rot(top, A[1], 0, 0, -0.12 * w);
      if (T) rot(top, T, 0.12 * w, 0, 0);
      if (H) rot(top, H, 0.12 * w, 0, 0);
      break;
    }
    default:
  }
}

/** small signs of life while standing: one every few seconds, each unit on its own beat */
function fidget(top, inner, ub, c, legs, sc, force) {
  const period = 6.5, slot = c.t / period + (c.phase || 0) * 0.37, n = Math.floor(slot), fr = slot - n;
  if (fr > 0.3 && force === undefined) return;
  const k = force === undefined ? fr / 0.3 : 0.5, w = Math.sin(k * Math.PI), kind = force === undefined ? hash(n, Math.round((c.phase || 0) * 100)) % 5 : force;
  const A = ub.arms || [], F = ub.forearms || [], T = ub.torso, H = ub.head;
  switch (kind) {
    case 0: // shifts his weight to the other foot
      if (T) rot(top, T, 0, 0, -0.07 * w);
      if (legs) { shift(top, inner, 0.035 * w * sc, -0.012 * w * sc, 0, 0); rot(top, top.legs[0], -0.1 * w, 0, 0); rot(top, top.shins && top.shins[0], 0.24 * w, 0, 0); rot(top, top.legs[1], 0, 0, 0.06 * w); }
      break;
    case 1: // looks round, one way then the other
      if (H) rot(top, H, 0.04 * w, Math.sin(k * Math.PI * 2) * 0.75, 0);
      if (T) rot(top, T, 0, Math.sin(k * Math.PI * 2) * 0.16, 0);
      break;
    case 2: // settles his grip: the weapon hand comes up, he glances down at it
      rot(top, A[1], -0.3 * w, 0, 0); rot(top, F[1], -0.3 * w + Math.sin(k * Math.PI * 6) * 0.06 * w, 0, 0);
      if (H) rot(top, H, 0.22 * w, -0.3 * w, 0);
      break;
    case 3: // rolls the shoulders and stretches his back
      if (T) rot(top, T, -0.16 * w, 0, 0);
      if (H) rot(top, H, -0.24 * w, 0, 0);
      rot(top, A[0], 0.25 * w, 0, 0.3 * w); rot(top, A[1], 0.2 * w, 0, -0.3 * w);
      break;
    default: // rocks on his heels
      if (legs) shift(top, inner, 0, Math.abs(Math.sin(k * Math.PI * 2)) * 0.02 * sc, 0, 0);
      if (H) rot(top, H, -0.06 * w, 0, 0);
  }
}

/**
 * The newer ways of falling, for bodies that fall backward by default (two-legged ones). Called with the family's
 * own fall already posed; returns true if it took the style. e = eased fall 0..1.
 */
export function deathStyle(top, inner, c, d, rx) {
  const s = d.seed | 0, sg = s & 1 ? 1 : -1, f = Math.min(1, c.dead * 2), sc = inner.scale.y || 1;
  const L = top.legs || [], S = top.shins || [], A = top.arms || [], F = top.forearms || [], T = top.torso, H = top.head;
  if (d.style === 'spin') {
    // the blow spins him on his heel before his legs go: right round to drop on his back, or half round on to his face
    const tw = ease(Math.min(1, f * 1.7)), drop = ease(clamp((f - 0.3) / 0.7));
    shift(top, inner, 0, 0, 0, sg * (s & 2 ? 2 : 1) * Math.PI * tw);
    inner.rotation.x = -drop * Math.PI / 2;
    const up = Math.sin(Math.min(1, f * 1.7) * Math.PI);
    rot(top, A[0], 0, 0, 0.5 * up); rot(top, A[1], 0, 0, -0.5 * up);
    rot(top, L[1], -0.35 * up, 0, 0);
    return true;
  }
  if (d.style === 'crumple') {
    // the knees go and he folds straight down, then tips over on his side with his legs still drawn up
    const k1 = ease(Math.min(1, f * 2.4)), k2 = ease(clamp((f - 0.42) / 0.58)), fold = k1 * (1 - 0.45 * k2);
    inner.rotation.x = 0; inner.rotation.z = sg * k2 * Math.PI / 2 * 0.97;
    for (let i = 0; i < 2; i++) { rot(top, L[i], -(0.9 + 0.15 * i) * fold, 0, 0); rot(top, S[i], (1.75 - 0.2 * i) * fold, 0, 0); }
    rot(top, T, 0.5 * fold, 0, 0);
    rot(top, H, 0.35 * fold, 0, 0);
    // the arm that ends uppermost folds down across the chest instead of standing up from the body
    rot(top, sg > 0 ? A[0] : A[1], 0, 0, -sg * 0.75 * k2);
    shift(top, inner, 0, -0.3 * k1 * (1 - k2) * sc * (top.build || 1), 0, 0);
    return true;
  }
  if (d.style === 'clutch') {
    // both hands go to the wound; he sways a moment, then pitches on his face with his arms under him
    const hold = ease(Math.min(1, f * 4)), k2 = ease(clamp((f - 0.5) / 0.5)), keep = hold * (1 - 0.75 * k2);
    inner.rotation.x = Math.abs(rx) > 1e-6 ? k2 * Math.PI / 2 * 0.97 : 0;
    rot(top, A[0], -0.75 * keep, 0, -0.55 * keep); rot(top, A[1], -0.75 * keep, 0, 0.55 * keep);
    rot(top, F[0], -1.5 * keep, 0, 0); rot(top, F[1], -1.5 * keep, 0, 0);
    const sway = hold * (1 - k2);
    rot(top, T, 0.36 * sway, 0, Math.sin(f * 9) * 0.07 * sway);
    rot(top, H, 0.4 * hold, 0, 0);
    for (let i = 0; i < 2; i++) { rot(top, L[i], -0.3 * sway, 0, 0); rot(top, S[i], 0.7 * sway, 0, 0); }
    shift(top, inner, 0, -0.07 * sway * sc, 0, 0);
    return true;
  }
  return false;
}
export const DEATH_STYLES = ['back', 'front', 'side', 'kneel', 'blast', 'spin', 'crumple', 'clutch'];

/**
 * Everything laid over a living rig after its family animator has run.
 * top: the model's rig; ub: the rig whose arms, trunk and head the stock upper body posed this call (the same rig,
 * a rider on it, or null); legs: true when the stock two-legged walk posed top.legs this call.
 */
export function layer(top, inner, c, cur) {
  const fx = cur.fx, ub = cur.ub, legs = cur.bp === top && !c.flying && !!top.legs && top.legs.length >= 2;
  if (!ub) return;
  const sc = inner.scale.y || 1, standing = !c.moving && !c.flying;
  const far = !!fx.far;
  if (c.atk >= 0) {
    if (legs && standing && !far) footwork(top, inner, c, cur.v ?? top.attack, sc);
    if (fx.special) special(top, inner, ub, c, fx.special, legs && standing, sc);
  }
  const r = fx.react;
  if (r && !fx.duel) react(top, inner, ub, c, r, legs && standing, sc);
  const e = fx.emote;
  if (e && c.atk < 0 && !(r && r.kind !== 'flinch')) emote(top, inner, ub, c, e, legs && standing, sc);
  else if (fx.fidget !== undefined) fidget(top, inner, ub, c, legs, sc, fx.fidget);
  else if (!far && standing && c.atk < 0 && !r && !e && fx.idle !== false && !(fx.re >= 0)) fidget(top, inner, ub, c, legs, sc);
}
