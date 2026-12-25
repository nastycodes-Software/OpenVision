/** Makes the scene out of the plan of the AI (`plugin/app/Assistant.php`). */
import type { Content, Node, NodeType, Target, Vec } from '@/scene/types';
import { t } from './i18n';
import { aim, newAction, newAnimation, newInteraction, newMaterial, newNode, newView } from './scene';
import { along, clear, direction, middle, radius, settle, union, viewOf, type Box, type Side } from './staging';

interface Surface { color: string; finish: 'matte' | 'satin' | 'glossy' | 'metal' | 'glass' | 'glowing' }
export interface Plan {
  request: string; title: string; mood: 'studio' | 'soft' | 'room' | 'daylight' | 'sunset' | 'night' | 'none'; background: string; brightness: 'dark' | 'normal' | 'bright';
  lights: Array<{ from: Side; height: 'low' | 'middle' | 'high'; color: string; strength: 'soft' | 'normal' | 'strong' }>;
  camera: { from: Side; height: 'low' | 'eye' | 'high' | 'top'; distance: 'close' | 'normal' | 'wide' };
  motion: 'none' | 'turntable' | 'float'; pedestal: Surface & { shape: 'none' | 'round' | 'square' };
  objects: Array<Surface & { name: string; shape: 'box' | 'sphere' | 'cylinder' | 'cone' | 'ring' | 'capsule'; x: number; z: number; on: string; bottom: number; width: number; height: number; depth: number }>;
  paint: Array<Surface & { part: string }>;
  hotspots: Array<{ label: string; text: string; at: string }>;
}
/** What is in the scene before the plan: how large it is, and the parts that can be painted, by their name. */
export interface Subject { box: Box; parts: Map<string, { target: Target; box: Box }> }

const FINISHES: Record<Surface['finish'], Partial<ReturnType<typeof newMaterial>>> = {
  matte: { roughness: 0.85 }, satin: { roughness: 0.45, sheen: 0.4 }, glossy: { roughness: 0.15, clearcoat: 1 }, metal: { metalness: 1, roughness: 0.25 },
  glass: { roughness: 0.03, transmission: 1, ior: 1.5 }, glowing: { emissiveIntensity: 2.5 },
};
const ELEVATIONS = { low: 12, middle: 35, high: 60 };
const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value || 0));

/** A shape that fills the given size. What is round grows unevenly through its scale. */
function shaped(shape: Plan['objects'][number]['shape'], [width, height, depth]: Vec) {
  const type: NodeType = shape === 'ring' ? 'torus' : shape;
  const flat = [1, 1, +(depth / width).toFixed(4)] as Vec;
  switch (shape) {
    case 'box': return { type, shape: { width, height, depth, bevel: Math.min(width, height, depth) * 0.04 } };
    case 'sphere': return { type, shape: { radius: width / 2 }, scale: [1, +(height / width).toFixed(4), flat[2]] as Vec };
    case 'capsule': return { type, shape: { radius: width / 2, height: Math.max(0.001, height - width) }, scale: flat };
    // A ring stands, so its height is its size.
    case 'ring': return { type, shape: { radius: height * 0.42, tube: height * 0.08 }, scale: [+(width / height).toFixed(4), 1, 1] as Vec };
    default: return { type, shape: { radius: width / 2, top: width / 2, height }, scale: flat };
  }
}

/** The new content, from one without lights. Surroundings and camera are replaced; objects, materials and functions stay. */
export function compose(plan: Plan, before: Content, subject: Subject | null): Content {
  const content = structuredClone(before);
  const materials = new Map<string, string>();
  const paint = ({ color, finish }: Surface): string => {
    const key = `${color} ${finish}`;
    if (!materials.has(key)) {
      const material = newMaterial({ name: color, color, ...FINISHES[finish], ...(finish === 'glowing' && { emissive: color }) });
      content.materials.push(material);
      materials.set(key, material.id);
    }
    return materials.get(key)!;
  };

  const boxes: Box[] = subject ? [subject.box] : [];
  const added: Node[] = [];
  const bottoms = settle(plan.objects);
  for (const [index, { name, shape, x, z, on: _on, bottom: _bottom, width, height, depth, ...surface }] of plan.objects.entries()) {
    const size = [width, height, depth].map((side) => +limit(side, 0.01, 100).toFixed(4)) as Vec;
    const low = limit(bottoms[index]!, 0, 50);
    const box = (at: Vec): Box => ({ min: [at[0] - size[0] / 2, low, at[2] - size[2] / 2], max: [at[0] + size[0] / 2, low + size[1], at[2] + size[2] / 2] });
    // A small thing in the middle of the subject is a part of it, or the pedestal, built once more.
    if (subject && size[0] <= subject.box.max[0] - subject.box.min[0] + 0.2 && [x, low + size[1] / 2, z].every((at, axis) => at > subject.box.min[axis]! && at < subject.box.max[axis]!)) continue;
    let position: Vec = [limit(x, -50, 50), +(low + size[1] / 2).toFixed(4), limit(z, -50, 50)];
    if (subject) { const shift = clear(box(position), subject.box, plan.camera.from); position = position.map((value, axis) => +(value + shift[axis]!).toFixed(4)) as Vec; }
    added.push(newNode(shape === 'ring' ? 'torus' : shape, { name, position, material: paint(surface), ...shaped(shape, size) }));
    boxes.push(box(position));
  }
  const all: Box = boxes.length ? union(boxes) : { min: [-1, 0, -1], max: [1, 1, 1] };
  // The subject is what the picture is about; without one it is everything that was built.
  const focus = subject?.box ?? all;
  const centre = middle(focus);

  // What moves goes into a group around its own middle, on the pedestal.
  const pedestal = plan.pedestal.shape !== 'none' && !!subject;
  const moves = plan.motion !== 'none';
  const lift = pedestal ? +(radius(focus) * 0.12).toFixed(4) : 0;
  let group = '';
  const kept = content.nodes;
  const main = subject ? kept : added;
  if (pedestal || moves) {
    const stand = newNode('group', { name: t('Subject'), position: [+centre[0].toFixed(4), lift, +centre[2].toFixed(4)] });
    const ids = new Set(main.map(({ id }) => id));
    for (const node of main) if (!ids.has(node.parent)) { node.parent = stand.id; node.position = [node.position[0] - stand.position[0], node.position[1], node.position[2] - stand.position[2]].map((n) => +n.toFixed(4)) as Vec; }
    group = stand.id;
    main.unshift(stand);
    if (moves) {
      const [x, , z] = stand.position, swing = +(radius(focus) * 0.08).toFixed(4);
      content.animations.push(newAnimation(plan.motion === 'turntable'
        ? { name: t('Turntable'), duration: 16, loop: 'repeat', start: 'auto', tracks: [{ target: group, property: 'rotation', keys: [{ t: 0, v: [0, 0, 0], ease: 'linear' }, { t: 16, v: [0, 360, 0], ease: 'linear' }] }] }
        : { name: t('Float'), duration: 2.4, loop: 'pingpong', start: 'auto', tracks: [{ target: group, property: 'position', keys: [{ t: 0, v: [x, lift + swing, z], ease: 'smooth' }, { t: 2.4, v: [x, lift + swing * 2, z], ease: 'smooth' }] }] }));
    }
  }
  if (pedestal) {
    const wide = Math.hypot(focus.max[0] - focus.min[0], focus.max[2] - focus.min[2]) * 1.15;
    added.push(newNode(plan.pedestal.shape === 'round' ? 'cylinder' : 'box', {
      name: t('Pedestal'), position: [centre[0], lift / 2, centre[2]], material: paint(plan.pedestal), ...shaped(plan.pedestal.shape === 'round' ? 'cylinder' : 'box', [wide, lift, wide]),
    }));
  }

  for (const { part, ...surface } of plan.paint) {
    const [id, key] = split(subject?.parts.get(part)?.target);
    const node = kept.find((candidate) => candidate.id === id);
    if (node) node.parts[key] = { ...node.parts[key], material: paint(surface) };
  }

  const spots: Node[] = [];
  const size = focus.max.map((high, axis) => high - focus.min[axis]!) as Vec;
  for (const { label, text, at } of plan.hotspots) {
    const part = subject?.parts.get(at);
    const from = part?.box ?? focus;
    // A part is marked on the side the viewer sees first.
    const side = at === 'top' ? null : part ? plan.camera.from : at as Side;
    const start = middle(from), way = side && direction(side);
    const place: Vec = way ? [0, 1, 2].map((axis) => start[axis]! + way[axis]! * (from.max[axis]! - from.min[axis]!) * 0.52) as Vec : [start[0], from.max[1] + size[1] * 0.03, start[2]];
    const spot = newNode('hotspot', { name: label, parent: group, position: (group ? [place[0] - centre[0], place[1], place[2] - centre[2]] : place).map((n) => +n.toFixed(4)) as Vec });
    const actions = [newAction({ type: 'info', text })];
    // On a turntable nobody knows where the place is by then.
    if (plan.motion !== 'turntable') {
      const target = place.map((n, axis) => +(axis === 1 ? n + lift : n).toFixed(4)) as Vec;
      const view = newView({ name: label, target, position: along(target, direction(side ?? plan.camera.from, side ? 12 : 40), radius(focus) * 1.7) });
      content.views.push(view);
      actions.unshift(newAction({ type: 'camera', view: view.id }));
    }
    spots.push(spot);
    content.interactions.push(newInteraction({ name: label, target: spot.id, actions }));
  }

  const reach = radius(focus), target: Vec = [centre[0], centre[1] + lift, centre[2]];
  const lights = plan.lights.map(({ from, height, color, strength }, index) => {
    const distance = reach * 4;
    const position = along(target, direction(from, ELEVATIONS[height]), distance);
    const values = { position, rotation: aim(position, target) };
    // Only the first one is a sun, because each of them draws the scene again for its shadow.
    return index === 0
      ? newNode('directional', { ...values, light: { color, intensity: { soft: 1, normal: 1.8, strong: 3 }[strength] } })
      : newNode('area', { ...values, castShadow: false, light: { color, intensity: { soft: 1.5, normal: 4, strong: 9 }[strength], width: +(reach * 2).toFixed(3), height: +(reach * 2).toFixed(3) } });
  });

  // However dramatic the plan is, the subject has to be seen.
  const front = along(target, direction(plan.camera.from, 25), reach * 4);
  lights.push(newNode('area', { name: t('Fill light'), position: front, rotation: aim(front, target), castShadow: false, light: { color: '#ffffff', intensity: 1.5, width: +(reach * 3).toFixed(3), height: +(reach * 3).toFixed(3) } }));

  const { fov } = content.camera;
  const lifted: Box = { min: focus.min, max: [focus.max[0], focus.max[1] + lift, focus.max[2]] };
  // `wide` shows the things around the subject, too, if there are any.
  const around = plan.camera.distance === 'wide' && boxes.length > 1;
  const view = viewOf(around ? union([lifted, all]) : lifted, plan.camera.from, plan.camera.height, around ? 'normal' : plan.camera.distance, fov);
  const file = content.environment.preset === 'file';
  return {
    ...content,
    // Surroundings from a file were chosen by hand.
    environment: { ...content.environment, ...(!file && { preset: plan.mood, background: 'color' as const }), color: plan.background, intensity: { dark: 0.6, normal: 0.9, bright: 1.2 }[plan.brightness] },
    render: { ...content.render, exposure: { dark: 0.9, normal: 1, bright: 1.1 }[plan.brightness], ground: true, bloom: Math.max(content.render.bloom, [...plan.objects, ...plan.paint].some(({ finish }) => finish === 'glowing') ? 0.4 : 0) },
    camera: { ...content.camera, position: view.position, target: view.target, minDistance: +(reach * 1.1).toFixed(3), maxDistance: +(view.away * 2.5).toFixed(3) },
    nodes: [...lights, ...(subject ? [...main, ...added] : [...kept, ...added]), ...spots],
  };
}

const split = (target: Target = ''): [string, string] => { const at = target.indexOf('/'); return [target.slice(0, at), target.slice(at + 1)]; };
