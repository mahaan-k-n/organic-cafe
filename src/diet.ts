// The dietary passport a guest sets once on the phone. It travels with every order as structured data,
// so the kitchen ticket can show it as a banner instead of relying on a free-text note.
import { bad } from './http.ts';

export type Diet = {
  vegan?: true; dairyFree?: true; glutenFree?: true; nutFree?: true; eggFree?: true; noOnionGarlic?: true;
  milk?: 'cow' | 'oat' | 'almond'; spice?: 'mild' | 'medium' | 'hot';
};
const FLAGS = ['vegan', 'dairyFree', 'glutenFree', 'nutFree', 'eggFree', 'noOnionGarlic'] as const;
const MILK = ['cow', 'oat', 'almond'] as const, SPICE = ['mild', 'medium', 'hot'] as const;

/** Accepts only the known keys and values; anything else is refused rather than silently kept. */
export function cleanDiet(raw: unknown): Diet {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw bad('invalid', 'diet must be an object');
  const r = raw as Record<string, unknown>, out: Diet = {};
  for (const k of Object.keys(r)) if (![...FLAGS, 'milk', 'spice'].includes(k)) throw bad('invalid', `Unknown diet setting: ${k}`);
  for (const f of FLAGS) { if (r[f] === true) out[f] = true; else if (r[f] !== undefined && r[f] !== false) throw bad('invalid', `${f} must be true or false`); }
  if (r.milk !== undefined) { if (!MILK.includes(r.milk as never)) throw bad('invalid', 'milk must be cow, oat or almond'); if (r.milk !== 'cow') out.milk = r.milk as Diet['milk']; }
  if (r.spice !== undefined) { if (!SPICE.includes(r.spice as never)) throw bad('invalid', 'spice must be mild, medium or hot'); out.spice = r.spice as Diet['spice']; }
  return out;
}

/** What the kitchen ticket shows, most important first. */
export function dietBanner(d: Diet): string[] {
  const out: string[] = [];
  if (d.vegan) out.push('VEGAN'); else if (d.dairyFree) out.push('NO DAIRY');
  if (d.eggFree && !d.vegan) out.push('NO EGG');
  if (d.glutenFree) out.push('GLUTEN-FREE');
  if (d.nutFree) out.push('NO NUTS / SESAME / SOY');
  if (d.noOnionGarlic) out.push('NO ONION / GARLIC');
  if (d.milk) out.push(d.milk.toUpperCase() + ' MILK');
  if (d.spice) out.push({ mild: 'MILD', medium: 'MEDIUM SPICE', hot: 'INDIAN HOT' }[d.spice]);
  return out;
}
