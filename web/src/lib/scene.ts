/** What the editor does with the content of a scene. Defaults come from the schema the server checks against. */
import type { PartInfo } from '@/scene/stage';
import type { Action, Animation, Content, Interaction, Key, Material, Node, NodeType, Option, Part, Pose, Property, Step, Target, Track, Vec, View } from '@/scene/types';
import schema from '../../../plugin/resources/schema.json';
import { t, type Key as Text } from './i18n';

export interface Rule { type?: string; $ref?: string; default?: unknown; minimum?: number; maximum?: number; optional?: boolean; properties?: Record<string, Rule>; additionalProperties?: Rule; items?: Rule }

/** What can be imported. */
export const FILES = '.glb,.gltf,.bin,.fbx,.obj,.mtl,.stl,.ply,.hdr,.exr,.png,.jpg,.jpeg,.webp';

const root = schema as unknown as Rule & { $defs: Record<string, Rule> };

/** `ruleOf('nodes', 'light')` */
export function ruleOf(...path: string[]): Rule {
  return path.reduce<Rule>((rule, name) => {
    const at = rule.properties![name]!;
    const inner = at.items ?? at;
    return inner.$ref ? root.$defs[inner.$ref]! : inner;
  }, root);
}

function defaults(rule: Rule): unknown {
  if (rule.properties) return Object.fromEntries(Object.entries(rule.properties).filter(([, { optional }]) => !optional).map(([name, inner]) => [name, defaults(inner)]));
  if (rule.additionalProperties) return {};
  return rule.type === 'array' ? [] : structuredClone(rule.default ?? '');
}

export const newId = () => `x${crypto.getRandomValues(new Uint32Array(2)).reduce((id, n) => id + n.toString(36), '')}`;
const make = <T extends { id: string }>(...path: string[]) => (values: Partial<T> = {}): T => ({ ...defaults(ruleOf(...path)) as T, id: newId(), ...values });

export const emptyContent = () => defaults(root) as Content;
export const newMaterial = make<Material>('materials');
export const newAnimation = make<Animation>('animations');
export const newInteraction = make<Interaction>('interactions');
export const newView = make<View>('views');
export const newStep = make<Step>('configurator', 'steps');
export const newOption = make<Option>('configurator', 'steps', 'options');
export const newAction = (values: Partial<Action> = {}): Action => ({ ...defaults(root.$defs.action!) as Action, ...values });
const plainNode = make<Node>('nodes');
const base = plainNode();

export const NODE_NAMES: Record<NodeType, Text> = {
  group: 'Group', model: 'Model', box: 'Box', sphere: 'Sphere', cylinder: 'Cylinder', cone: 'Cone', torus: 'Ring', capsule: 'Capsule', plane: 'Plane',
  directional: 'Sun', point: 'Point light', spot: 'Spotlight', area: 'Area light', hemisphere: 'Sky light', hotspot: 'Hotspot',
};
export const isLight = (type: NodeType) => ['directional', 'point', 'spot', 'area', 'hemisphere'].includes(type);
export const isShape = (type: NodeType) => ['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule', 'plane'].includes(type);

/** Turned so that its −Z, where lights shine, points at the target. Without roll, as a YXZ angle would give, but in the order the scene uses. */
export function aim(from: Vec, to: Vec): Vec {
  const [x, y, z] = to.map((value, axis) => value - from[axis]!) as Vec;
  const yaw = Math.atan2(-x, -z), pitch = Math.atan2(y, Math.hypot(x, z));
  // The matrix of Ry(yaw)·Rx(pitch), read as XYZ.
  const degrees = (radians: number) => +(radians * 180 / Math.PI).toFixed(3);
  return [
    degrees(Math.atan2(Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))),
    degrees(Math.asin(Math.max(-1, Math.min(1, Math.sin(yaw) * Math.cos(pitch))))),
    degrees(Math.atan2(-Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw))),
  ];
}

export function newNode(type: NodeType, values: Partial<Omit<Node, 'light' | 'shape'>> & { light?: Partial<Node['light']>; shape?: Partial<Node['shape']> } = {}): Node {
  const { shape, light } = base;
  const start: Partial<Record<NodeType, [Vec, Partial<Node['light']>]>> = {
    directional: [[3, 5, 4], { intensity: 2.5 }], spot: [[2, 4, 3], { intensity: 60 }], area: [[-3, 3, 2], { intensity: 6 }], point: [[0, 2.5, 1.5], { intensity: 15 }], hemisphere: [[0, 3, 0], { intensity: 1 }],
  };
  const place: Partial<Record<NodeType, Vec>> = { box: [0, 0.5, 0], sphere: [0, 0.5, 0], cylinder: [0, 0.5, 0], cone: [0, 0.5, 0], torus: [0, 0.65, 0], capsule: [0, 1, 0], plane: [0, 0.001, 0], hotspot: [0, 1, 0] };
  const position = values.position ?? start[type]?.[0] ?? place[type] ?? [0, 0, 0];
  return plainNode({
    type, name: t(NODE_NAMES[type]), position,
    // A shadow in all directions is drawn six times.
    castShadow: type !== 'point',
    ...(['directional', 'spot', 'area'].includes(type) && { rotation: aim(position, [0, 0, 0]) }),
    ...values,
    shape: { ...shape, ...(type === 'plane' && { width: 4, depth: 4 }), ...values.shape }, light: { ...light, ...start[type]?.[1], ...values.light },
  });
}

// ── Targets ───────────────────────────────────────────────────

export const nodeOf = (target: Target) => target.split('/', 1)[0]!;
export const partOf = (target: Target) => target.includes('/') ? target.slice(target.indexOf('/') + 1) : null;

export function nameOf(content: Content, target: Target): string {
  if (target === 'camera') return t('Camera');
  const node = content.nodes.find(({ id }) => id === nodeOf(target));
  const part = partOf(target);
  return !node ? t('(deleted)') : part ? `${node.name} › ${part}` : node.name;
}

export interface Row { target: Target; name: string; depth: number; node: Node; part?: PartInfo; open: boolean | null }

/** The scene as a list. Models show their parts once they are opened, or all of them with `all`. */
export function rows(content: Content, parts: (id: string) => PartInfo[], opened: Set<Target> | 'all'): Row[] {
  const result: Row[] = [];
  const isOpen = (target: Target) => opened === 'all' || opened.has(target);
  const addPart = (node: Node, part: PartInfo, depth: number) => {
    const target = `${node.id}/${part.key}`;
    result.push({ target, name: part.name, depth, node, part, open: part.children.length ? isOpen(target) : null });
    if (isOpen(target)) part.children.forEach((child) => addPart(node, child, depth + 1));
  };
  const add = (node: Node, depth: number) => {
    const children = content.nodes.filter(({ parent }) => parent === node.id);
    const inner = node.type === 'model' ? parts(node.id) : [];
    result.push({ target: node.id, name: node.name, depth, node, open: children.length || inner.length ? isOpen(node.id) : null });
    if (!isOpen(node.id)) return;
    inner.forEach((part) => addPart(node, part, depth + 1));
    children.forEach((child) => add(child, depth + 1));
  };
  const ids = new Set(content.nodes.map(({ id }) => id));
  content.nodes.filter(({ parent }) => !ids.has(parent)).forEach((node) => add(node, 0));
  return result;
}

export function family(content: Content, id: string): Set<string> {
  const ids = new Set([id]);
  for (let size = 0; size !== ids.size;) {
    size = ids.size;
    for (const node of content.nodes) if (ids.has(node.parent)) ids.add(node.id);
  }
  return ids;
}

// ── Changes ───────────────────────────────────────────────────

const actionsOf = (content: Content, change: (action: Action) => Action): Content => ({
  ...content,
  interactions: content.interactions.map((one) => ({ ...one, actions: one.actions.map(change) })),
  configurator: { ...content.configurator, steps: content.configurator.steps.map((step) => ({ ...step, options: step.options.map((option) => ({ ...option, actions: option.actions.map(change) })) })) },
});

/** Also forgets it wherever something refers to it. */
export function removeNode(content: Content, id: string): Content {
  const gone = family(content, id);
  const stays = (target: Target) => !gone.has(nodeOf(target));
  const next = actionsOf(content, (action) => ({ ...action, targets: action.targets.filter(stays) }));
  return {
    ...next,
    nodes: next.nodes.filter((node) => !gone.has(node.id)),
    animations: next.animations.filter(({ kind, node }) => kind !== 'clip' || !gone.has(node)).map((animation) => ({ ...animation, tracks: animation.tracks.filter(({ target }) => stays(target)) })),
    interactions: next.interactions.map((one) => stays(one.target) ? one : { ...one, target: '' }),
  };
}

/** Without the lights of the scene itself. Those that belong to an object, such as a lamp, stay. */
export const withoutLights = (content: Content): Content => content.nodes.filter(({ type, parent }) => isLight(type) && parent === '').reduce((now, { id }) => removeNode(now, id), content);

export const removeMaterial = (content: Content, id: string): Content => ({
  ...actionsOf(content, (action) => action.material === id ? { ...action, material: '' } : action),
  materials: content.materials.filter((material) => material.id !== id),
  nodes: content.nodes.map((node) => ({
    ...node, material: node.material === id ? '' : node.material,
    parts: Object.fromEntries(Object.entries(node.parts).map(([key, part]) => [key, part.material === id ? { ...part, material: '' } : part])),
  })),
});

export const removeAnimation = (content: Content, id: string): Content => {
  const next = actionsOf(content, (action) => action.animation === id ? { ...action, animation: '' } : action);
  return { ...next, animations: next.animations.filter((animation) => animation.id !== id), interactions: next.interactions.map((one) => one.animation === id ? { ...one, animation: '' } : one) };
};

export function removeView(content: Content, id: string): Content {
  const next = actionsOf(content, (action) => action.view === id ? { ...action, view: '' } : action);
  return { ...next, views: next.views.filter((view) => view.id !== id), configurator: { ...next.configurator, steps: next.configurator.steps.map((step) => step.view === id ? { ...step, view: '' } : step) } };
}

/** Removes a step, or an option, and every condition that names one of its options: nobody could meet it any more. */
export function removeChoice(content: Content, step: string, option?: string): Content {
  const { steps } = content.configurator;
  const gone = new Set(option ? [option] : steps.find(({ id }) => id === step)?.options.map(({ id }) => id));
  const keep = (only: string[]) => only.filter((id) => !gone.has(id));
  return {
    ...content,
    configurator: {
      ...content.configurator,
      steps: steps.filter(({ id }) => option || id !== step).map((one) => ({ ...one, only: keep(one.only), options: one.options.filter(({ id }) => !gone.has(id)).map((other) => ({ ...other, only: keep(other.only) })) })),
    },
  };
}

/** With everything inside it. */
export function duplicateNode(content: Content, id: string): { content: Content; id: string } {
  const ids = new Map([...family(content, id)].map((old) => [old, newId()]));
  const copies = content.nodes.filter((node) => ids.has(node.id)).map((node) => ({
    ...structuredClone(node), id: ids.get(node.id)!, parent: ids.get(node.parent) ?? node.parent, ...(node.id === id && { name: t('{name} (copy)', { name: node.name }) }),
  }));
  return { content: { ...content, nodes: [...content.nodes, ...copies] }, id: ids.get(id)! };
}

export const withNode = (content: Content, id: string, patch: Partial<Node>): Content => ({ ...content, nodes: content.nodes.map((node) => node.id === id ? { ...node, ...patch } : node) });

/** Changes a node, or a part of a model. */
export function withTarget(content: Content, target: Target, patch: Partial<Pose> & Part): Content {
  const part = partOf(target);
  if (part === null) return withNode(content, target, patch);
  const node = content.nodes.find(({ id }) => id === nodeOf(target));
  return node ? withNode(content, node.id, { parts: { ...node.parts, [part]: { ...node.parts[part], ...patch } } }) : content;
}

const NEAR = 0.02;
export const keyAt = (track: Track | undefined, time: number): Key | undefined => track?.keys.find(({ t: at }) => Math.abs(at - time) < NEAR);
export const trackOf = (animation: Animation | undefined, target: Target, property: Property) => animation?.tracks.find((track) => track.target === target && track.property === property);

/** Sets a key, in place of one at the same time. */
export function withKey(animation: Animation, target: Target, property: Property, time: number, value: Vec): Animation {
  const track = trackOf(animation, target, property);
  const before = [...track?.keys ?? []].reverse().find(({ t: at }) => at < time - NEAR);
  // The gizmo cannot tell 190° from −170°. The way from the key before should be the short one.
  const v = property === 'rotation' && before ? value.map((angle, axis) => angle + 360 * Math.round((before.v[axis]! - angle) / 360)) as Vec : value;
  const same = keyAt(track, time);
  const keys = [...(track?.keys ?? []).filter((key) => key !== same), { t: +time.toFixed(3), v, ease: same?.ease ?? before?.ease ?? 'smooth' as const }].sort((a, b) => a.t - b.t);
  return { ...animation, tracks: track ? animation.tracks.map((other) => other === track ? { ...track, keys } : other) : [...animation.tracks, { target, property, keys }] };
}
