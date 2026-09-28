import type { Material } from '@/scene/types';
import type { Key } from './i18n';

/** Starting points that look right in every light. */
export const PRESETS: Array<[Key, Partial<Material>]> = [
  ['Matt plastic', { color: '#d9d5cc', roughness: 0.7 }],
  ['Glossy plastic', { color: '#d8412f', roughness: 0.18, clearcoat: 0.4 }],
  ['Soft rubber', { color: '#26262a', roughness: 0.92, sheen: 0.3, sheenColor: '#6b6b75' }],
  ['Ceramic', { color: '#f3efe6', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }],
  ['Chrome', { color: '#f2f2f4', metalness: 1, roughness: 0.04 }],
  ['Brushed steel', { color: '#b9bcc0', metalness: 1, roughness: 0.38, anisotropy: 0.8 }],
  ['Black metal', { color: '#34343a', metalness: 0.9, roughness: 0.38 }],
  ['Gold', { color: '#f2bd5a', metalness: 1, roughness: 0.18 }],
  ['Brass', { color: '#c9a04e', metalness: 1, roughness: 0.3 }],
  ['Copper', { color: '#d98a63', metalness: 1, roughness: 0.26 }],
  ['Car paint', { color: '#0f3f8c', metalness: 0.55, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.03 }],
  ['Glass', { color: '#ffffff', roughness: 0.02, transmission: 1, thickness: 0.3, ior: 1.5 }],
  ['Frosted glass', { color: '#f4fbff', roughness: 0.45, transmission: 1, thickness: 0.4, ior: 1.45 }],
  ['Fabric', { color: '#5d6f7b', roughness: 1, sheen: 1, sheenColor: '#b7c8d3', sheenRoughness: 0.45 }],
  ['Light wood', { color: '#c79a66', roughness: 0.58 }],
  ['Dark wood', { color: '#5a3a26', roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.4 }],
  ['Pearl', { color: '#f1e9ea', roughness: 0.22, clearcoat: 0.6, iridescence: 1 }],
  ['Neon', { color: '#0a0a0a', emissive: '#ff4a1c', emissiveIntensity: 6 }],
];
