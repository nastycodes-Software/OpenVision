/** What a visitor gets: the scene, what it does when it is touched, and its configurator. The editor shows the same as its preview. */
import { evaluate, preselected } from './configurator';
import { el, panel, type PanelHooks } from './panel';
import css from './scene.css?inline';
import { calm, Stage } from './stage';
import { translator } from './text';
import type { Action, Interaction, SceneData, Selection, Target } from './types';

export interface Mounted { stage: Stage | null; destroy(): void }

type Look = { visible: Map<Target, boolean>; material: Map<Target, string> };
const look = (): Look => ({ visible: new Map(), material: new Map() });

export function mount(host: HTMLElement, data: SceneData, hooks: Pick<PanelHooks, 'create'> = {}): Mounted {
  const { content } = data;
  const { ui, layout, configurator } = content;
  const t = translator(data.lang);
  const poster = host.querySelector('img')?.src;
  host.removeAttribute('style');
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [sheet];
  for (const [name, value] of Object.entries({
    bg: ui.background, text: ui.text, accent: ui.accent, 'on-accent': ui.accentText, radius: `${ui.radius}px`, size: `${ui.fontSize}px`,
    height: `${layout.height}px`, 'height-mobile': `${layout.heightMobile}px`, outer: `${layout.radius}px`, panel: `${layout.panelWidth}px`,
  })) host.style.setProperty(`--ov-${name}`, value);

  const canvas = el('div', { class: 'canvas', role: 'group', 'aria-label': `${t('3D scene')}: ${data.title}` });
  const cover = el('div', { class: 'cover' }, poster ? el('img', { src: poster, alt: '' }) : null, el('p', { role: 'status' }, t('Loading…')));
  const spots = el('div', { class: 'spots' });
  const info = el('div', { class: 'info', role: 'status', hidden: true });
  const note = el('p', { class: 'note', hidden: true });
  canvas.append(cover, spots, info, note);
  const frame = el('div', { class: `frame ${layout.side}` }, canvas);
  root.replaceChildren(el('div', { class: 'ov' }, frame));

  const tell = (text: string, brief = false) => {
    note.textContent = text;
    note.hidden = false;
    if (brief) window.setTimeout(() => { note.hidden = true; }, 1500);
  };

  // ── What it does ────────────────────────────────────────────

  let options = look();
  const clicked = look();
  let hovered: Interaction[] = [];

  let stage: Stage | null = null;
  let failed = false;
  const marks: Array<{ id: string; button: HTMLElement }> = [];
  const keys: Array<{ id: string; button: HTMLElement }> = [];
  try {
    stage = new Stage(canvas, content, data.assets, {
      base: data.base,
      onFrame: () => {
        for (const { id, button } of marks) {
          const at = stage?.project(id);
          button.hidden = !at;
          if (at) button.style.transform = `translate(${at.x}px, ${at.y}px)`;
        }
        for (const { id, button } of keys) button.hidden = !stage?.shown(id);
      },
      onEnd: (id) => { for (const { trigger, animation, actions } of content.interactions) if (trigger === 'end' && animation === id) run(actions); },
      onError: () => { failed = true; tell(t('Parts of this scene could not be loaded.')); },
    });
  } catch (error) {
    console.error('OpenVision', error);
    cover.querySelector('p')!.textContent = t('This browser cannot draw the scene because WebGL is switched off.');
  }


  /** Options first, then what was clicked, then what the pointer is over. */
  function dress() {
    if (!stage) return;
    const { visible, material } = stage.state;
    visible.clear();
    material.clear();
    for (const layer of [options, clicked]) {
      layer.visible.forEach((value, target) => visible.set(target, value));
      layer.material.forEach((value, target) => material.set(target, value));
    }
    for (const { actions } of hovered) actions.forEach((action) => paint(action, stage!.state));
    stage.apply();
  }

  function paint({ type, targets, material }: Action, onto: Look) {
    for (const target of targets) {
      if (type === 'show' || type === 'hide') onto.visible.set(target, type === 'show');
      // Relative to what is seen now.
      if (type === 'toggle') onto.visible.set(target, !stage?.find(target)?.visible);
      if (type === 'material' && material) onto.material.set(target, material);
    }
  }

  function start(action: Action) {
    switch (action.type) {
      case 'play': stage?.play(action.animation, action.mode); break;
      case 'camera': {
        const view = content.views.find(({ id }) => id === action.view);
        if (view) stage?.fly(view); else stage?.home(1.1);
        break;
      }
      case 'info':
        info.replaceChildren(el('p', {}, action.text), el('button', { type: 'button', 'aria-label': t('Close'), onclick: () => { info.hidden = true; } }, '×'));
        info.hidden = false;
        break;
      case 'link':
        if (action.url) window.open(action.url, action.newTab || hooks.create ? '_blank' : '_self', 'noopener');
        break;
      case 'event': host.dispatchEvent(new CustomEvent('openvision:event', { bubbles: true, detail: { name: action.name } })); break;
    }
  }

  function run(actions: Action[]) {
    actions.forEach((action) => paint(action, clicked));
    dress();
    actions.forEach(start);
  }

  const reacts = (trigger: Interaction['trigger'], chain: Target[]) => content.interactions.filter((one) => one.trigger === trigger && chain.includes(one.target));

  // ── Touching it ─────────────────────────────────────────────

  if (stage) {
    const { domElement } = stage.renderer;
    // A finger that moves up or down scrolls the page, one that moves sideways turns the scene.
    domElement.style.touchAction = 'pan-y';
    canvas.addEventListener('wheel', (event) => {
      if (!content.camera.zoom || event.ctrlKey || event.metaKey) return;
      event.stopPropagation();
      tell(t(/Mac|iP/.test(navigator.platform) ? 'Use ⌘ + scroll to zoom' : 'Use Ctrl + scroll to zoom'), true);
    }, { capture: true, passive: true });

    let down: { x: number; y: number } | null = null;
    domElement.addEventListener('pointerdown', ({ clientX: x, clientY: y }) => { down = { x, y }; });
    domElement.addEventListener('pointerup', ({ clientX: x, clientY: y }) => {
      if (!down || Math.hypot(x - down.x, y - down.y) > 6) return;
      for (const { actions } of reacts('click', stage!.pick(x, y))) run(actions);
    });
    if (content.interactions.some(({ trigger }) => trigger === 'click' || trigger === 'hover')) {
      let waiting = 0;
      const hover = (chain: Target[]) => {
        domElement.style.cursor = reacts('click', chain).length ? 'pointer' : '';
        const next = reacts('hover', chain);
        const left = hovered.filter((one) => !next.includes(one)), entered = next.filter((one) => !hovered.includes(one));
        if (!left.length && !entered.length) return;
        hovered = next;
        dress();
        for (const { actions } of left) {
          for (const { type, animation } of actions) {
            if (type === 'play') stage!.play(animation, content.animations.find(({ id }) => id === animation)?.loop === 'once' ? 'backward' : 'stop');
            if (type === 'info') info.hidden = true;
          }
        }
        for (const { actions } of entered) actions.forEach(start);
      };
      domElement.addEventListener('pointermove', ({ pointerType, buttons, clientX, clientY }) => {
        if (pointerType === 'touch' || buttons || waiting) return;
        waiting = requestAnimationFrame(() => { waiting = 0; hover(stage!.pick(clientX, clientY)); });
      });
      domElement.addEventListener('pointerleave', () => hover([]));
    }

    for (const { id, name, type } of content.nodes) {
      if (type !== 'hotspot') continue;
      const button = el('button', { type: 'button', class: 'spot', hidden: true, onclick: () => { for (const { actions } of reacts('click', [id])) run(actions); } }, el('span', {}, name));
      marks.push({ id, button });
      spots.append(button);
    }
    // For the keyboard: what others find with the pointer.
    for (const { trigger, target, name, actions } of content.interactions) {
      if (trigger === 'click' && name && !marks.some(({ id }) => id === target)) {
        const button = el('button', { type: 'button', class: 'key', onclick: () => run(actions) }, name);
        keys.push({ id: target, button });
        spots.append(button);
      }
    }
  }

  // ── The configurator ────────────────────────────────────────

  if (configurator.enabled && configurator.steps.length) {
    const aside = el('aside', {});
    frame.append(aside);
    let picked = new Set<string>();
    const choose = (selection: Selection) => {
      const { offers, extra } = evaluate(configurator, selection);
      const chosen = offers.flatMap((offer) => offer.picked);
      const before = picked;
      picked = new Set(chosen.map(({ id }) => id));
      options = look();
      for (const { id, actions } of chosen) {
        for (const action of actions) {
          paint(action, options);
          // The latest choice wins over earlier clicks.
          if (!before.has(id)) for (const target of action.targets) (action.type === 'material' ? clicked.material : clicked.visible).delete(target);
        }
      }
      dress();
      const needed = new Set(chosen.flatMap(({ actions }) => actions).filter(({ type }) => type === 'play').map(({ animation }) => animation));
      for (const option of configurator.steps.flatMap((step) => step.options)) {
        if (before.has(option.id) && !picked.has(option.id)) for (const { type, animation } of option.actions) if (type === 'play' && !needed.has(animation)) stage?.rewind(animation);
      }
      for (const { id, actions } of chosen) if (!before.has(id)) actions.forEach(start);
      host.dispatchEvent(new CustomEvent('openvision:change', { bubbles: true, detail: { selection, price: data.shop && data.shop.base + extra } }));
    };
    const shown = panel(aside, data, preselected(configurator), t, {
      ...hooks,
      onChange: choose,
      onStep: (offer) => {
        const view = content.views.find(({ id }) => id === offer?.step.view);
        if (view) stage?.fly(view); else if (configurator.steps.some((step) => step.view)) stage?.home(1.1);
      },
    });
    choose(shown.selection());
    if (configurator.steps[0]!.view) shown.start();
  }

  // ── Its life on the page ────────────────────────────────────

  const visible = new IntersectionObserver(([entry]) => stage?.wake(entry!.isIntersecting));
  visible.observe(host);
  const bound = content.animations.filter((animation) => animation.start === 'scroll');
  const scroll = () => {
    const { top, height } = host.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, (window.innerHeight - top) / (window.innerHeight + height)));
    for (const { id, duration } of bound) stage?.seek(id, progress * duration);
  };

  void stage?.ready().then(() => {
    if (!failed) cover.remove(); else cover.querySelector('p')?.remove();
    // Files that have not arrived leave the picture of the whole scene in place, if there is one.
    if (failed && !poster) cover.remove();
    for (const { id, start: when, loop } of content.animations) if (when === 'auto' && !(calm() && loop !== 'once')) stage?.play(id);
    for (const { trigger, actions } of content.interactions) if (trigger === 'start') run(actions);
    if (bound.length) {
      scroll();
      document.addEventListener('scroll', scroll, { capture: true, passive: true });
    }
  });

  return {
    stage,
    destroy() {
      visible.disconnect();
      document.removeEventListener('scroll', scroll, { capture: true });
      stage?.dispose();
      root.replaceChildren();
    },
  };
}
