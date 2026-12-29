// CURL KINGDOM catalog: every number in the pitch is generated here and playable.
// 32 arenas x 4 sheets = 128 sheets, 96 stone skins, 48 rival captains, daily ice.

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ARENA_A = ['Aurora', 'Peppermint', 'Sunbeam', 'Coral', 'Velvet', 'Honey', 'Prism', 'Lagoon',
  'Ember', 'Frosting', 'Meadow', 'Carnival', 'Opal', 'Sorbet', 'Thunder', 'Willow',
  'Bubble', 'Garnet', 'Zephyr', 'Marshmallow', 'Citrine', 'Harbour', 'Confetti', 'Glacier',
  'Tangerine', 'Moonlit', 'Saffron', 'Pistachio', 'Ribbon', 'Cobalt', 'Apricot', 'Starlight'];
const ARENA_B = ['Bowl', 'Kingdom', 'Lagoon', 'Crown', 'Garden', 'Harbour', 'Palace', 'Meadow',
  'Atoll', 'Terrace', 'Summit', 'Grotto', 'Pavilion', 'Cove', 'Throne', 'Orchard',
  'Bazaar', 'Lighthouse', 'Carousel', 'Fjord', 'Canopy', 'Mirage', 'Quarry', 'Ballroom',
  'Tidepool', 'Observatory', 'Market', 'Waterfall', 'Citadel', 'Boardwalk', 'Sanctum', 'Playground'];
const PALETTES = [
  ['#7fe7ff', '#e8fbff', '#ff5d8f', '#ffd166'], ['#8affd1', '#eafff5', '#ff7b54', '#4d96ff'],
  ['#ffe29a', '#fff8e6', '#ef476f', '#06d6a0'], ['#b8c0ff', '#f2f3ff', '#ff8fab', '#ffd60a'],
  ['#a0f0ff', '#ffffff', '#f15bb5', '#00bbf9'], ['#caffbf', '#f7fff0', '#ffadad', '#4361ee'],
  ['#ffd6a5', '#fff6ea', '#9b5de5', '#00f5d4'], ['#9bf6ff', '#f0feff', '#ff70a6', '#ff9770'],
];
const WEATHER = ['Glass Ice', 'Powder Snow', 'Sea Breeze', 'Sun Glare', 'Pebble Frost', 'Warm Melt', 'Aurora Night', 'Confetti Fall'];
const SHEET_NAMES = ['Dawn Sheet', 'Noon Sheet', 'Dusk Sheet', 'Midnight Sheet'];

export const ARENAS = ARENA_A.map((a, i) => {
  const r = rng(hashSeed('arena' + i));
  return {
    id: i, name: `${a} ${ARENA_B[i]}`, palette: PALETTES[i % PALETTES.length],
    weather: WEATHER[i % WEATHER.length],
    friction: 0.86 + r() * 0.22, curl: 0.6 + r() * 0.9, melt: Math.floor(r() * 3),
    islands: 3 + Math.floor(r() * 4), blurb: `${WEATHER[i % WEATHER.length]} · ${2 + Math.floor(r() * 4)} seed islands`,
  };
});

export const SHEETS = [];
for (const arena of ARENAS) {
  for (let s = 0; s < 4; s++) {
    const id = arena.id * 4 + s;
    const r = rng(hashSeed('sheet' + id));
    const islands = [], melts = [];
    const nIsl = arena.islands + (s === 3 ? 2 : 0);
    for (let k = 0; k < nIsl; k++) islands.push({ x: 0.34 + r() * 0.42, y: 0.14 + r() * 0.72, rad: 16 + r() * 26 });
    for (let k = 0; k < arena.melt + (s === 2 ? 1 : 0); k++) melts.push({ x: 0.55 + r() * 0.38, y: 0.12 + r() * 0.76, rad: 22 + r() * 22 });
    SHEETS.push({
      id, arenaId: arena.id, name: `${arena.name} — ${SHEET_NAMES[s]}`,
      friction: arena.friction * (0.94 + r() * 0.12), curl: arena.curl * (0.9 + r() * 0.25),
      wind: (r() - 0.5) * 14, islands, melts,
      captainId: (id * 7 + 3) % 48, par: 2 + Math.floor(r() * 3),
    });
  }
}

const SKIN_COLORS = ['Ruby', 'Sapphire', 'Emerald', 'Amber', 'Violet', 'Coral', 'Mint', 'Gold', 'Rose', 'Sky', 'Lime', 'Pearl'];
const SKIN_PATTERNS = ['Swirl', 'Star', 'Stripes', 'Dots', 'Crown', 'Wave', 'Bolt', 'Flower'];
const SKIN_HEX = ['#ef476f', '#4361ee', '#06d6a0', '#ffb703', '#9b5de5', '#ff7b54', '#2ec4b6', '#f4c542', '#ff8fab', '#4cc9f0', '#8ac926', '#f1fa8c'];
export const SKINS = [];
SKIN_PATTERNS.forEach((pat, p) => SKIN_COLORS.forEach((col, c) => {
  SKINS.push({ id: p * 12 + c, name: `${col} ${pat}`, color: SKIN_HEX[c], pattern: pat });
}));

const CAP_FIRST = ['Mira', 'Kaito', 'Sofia', 'Bjorn', 'Priya', 'Lars', 'Nia', 'Tomas', 'Yuki', 'Freya', 'Omar', 'Ines',
  'Ravi', 'Anya', 'Felix', 'Maja', 'Kenji', 'Lena', 'Hugo', 'Sana', 'Elif', 'Noah', 'Iris', 'Pavel'];
const CAP_TITLE = ['the Glacier', 'Brush Queen', 'the Comet', 'Ice Fox', 'the Metronome', 'Melt Dodger',
  'the Lighthouse', 'Curl Whisperer', 'the Avalanche', 'Island Builder', 'the Sniper', 'Hammer Saint',
  'the Cartographer', 'Frost Dancer', 'the Banker', 'Silent Sweep', 'the Gardener', 'Storm Caller',
  'the Architect', 'Pebble Poet', 'the Surgeon', 'Aurora Child', 'the Ferryman', 'Last Stone'];
const TRAITS = ['Draws to the button', 'Loves the takeout', 'Sweeps like a storm', 'Guards the house',
  'Banks off islands', 'Never blinks', 'Freezes big islands', 'Hunts the melt edge'];
export const CAPTAINS = CAP_FIRST.concat(CAP_FIRST).map((first, i) => {
  const r = rng(hashSeed('captain' + i));
  return {
    id: i, name: `${first} ${CAP_TITLE[i % 24]}${i >= 24 ? ' II' : ''}`,
    trait: TRAITS[i % TRAITS.length], skill: 0.45 + r() * 0.5,
    color: SKIN_HEX[(i * 5 + 2) % 12], skinId: (i * 11 + 5) % 96,
  };
});

export function dailySheet(date = new Date()) {
  const key = `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
  return SHEETS[hashSeed('daily' + key) % SHEETS.length];
}
export const COUNTS = { sheets: SHEETS.length, arenas: ARENAS.length, skins: SKINS.length, captains: CAPTAINS.length };
