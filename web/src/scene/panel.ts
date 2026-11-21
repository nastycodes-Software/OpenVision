/** The configurator beside the scene: one step at a time, its price always in view, and a summary at the end. */
import { evaluate, money, type Offer } from './configurator';
import type { Translate } from './text';
import type { SceneData, Selection } from './types';

type Child = Node | string | null | false | undefined;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string | boolean | EventListener> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (typeof value === 'function') element.addEventListener(name.slice(2), value);
    else if (value !== false) element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.filter((child): child is Node | string => child !== null && child !== undefined && child !== false));
  return element;
}

export interface PanelHooks {
  onChange: (selection: Selection) => void;
  /** Another step is shown, or with null the summary. */
  onStep: (offer: Offer | null) => void;
  /** In the editor: nothing is ordered, and this button creates a product. */
  create?: { label: string; run: (selection: Selection) => void };
}

export function panel(root: HTMLElement, data: SceneData, initial: Selection, t: Translate, hooks: PanelHooks) {
  const { configurator } = data.content;
  const { shop } = data;
  let selection = evaluate(configurator, initial).selection;
  let at = 0;
  let complain = false;

  const total = (extra: number) => Math.max(0, shop!.base + extra);
  const surcharge = (amount: number) => amount === 0 ? t('included') : money(amount, shop!, true);
  const price = (extra: number) => money(total(extra), shop!);
  const picture = (id: number) => data.assets.find((asset) => asset.id === id)?.url;

  function change(next: Selection) {
    selection = evaluate(configurator, next).selection;
    complain = false;
    hooks.onChange(selection);
    draw();
  }

  function go(to: number) {
    const { offers } = evaluate(configurator, selection);
    // Nobody passes a step that needs a choice.
    const gap = offers.findIndex(({ missing }) => missing);
    const next = gap >= 0 && to > gap ? gap : Math.min(to, offers.length);
    complain = next < to && gap >= 0;
    at = next;
    draw();
    hooks.onStep(offers[at] ?? null);
    const target = root.querySelector<HTMLElement>(complain ? '[role=alert]' : 'h3');
    target?.focus({ preventScroll: true });
    root.querySelector('.scroll')?.scrollTo(0, 0);
    // Below the scene the panel is as long as its options, so the next step may begin out of sight.
    target?.scrollIntoView({ block: 'nearest' });
  }

  function options({ step, options: offered, picked, missing }: Offer) {
    const choose = (id: string | null, on: boolean) => {
      const now = selection[step.id] ?? [];
      change({ ...selection, [step.id]: id === null ? [] : !step.multiple ? [id] : on ? [...now, id] : now.filter((other) => other !== id) });
    };
    const input = (id: string | null, checked: boolean) => el('input', {
      type: step.multiple ? 'checkbox' : 'radio', name: `step-${step.id}`, checked, 'data-key': id ?? 'none',
      onchange: (event) => choose(id, (event.target as HTMLInputElement).checked),
    });
    return el('fieldset', { 'aria-describedby': 'hint' },
      el('legend', { class: 'sr' }, step.title),
      ...offered.map((option) => {
        const image = picture(option.image);
        const swatch = image ? el('img', { src: image, alt: '', class: 'swatch' }) : option.color ? el('i', { class: 'swatch' }) : null;
        // A style attribute would need permission from strict security policies; a property does not.
        if (swatch && !image) swatch.style.background = option.color;
        return el('label', { class: 'option' }, input(option.id, picked.includes(option)), swatch,
          el('span', { class: 'words' }, el('b', {}, option.label), option.text && el('small', {}, option.text)),
          shop && el('span', { class: 'price' }, surcharge(option.price)));
      }),
      !step.multiple && !step.required && el('label', { class: 'option' }, input(null, picked.length === 0), el('span', { class: 'words' }, el('b', {}, t('No selection')))),
      complain && missing && el('p', { role: 'alert', class: 'alert', tabindex: '-1' }, t('Please choose an option.')));
  }

  function summary(offers: Offer[], extra: number) {
    const lines = offers.filter(({ picked }) => picked.length > 0);
    return el('div', { class: 'summary' },
      el('dl', {},
        shop && shop.base > 0 && el('div', {}, el('dt', {}, t('Base price')), el('dd', { class: 'price' }, money(shop.base, shop))),
        ...lines.map((offer) => el('div', {},
          el('dt', {}, offer.step.title, ' ', el('button', { type: 'button', class: 'link', 'aria-label': `${t('Change')}: ${offer.step.title}`, onclick: () => go(offers.indexOf(offer)) }, t('Change'))),
          el('dd', {}, el('span', {}, offer.picked.map(({ label }) => label).join(', ')), shop && el('span', { class: 'price' }, surcharge(offer.picked.reduce((sum, option) => sum + option.price, 0))))))),
      configurator.note && el('p', { class: 'text' }, configurator.note),
      ...finish(lines, extra));
  }

  function finish(lines: Offer[], extra: number): Child[] {
    const result: Child[] = [];
    if (shop?.product) {
      const field = (name: string, value: string) => el('input', { type: 'hidden', name, value });
      result.push(shop.product.available || hooks.create
        // The form of WooCommerce itself, which works on cached pages too. The server calculates the price again.
        ? el('form', { method: 'post', action: shop.cart, onsubmit: (event) => { if (hooks.create) event.preventDefault(); } },
          field('add-to-cart', String(shop.product.id)), field('openvision', JSON.stringify(selection)),
          el('button', { class: 'button wide' }, configurator.button || t('Add to cart')))
        : el('p', { class: 'alert' }, t('This product is not available at the moment.')));
    } else if (configurator.url) {
      const text = [data.title, ...lines.map(({ step, picked }) => `${step.title}: ${picked.map(({ label }) => label).join(', ')}`), ...(shop ? [`${t('Total')}: ${price(extra)}`] : [])].join('\n');
      result.push(el('a', { class: 'button wide', href: withText(configurator.url, data.title, text) }, configurator.button || t('Continue with this configuration')));
    }
    if (hooks.create && shop) result.push(el('button', { type: 'button', class: 'button wide quiet', onclick: () => hooks.create!.run(selection) }, hooks.create.label));
    return result;
  }

  function draw() {
    const { offers, extra } = evaluate(configurator, selection);
    at = Math.min(at, offers.length);
    const offer = offers[at];
    const active = root.contains((root.getRootNode() as ShadowRoot).activeElement) ? (root.getRootNode() as ShadowRoot).activeElement : null;
    const key = active?.getAttribute('data-key');
    const scrolled = root.querySelector('.scroll')?.scrollTop ?? 0;

    root.replaceChildren(
      el('header', {},
        el('h2', {}, data.title),
        el('ol', { 'aria-label': t('Steps') }, ...[...offers.map(({ step }) => step.title), t('Summary')].map((title, index) => el('li', {},
          el('button', { type: 'button', title, 'aria-label': `${index + 1}. ${title}`, 'data-key': `step-${index}`, ...(index === at && { 'aria-current': 'step' }), class: index < at ? 'done' : '', onclick: () => go(index) }))))),
      el('div', { class: 'scroll' },
        offer
          ? el('section', {},
            el('p', { class: 'count' }, t('Step {n} of {all}', { n: at + 1, all: offers.length })),
            el('h3', { tabindex: '-1' }, offer.step.title),
            at === 0 && configurator.intro && el('p', { class: 'text' }, configurator.intro),
            offer.step.text && el('p', { class: 'text' }, offer.step.text),
            el('p', { class: 'hint', id: 'hint' }, [offer.step.multiple && t('Choose several'), !offer.step.required && t('Optional')].filter(Boolean).join(' · ')),
            options(offer))
          : el('section', {}, el('h3', { tabindex: '-1' }, t('Your configuration')), summary(offers, extra))),
      el('footer', {},
        shop && el('p', { class: 'total', 'aria-live': 'polite' }, el('span', {}, t('Total')), el('b', {}, price(extra)), shop.suffix && el('small', {}, shop.suffix)),
        el('div', { class: 'moves' },
          at > 0 && el('button', { type: 'button', class: 'button quiet', 'data-key': 'back', onclick: () => go(at - 1) }, t('Back')),
          offer && el('button', { type: 'button', class: 'button', 'data-key': 'next', onclick: () => go(at + 1) }, at + 1 === offers.length ? t('Finish') : t('Next')))));

    const scroll = root.querySelector('.scroll');
    if (scroll) scroll.scrollTop = scrolled;
    if (key) root.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  }

  draw();
  return { selection: () => selection, extra: () => evaluate(configurator, selection).extra, start: () => hooks.onStep(evaluate(configurator, selection).offers[0] ?? null) };
}

/** The address of the button with the configuration in it: as the text of a mail, or as `?configuration=`. */
function withText(address: string, title: string, text: string): string {
  if (/^tel:/i.test(address)) return address;
  if (/^mailto:/i.test(address)) return `${address}${address.includes('?') ? '&' : '?'}subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`;
  const url = new URL(address, document.baseURI);
  url.searchParams.set('configuration', text);
  return url.href;
}
