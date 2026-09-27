/** Files from outside. Every kind of model becomes a GLB in the browser, so visitors need one loader only. Loaded when the first file arrives. */
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { gltfLoader } from '@/scene/stage';
import type { Asset, Material, Vec } from '@/scene/types';
import { upload } from './api';
import { host } from './host';
import { t } from './i18n';
import { FILES } from './scene';

const extension = (name: string) => name.toLowerCase().split('.').at(-1)!;
const MODELS = ['gltf', 'fbx', 'obj', 'stl', 'ply'];

/** Uploads the files. Those that belong to a model, such as its textures, go into it. */
export async function importFiles(files: File[], onAsset: (asset: Asset) => void): Promise<void> {
  const models = files.filter(({ name }) => MODELS.includes(extension(name)));
  for (const file of models) {
    const glb = await convert(file, files);
    onAsset(await upload(new File([glb], `${file.name.replace(/\.[^.]+$/, '')}.glb`, { type: 'model/gltf-binary' })));
  }
  for (const file of files) {
    const kind = extension(file.name);
    if (MODELS.includes(kind) || ['bin', 'mtl'].includes(kind)) {
      if (!models.length) throw new Error(t('“{name}” belongs to a model. Choose both files together.', { name: file.name }));
      continue;
    }
    if (!FILES.split(',').includes(`.${kind}`)) throw new Error(t('OpenVision cannot read “{name}”.', { name: file.name }));
    if (models.length && ['png', 'jpg', 'jpeg', 'webp'].includes(kind)) continue;
    if (kind === 'glb') await check(file);
    onAsset(await upload(file));
  }
}

/** A file that cannot be shown is better refused now than on the page. */
async function check(file: File) {
  const buffer = await file.arrayBuffer();
  try {
    await gltfLoader(host.base).parseAsync(buffer, '');
  } catch (error) {
    console.error(error);
    throw new Error(t('“{name}” cannot be shown. KTX2 textures are not supported, for example.', { name: file.name }));
  }
}

async function convert(file: File, siblings: File[]): Promise<ArrayBuffer> {
  const manager = new THREE.LoadingManager();
  const urls = new Map(siblings.map((sibling) => [sibling.name.toLowerCase(), URL.createObjectURL(sibling)]));
  const missing = new Set<string>();
  // A model names its files by the paths of the computer it was made on.
  manager.setURLModifier((url) => {
    if (/^(blob|data):/.test(url) && !url.includes('/', url.lastIndexOf('blob:') + 5)) return url;
    const name = decodeURIComponent(url).split(/[\\/]/).at(-1)!.toLowerCase();
    const found = urls.get(name);
    if (found || /^(blob|data):/.test(url)) return found ?? url;
    missing.add(name);
    return 'data:,';
  });
  const complain = () => { if (missing.size) throw new Error(t('Choose these files together with “{name}”: {files}', { name: file.name, files: [...missing].join(', ') })); };
  const done = new Promise<void>((resolve) => { manager.onLoad = resolve; });
  // Loaders hand over their result while textures are still on their way.
  manager.itemStart('model');
  try {
    const { scene, animations } = await read(file, manager, siblings).catch((error: unknown) => { complain(); console.error(error); throw new Error(t('OpenVision cannot read “{name}”.', { name: file.name })); });
    manager.itemEnd('model');
    await done;
    complain();
    prepare(scene);
    return await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: false }) as ArrayBuffer;
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

async function read(file: File, manager: THREE.LoadingManager, siblings: File[]): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const single = (geometry: THREE.BufferGeometry) => {
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#c9c5bc', roughness: 0.6, vertexColors: !!geometry.attributes.color }));
    mesh.name = file.name.replace(/\.[^.]+$/, '');
    // These formats come from CAD and 3D printing, where up is Z.
    mesh.rotation.x = -Math.PI / 2;
    return { scene: new THREE.Group().add(mesh), animations: [] };
  };
  switch (extension(file.name)) {
    case 'gltf': {
      const loader = gltfLoader(host.base);
      loader.manager = manager;
      return loader.parseAsync(await file.text(), '');
    }
    case 'fbx': {
      const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
      const scene = new FBXLoader(manager).parse(await file.arrayBuffer(), '');
      return { scene, animations: scene.animations };
    }
    case 'obj': {
      const [{ OBJLoader }, { MTLLoader }] = await Promise.all([import('three/addons/loaders/OBJLoader.js'), import('three/addons/loaders/MTLLoader.js')]);
      const loader = new OBJLoader(manager);
      const mtl = siblings.find(({ name }) => extension(name) === 'mtl');
      if (mtl) {
        const materials = new MTLLoader(manager).parse(await mtl.text(), '');
        materials.preload();
        loader.setMaterials(materials);
      }
      return { scene: loader.parse(await file.text()), animations: [] };
    }
    case 'stl': return single(new (await import('three/addons/loaders/STLLoader.js')).STLLoader().parse(await file.arrayBuffer()));
    default: return single(new (await import('three/addons/loaders/PLYLoader.js')).PLYLoader().parse(await file.arrayBuffer()));
  }
}

/** Older formats describe a shine, GLB a roughness. */
function prepare(scene: THREE.Object3D) {
  const made = new Map<THREE.Material, THREE.Material>();
  const modern = (old: THREE.Material): THREE.Material => {
    if (old instanceof THREE.MeshStandardMaterial) return old;
    let material = made.get(old);
    if (!material) {
      const { color, map = null, normalMap = null, emissive, emissiveMap = null, aoMap = null, alphaMap = null, shininess = 20, opacity, transparent, side, vertexColors, name } = old as THREE.MeshPhongMaterial;
      material = new THREE.MeshStandardMaterial({
        color: color ?? '#cccccc', map, normalMap, emissive: emissive ?? '#000000', emissiveMap, aoMap, alphaMap, opacity, transparent, side, vertexColors, name,
        metalness: 0, roughness: Math.min(1, Math.sqrt(2 / (shininess + 2)) * 1.4),
      });
      made.set(old, material);
    }
    return material;
  };
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) object.material = Array.isArray(object.material) ? object.material.map(modern) : modern(object.material);
  });
}

/** How large a model is, and the animations in its file. */
export async function measure(asset: Asset): Promise<{ scale: Vec; position: Vec; clips: Array<{ name: string; duration: number }>; resized: boolean }> {
  const { scene, animations } = await gltfLoader(host.base).loadAsync(asset.url);
  const box = new THREE.Box3().setFromObject(scene);
  const size = Math.max(...box.getSize(new THREE.Vector3()).toArray());
  // Files from other programs may count in millimetres or centimetres.
  const resized = size > 20 || (size > 0 && size < 0.05);
  const scale = resized ? +(2 / size).toPrecision(4) : 1;
  const middle = box.getCenter(new THREE.Vector3());
  const position: Vec = box.isEmpty() ? [0, 0, 0] : [-middle.x * scale, -box.min.y * scale, -middle.z * scale].map((n) => +n.toFixed(4)) as Vec;
  return { scale: [scale, scale, scale], position, clips: animations.map(({ name, duration }) => ({ name, duration })), resized };
}

/** Copies a material out of a file, so it can be changed. Its pictures become files of their own. */
export async function extract(source: THREE.Material): Promise<Partial<Material>> {
  const from = source as THREE.MeshPhysicalMaterial;
  const saved = new Map<THREE.Texture['source'], number>();
  const picture = async (texture: THREE.Texture | null | undefined, slot: string): Promise<number> => {
    if (!texture?.image) return 0;
    const known = saved.get(texture.source);
    if (known) return known;
    const { width, height } = texture.image as { width: number; height: number };
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(texture.image as CanvasImageSource, 0, 0);
    // Without loss: a normal map is made of directions, not of colours.
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, slot === 'map' ? 'image/webp' : 'image/png', 0.92));
    if (!blob) return 0;
    const { id } = await upload(new File([blob], `${(from.name || 'material').replace(/[^\w-]+/g, '-')}-${slot}.${blob.type.split('/')[1]}`, { type: blob.type }));
    saved.set(texture.source, id);
    return id;
  };
  const maps: Partial<Material> = {};
  for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const) maps[slot] = await picture(from[slot], slot);
  const hex = (color?: THREE.Color) => color ? `#${color.getHexString()}` : '#ffffff';
  const { color, metalness = 0, roughness = 1, opacity = 1, emissive, emissiveIntensity = 1, side, name } = from;
  const glows = !!emissive && emissive.getHex() !== 0;
  return {
    ...maps, name: name || t('Material'), color: hex(color), metalness, roughness, opacity, doubleSided: side === THREE.DoubleSide,
    emissive: glows ? hex(emissive) : '#ffffff', emissiveIntensity: glows ? emissiveIntensity : 0, normalScale: Math.abs(from.normalScale?.x ?? 1),
    ...(from.isMeshPhysicalMaterial && {
      clearcoat: from.clearcoat, clearcoatRoughness: from.clearcoatRoughness, transmission: from.transmission, thickness: from.thickness, ior: from.ior,
      tint: hex(from.attenuationColor), tintDistance: Number.isFinite(from.attenuationDistance) ? from.attenuationDistance : 0,
      sheen: from.sheen, sheenColor: hex(from.sheenColor), sheenRoughness: from.sheenRoughness, iridescence: from.iridescence, anisotropy: from.anisotropy,
    }),
  };
}
