import { CITIES } from './cities';

// Levels: 15 per city, getting harder. Level 1 of the first city has the tutorial.
//
// Difficulty is one number, d = city order * 0.6 + level number. Everything below grows with d:
//  - customers arrive faster and wait less (until a floor),
//  - from d >= 6 the grill runs hot (food cooks AND burns faster),
//  - from d >= 8 some customers are VIPs (pay double, wait less),
//  - some levels have a rush hour at the end (customers come faster).

export interface LevelDef {
  id: string;
  city: string;
  n: number;              // 1..PER_CITY inside the city
  index: number;          // global index
  duration: number;       // seconds
  target: number;         // coins for 1 star
  sauces: ('k' | 'm')[];  // sauces that can appear in orders
  soda: boolean;
  spawnEvery: number;     // seconds between customers
  patience: number;       // seconds a customer waits
  maxCustomers: number;   // spots at the counter (1-3)
  heat: number;           // cook speed multiplier of the grill (1 = normal)
  vip: number;            // chance that a customer is a VIP (pays double, waits less)
  rush: boolean;          // rush hour during the last part of the level
  tags: ('vip' | 'rush' | 'heat')[];
}

export const PER_CITY = 15;
/** a city opens when the player earned a star in this level of the previous city */
export const OPEN_AT = 10;
/** fraction of the level that is rush hour, and how much faster customers come */
export const RUSH_PART = 0.35;
export const RUSH_SPEED = 0.65;

function makeLevels(): LevelDef[] {
  const out: LevelDef[] = [];
  CITIES.forEach((city, ci) => {
    for (let n = 1; n <= PER_CITY; n++) {
      const d = ci * 0.6 + n;          // overall difficulty
      const first = ci === 0;
      const sauces: ('k' | 'm')[] = first && n === 1 ? ['k'] : ['k', 'm'];
      const soda = !(first && n < 3) && !(ci > 0 && n === 1);
      const maxCustomers = first && n === 1 ? 2 : 3;
      const duration = n <= 10 ? 75 + n * 4 : 115 + (n - 10) * 4;
      const spawnEvery = Math.max(3.2, 8 - d * 0.4);
      const patience = Math.max(14, 32 - d * 1.1);
      const heat = d < 6 ? 1 : Math.min(1.45, 1 + (d - 6) * 0.03);
      const vip = d < 8 ? 0 : Math.min(0.3, 0.06 + (d - 8) * 0.02);
      const rush = n >= 5 && (n % 5 === 0 || n % 3 === 0);
      const tags: LevelDef['tags'] = [];
      if (vip > 0) tags.push('vip');
      if (rush) tags.push('rush');
      if (heat >= 1.1) tags.push('heat');
      // money a good player can make: roughly one order every spawnEvery seconds
      const every = spawnEvery * (rush ? 1 - RUSH_PART * (1 - RUSH_SPEED) : 1);
      const perOrder = 6.5 + (soda ? 1.6 : 0) + vip * 8;
      const target = Math.round((duration / every) * perOrder * 0.62 / 5) * 5;
      out.push({ id: `${city.id}-${n}`, city: city.id, n, index: out.length, duration, target, sauces, soda, spawnEvery, patience, maxCustomers, heat, vip, rush, tags });
    }
  });
  return out;
}

export const LEVELS = makeLevels();

export const PRICE = { dog: 5, sauce: 1, soda: 3, perfect: 1 };

export function starsFor(def: LevelDef, money: number) {
  if (money >= def.target * 1.6) return 3;
  if (money >= def.target * 1.3) return 2;
  if (money >= def.target) return 1;
  return 0;
}
