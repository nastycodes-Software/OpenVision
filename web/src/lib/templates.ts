/** What a new scene may start from. They are ordinary scenes, and show what can be done. */
import type { Content, Material, Option, Vec } from '@/scene/types';
import { host } from './host';
import { t, type Key } from './i18n';
import { emptyContent, newAction, newAnimation, newInteraction, newMaterial, newNode, newOption, newStep, newView } from './scene';

const lights = () => [
  newNode('directional', { position: [-3, 5, 2.5], light: { intensity: 1.6, color: '#fff3e2' } }),
  newNode('area', { position: [3, 2.5, 2.5], castShadow: false, light: { intensity: 1.5, color: '#e6efff', width: 2, height: 3 } }),
];

function empty(): Content {
  return { ...emptyContent(), nodes: lights() };
}

function showcase(): Content {
  const content = emptyContent();
  const [stone, gold, glass, paint] = [
    { name: t('Stone'), color: '#cfc8bb', roughness: 0.75 },
    { name: t('Gold'), color: '#f2bd5a', metalness: 1, roughness: 0.18 },
    { name: t('Glass'), roughness: 0.02, transmission: 1, thickness: 0.6, ior: 1.5 },
    { name: t('Car paint'), color: '#c2370f', metalness: 0.4, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03 },
  ].map((material) => newMaterial(material)) as [Material, Material, Material, Material];
  const base = newNode('cylinder', { name: t('Pedestal'), position: [0, 0.15, 0], material: stone.id, shape: { radius: 1.3, top: 1.3, height: 0.3 } });
  const ring = newNode('torus', { name: t('Ring'), position: [0, 1.25, 0], material: gold.id, shape: { radius: 0.75, tube: 0.07 } });
  const pearl = newNode('sphere', { name: t('Sphere'), position: [0, 1.25, 0], material: glass.id, shape: { radius: 0.42 } });
  const spot = newNode('hotspot', { name: t('Look closer'), position: [0, 1.75, 0.2] });
  const turn = newAnimation({
    name: t('Turn the ring'), duration: 9, loop: 'repeat', start: 'auto',
    tracks: [{ target: ring.id, property: 'rotation', keys: [{ t: 0, v: [0, 0, 0], ease: 'linear' }, { t: 9, v: [0, 360, 0], ease: 'linear' }] }],
  });
  const near = newView({ name: t('Close-up'), position: [1.1, 1.7, 2.1], target: [0, 1.2, 0] });
  return {
    ...content, nodes: [...lights(), base, ring, pearl, spot], materials: [stone, gold, glass, paint], animations: [turn], views: [near],
    camera: { ...content.camera, position: [2.6, 2.2, 4.6], target: [0, 0.9, 0] },
    interactions: [
      newInteraction({ name: t('Look closer'), target: spot.id, actions: [newAction({ type: 'camera', view: near.id }), newAction({ type: 'info', text: t('Every object, light and material here can be changed in the editor.') })] }),
      newInteraction({ name: t('Highlight the pedestal'), trigger: 'hover', target: base.id, actions: [newAction({ type: 'material', targets: [base.id], material: paint.id })] }),
    ],
  };
}

function configurator(): Content {
  const content = emptyContent();
  const material = (values: Partial<Material>) => newMaterial(values);
  const oak = material({ name: t('Oak'), color: '#b98e62', roughness: 0.55 }), walnut = material({ name: t('Walnut'), color: '#5a3a26', roughness: 0.5, clearcoat: 0.15 });
  const white = material({ name: t('White'), color: '#f2f0ea', roughness: 0.4 }), black = material({ name: t('Black metal'), color: '#34343a', metalness: 0.9, roughness: 0.38 });
  const brass = material({ name: t('Brass'), color: '#c9a04e', metalness: 1, roughness: 0.3 }), shade = material({ name: t('Lamp shade'), color: '#fff4dd', emissive: '#ffd9a0', emissiveIntensity: 1.5 });

  const table = newNode('group', { name: t('Table') });
  const top = newNode('box', { name: t('Table top'), parent: table.id, position: [0, 0.74, 0], material: oak.id, shape: { width: 1.6, height: 0.04, depth: 0.8, bevel: 0.008 } });
  const legs = newNode('group', { name: t('Four legs'), parent: table.id });
  const leg = ([x, z]: [number, number], n: number) => newNode('cylinder', { name: t('Leg {n}', { n: n + 1 }), parent: legs.id, position: [x, 0.36, z], material: black.id, shape: { radius: 0.014, top: 0.024, height: 0.72, segments: 32 } });
  const four = ([[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]] as Array<[number, number]>).map(leg);
  const frame = newNode('group', { name: t('Frame'), parent: table.id, visible: false });
  const bar = (name: string, position: Vec, width: number, height: number, depth: number) => newNode('box', { name, parent: frame.id, position, material: black.id, shape: { width, height, depth, bevel: 0.004 } });
  const sled = [-0.68, 0.68].flatMap((x, side) => [
    bar(t('Rail {n}', { n: side + 1 }), [x, 0.02, 0], 0.05, 0.04, 0.72), bar(t('Post {n}', { n: side * 2 + 1 }), [x, 0.37, -0.34], 0.05, 0.7, 0.04), bar(t('Post {n}', { n: side * 2 + 2 }), [x, 0.37, 0.34], 0.05, 0.7, 0.04),
  ]);
  const drawer = newNode('group', { name: t('Drawer'), parent: table.id, position: [0.36, 0.665, 0.02], visible: false });
  const box = newNode('box', { name: t('Drawer box'), parent: drawer.id, position: [0, 0, 0], material: oak.id, shape: { width: 0.55, height: 0.1, depth: 0.62, bevel: 0.006 } });
  const knob = newNode('sphere', { name: t('Knob'), parent: drawer.id, position: [0, 0, 0.33], material: brass.id, shape: { radius: 0.016, segments: 32 } });
  const lamp = newNode('group', { name: t('Lamp'), parent: table.id, position: [-0.55, 0.76, -0.18], visible: false });
  const lampParts = [
    newNode('cylinder', { name: t('Foot'), parent: lamp.id, position: [0, 0.01, 0], material: brass.id, shape: { radius: 0.09, top: 0.085, height: 0.02 } }),
    newNode('cylinder', { name: t('Stem'), parent: lamp.id, position: [0, 0.2, 0], material: brass.id, shape: { radius: 0.008, top: 0.008, height: 0.38, segments: 24 } }),
    newNode('cylinder', { name: t('Shade'), parent: lamp.id, position: [0, 0.44, 0], castShadow: false, material: shade.id, shape: { radius: 0.13, top: 0.09, height: 0.16 } }),
    newNode('point', { name: t('Bulb'), parent: lamp.id, position: [0, 0.32, 0], light: { color: '#ffcf8f', intensity: 0.6, distance: 3 } }),
  ];
  const slide = newAnimation({ name: t('Open the drawer'), duration: 0.9, tracks: [{ target: drawer.id, property: 'position', keys: [{ t: 0, v: [0.36, 0.665, 0.02], ease: 'smooth' }, { t: 0.9, v: [0.36, 0.665, 0.32], ease: 'smooth' }] }] });
  const below = newView({ name: t('Legs'), position: [1.9, 0.55, 2], target: [0, 0.36, 0] });
  const above = newView({ name: t('Table top'), position: [1.3, 2.1, 2], target: [0, 0.6, 0] });

  const paint = (targets: string[], to: Material) => newAction({ type: 'material', targets, material: to.id });
  const metal = [...four, ...sled].map(({ id }) => id);
  const wood = (label: string, price: number, to: Material, selected = false): Option => newOption({ label, price, color: to.color, selected, actions: [paint([top.id, box.id], to)] });
  const straight = newOption({ label: t('Four legs'), text: t('Light and simple'), selected: true, actions: [newAction({ type: 'show', targets: [legs.id] }), newAction({ type: 'hide', targets: [frame.id] })] });
  const runner = newOption({ label: t('Frame'), text: t('Flat steel, very stable'), price: 80, actions: [newAction({ type: 'show', targets: [frame.id] }), newAction({ type: 'hide', targets: [legs.id] })] });
  const steps = [
    newStep({ title: t('Table top'), view: above.id, options: [wood(t('Oak'), 0, oak, true), wood(t('Walnut'), 120, walnut), wood(t('White'), 40, white)] }),
    newStep({ title: t('Legs'), view: below.id, options: [straight, runner] }),
    newStep({
      title: t('Colour of the metal'), view: below.id, options: [
        newOption({ label: t('Black'), color: black.color, selected: true, actions: [paint(metal, black)] }), newOption({ label: t('White'), price: 15, color: white.color, actions: [paint(metal, white)] }),
        newOption({ label: t('Brass'), text: t('Only for the frame'), price: 95, color: brass.color, only: [runner.id], actions: [paint(metal, brass)] }),
      ],
    }),
    newStep({
      title: t('Extras'), multiple: true, required: false, options: [
        newOption({ label: t('Drawer'), price: 89, actions: [newAction({ type: 'show', targets: [drawer.id] }), newAction({ type: 'play', animation: slide.id })] }),
        newOption({ label: t('Lamp'), price: 59, actions: [newAction({ type: 'show', targets: [lamp.id] })] }),
      ],
    }),
  ];
  return {
    ...content, render: { ...content.render, ao: true, aoRadius: 0.15 }, materials: [oak, walnut, white, black, brass, shade], animations: [slide], views: [above, below],
    nodes: [...lights(), table, top, legs, ...four, frame, ...sled, drawer, box, knob, lamp, ...lampParts],
    camera: { ...content.camera, position: [1.9, 1.5, 2.5], target: [0, 0.42, 0], minDistance: 1, maxDistance: 6 },
    interactions: [newInteraction({ name: t('Open or close the drawer'), target: drawer.id, actions: [newAction({ type: 'play', animation: slide.id, mode: 'toggle' })] })],
    configurator: { ...content.configurator, enabled: true, basePrice: 349, intro: t('Build your table in four steps.'), steps },
  };
}

export const TEMPLATES: Array<{ name: Key; text: Key; make: () => Content }> = [
  { name: 'Empty scene', text: 'Two lights and a floor, ready for your model.', make: empty },
  { name: 'Showcase', text: 'An object that turns, a hotspot and a close-up.', make: showcase },
  { name: 'Product configurator', text: host.shop ? 'A table in four steps, with prices and conditions.' : 'A table in four steps, with conditions.', make: configurator },
];
