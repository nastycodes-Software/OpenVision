/** What the server hands over. The settings, their limits and their defaults are defined in `plugin/resources/schema.json`. */
export type Vec = [number, number, number];

export interface Content {
  environment: { preset: Environment; file: number; intensity: number; rotation: number; background: 'color' | 'transparent' | 'environment'; color: string; blur: number };
  render: {
    toneMapping: 'neutral' | 'agx' | 'aces' | 'none'; exposure: number; shadows: boolean; shadowSize: number; shadowSoftness: number; ground: boolean; groundOpacity: number;
    ao: boolean; aoIntensity: number; aoRadius: number; bloom: number; bloomThreshold: number; bloomRadius: number; fog: boolean; fogColor: string; fogNear: number; fogFar: number;
  };
  camera: {
    position: Vec; target: Vec; fov: number; orbit: boolean; zoom: boolean; pan: boolean; autoRotate: boolean; autoRotateSpeed: number;
    minDistance: number; maxDistance: number; minPolar: number; maxPolar: number;
  };
  ui: { background: string; text: string; accent: string; accentText: string; radius: number; fontSize: number };
  layout: { height: number; heightMobile: number; radius: number; side: 'left' | 'right'; panelWidth: number };
  nodes: Node[];
  materials: Material[];
  animations: Animation[];
  views: View[];
  interactions: Interaction[];
  configurator: Configurator;
}

export type Environment = 'studio' | 'soft' | 'room' | 'daylight' | 'sunset' | 'night' | 'file' | 'none';
export type NodeType = 'group' | 'model' | 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'capsule' | 'plane' | 'directional' | 'point' | 'spot' | 'area' | 'hemisphere' | 'hotspot';

export interface Pose { position: Vec; rotation: Vec; scale: Vec }
/** What differs from the file, for one part of a model. */
export interface Part extends Partial<Pose> { visible?: boolean; material?: string }

export interface Node extends Pose {
  id: string; name: string; parent: string; type: NodeType; visible: boolean; castShadow: boolean; receiveShadow: boolean; material: string; asset: number;
  shape: { width: number; height: number; depth: number; radius: number; top: number; tube: number; bevel: number; segments: number };
  light: { color: string; ground: string; intensity: number; distance: number; angle: number; penumbra: number; width: number; height: number };
  parts: Record<string, Part>;
}

/** A node, `abc`, or a part of a model, `abc/Door_left`. In an animation also `camera`. */
export type Target = string;

export interface Material {
  id: string; name: string; color: string; metalness: number; roughness: number; opacity: number; clearcoat: number; clearcoatRoughness: number;
  transmission: number; thickness: number; ior: number; tint: string; tintDistance: number; sheen: number; sheenColor: string; sheenRoughness: number; iridescence: number; anisotropy: number;
  emissive: string; emissiveIntensity: number; doubleSided: boolean; flat: boolean;
  map: number; normalMap: number; roughnessMap: number; metalnessMap: number; aoMap: number; emissiveMap: number; alphaMap: number;
  normalScale: number; repeat: number; turn: number;
}

export type Ease = 'smooth' | 'linear' | 'in' | 'out' | 'back' | 'hold';
export type Property = 'position' | 'rotation' | 'scale' | 'intensity' | 'target' | 'fov';
/** `v` always has three numbers. A single value is the first of them. */
export interface Key { t: number; v: Vec; ease: Ease }
export interface Track { target: Target; property: Property; keys: Key[] }
export interface Animation {
  id: string; name: string; kind: 'keys' | 'clip'; node: string; clip: string; duration: number; speed: number;
  loop: 'once' | 'repeat' | 'pingpong'; start: 'action' | 'auto' | 'scroll'; tracks: Track[];
}

export interface View { id: string; name: string; position: Vec; target: Vec }

export interface Action {
  type: 'show' | 'hide' | 'toggle' | 'material' | 'play' | 'camera' | 'info' | 'link' | 'event';
  targets: Target[]; material: string; animation: string; mode: 'forward' | 'backward' | 'toggle' | 'stop'; view: string; text: string; url: string; newTab: boolean; name: string;
}
export interface Interaction { id: string; name: string; trigger: 'click' | 'hover' | 'start' | 'end'; target: Target; animation: string; actions: Action[] }

export interface Option { id: string; label: string; text: string; price: number; color: string; image: number; selected: boolean; only: string[]; actions: Action[] }
export interface Step { id: string; title: string; text: string; multiple: boolean; required: boolean; view: string; only: string[]; options: Option[] }
export interface Configurator { enabled: boolean; basePrice: number; intro: string; steps: Step[]; button: string; url: string; note: string }
/** Options by step. */
export type Selection = Record<string, string[]>;

export interface Asset { id: number; kind: 'model' | 'environment' | 'texture'; name: string; url: string; size: number }

export interface Shop {
  base: number; factor: number; suffix: string; cart: string;
  format: { symbol: string; pattern: string; decimals: number; decimal: string; thousand: string };
  product: { id: number; name: string; url: string; public: boolean; available: boolean } | null;
}

export interface SceneData { id: number; title: string; content: Content; assets: Asset[]; shop: Shop | null; lang: string; base: string }
