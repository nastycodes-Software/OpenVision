/** The rules of a configurator. The server checks orders by the same ones (`plugin/app/Configurator.php`), and `tests/configurator.json` checks both. */
import type { Configurator, Option, Selection, Shop, Step } from './types';

export interface Offer { step: Step; options: Option[]; picked: Option[]; missing: boolean }

/** The steps that apply, what they offer, and what of the selection is possible in them. */
export function evaluate(configurator: Configurator, selection: Selection): { offers: Offer[]; selection: Selection; extra: number; complete: boolean } {
  const chosen = new Set<string>();
  const allowed = (only: string[]) => only.length === 0 || only.some((id) => chosen.has(id));
  const offers: Offer[] = [];
  for (const step of configurator.steps) {
    // A choice within a step does not change what else the step offers.
    const options = allowed(step.only) ? step.options.filter((option) => allowed(option.only)) : [];
    if (options.length === 0) continue;
    const all = options.filter(({ id }) => selection[step.id]?.includes(id));
    const picked = step.multiple ? all : all.slice(0, 1);
    for (const { id } of picked) chosen.add(id);
    offers.push({ step, options, picked, missing: step.required && picked.length === 0 });
  }
  const filled = offers.filter(({ picked }) => picked.length > 0);
  return {
    offers,
    selection: Object.fromEntries(filled.map(({ step, picked }) => [step.id, picked.map(({ id }) => id)])),
    extra: filled.flatMap(({ picked }) => picked).reduce((sum, { price }) => sum + price, 0),
    complete: offers.every(({ missing }) => !missing),
  };
}

export const preselected = (configurator: Configurator): Selection =>
  Object.fromEntries(configurator.steps.map((step) => [step.id, step.options.filter(({ selected }) => selected).map(({ id }) => id)]));

/** A price as the shop shows it, with or without tax. */
export function money(amount: number, { factor, format }: Shop, signed = false): string {
  const power = 10 ** format.decimals;
  const value = Math.round((amount * factor + Number.EPSILON * Math.sign(amount)) * power) / power;
  const [whole, fraction] = Math.abs(value).toFixed(format.decimals).split('.') as [string, string | undefined];
  const digits = whole.replace(/\B(?=(\d{3})+$)/g, format.thousand) + (fraction ? format.decimal + fraction : '');
  const sign = value < 0 ? '−' : signed ? '+' : '';
  return sign + format.pattern.replace('%1$s', () => format.symbol).replace('%2$s', () => digits);
}
