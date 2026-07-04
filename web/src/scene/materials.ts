import * as THREE from 'three';
import type { Asset, Material } from './types';

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'] as const;
const COLOURED = new Set<string>(['map', 'emissiveMap']);

/** The materials of a scene. An object that uses one keeps it, and sees every change of its values. */
export class Materials {
  private made = new Map<string, { json: string; material: THREE.MeshPhysicalMaterial }>();
  private pictures = new Map<string, Promise<THREE.Texture>>();

  constructor(private asset: (id: number) => Asset | undefined, private changed: () => void, private anisotropy: number) {}

  /** Models from files count the rows of a picture from the top, the shapes of three.js from the bottom. So there may be two of each. */
  get(def: Material, model: boolean): THREE.MeshPhysicalMaterial {
    const id = `${def.id} ${model}`;
    const known = this.made.get(id);
    const json = JSON.stringify(def);
    if (known?.json === json) return known.material;
    const material = known?.material ?? new THREE.MeshPhysicalMaterial();
    this.made.set(id, { json, material });

    material.name = def.name;
    material.color.set(def.color);
    material.emissive.set(def.emissive);
    material.sheenColor.set(def.sheenColor);
    material.attenuationColor.set(def.tint);
    material.attenuationDistance = def.tintDistance || Infinity;
    material.normalScale.set(def.normalScale, model ? -def.normalScale : def.normalScale);
    material.transparent = def.opacity < 1 || def.alphaMap > 0;
    material.side = def.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
    material.flatShading = def.flat;
    for (const key of ['metalness', 'roughness', 'opacity', 'clearcoat', 'clearcoatRoughness', 'transmission', 'thickness', 'ior', 'sheen', 'sheenRoughness', 'iridescence', 'anisotropy', 'emissiveIntensity'] as const) {
      material[key] = def[key];
    }
    for (const slot of SLOTS) this.dress(material, slot, def, model);
    material.needsUpdate = true;
    return material;
  }

  private dress(material: THREE.MeshPhysicalMaterial, slot: typeof SLOTS[number], def: Material, model: boolean) {
    const asset = this.asset(def[slot]);
    const old = material[slot];
    const place = (texture: THREE.Texture, { repeat, turn }: Material) => {
      texture.repeat.setScalar(repeat);
      texture.rotation = THREE.MathUtils.degToRad(turn);
    };
    if (!asset) {
      material[slot] = null;
      old?.dispose();
      return;
    }
    if (old && old.userData.url === asset.url) {
      place(old, def);
      return;
    }
    this.picture(asset.url, COLOURED.has(slot), !model).then((picture) => {
      // Meanwhile the material may have been given another picture, or be gone.
      const json = this.made.get(`${def.id} ${model}`)?.json;
      const latest = json ? JSON.parse(json) as Material : null;
      if (latest?.[slot] !== def[slot]) return;
      const texture = picture.clone();
      texture.userData = { url: asset.url };
      place(texture, latest);
      texture.needsUpdate = true;
      material[slot]?.dispose();
      material[slot] = texture;
      material.needsUpdate = true;
      this.changed();
    }, () => console.error('OpenVision: this picture could not be loaded', asset.url));
  }

  private picture(url: string, coloured: boolean, flipY: boolean) {
    const key = `${url} ${coloured} ${flipY}`;
    let picture = this.pictures.get(key);
    if (!picture) {
      picture = new THREE.TextureLoader().loadAsync(url).then((texture) => {
        texture.flipY = flipY;
        texture.colorSpace = coloured ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = this.anisotropy;
        return texture;
      });
      this.pictures.set(key, picture);
    }
    return picture;
  }

  dispose() {
    for (const { material } of this.made.values()) {
      for (const slot of SLOTS) material[slot]?.dispose();
      material.dispose();
    }
    this.made.clear();
  }
}
