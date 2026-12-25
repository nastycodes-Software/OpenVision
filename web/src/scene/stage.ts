/** The scene itself: builds what the content describes, keeps it in line with changes, moves and draws it. Visitors and the editor share it. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { clone as cloneWithBones } from 'three/addons/utils/SkeletonUtils.js';
import { advance, sample, type Playhead } from './animate';
import { LEVEL, preset } from './environment';
import { Materials } from './materials';
import type { Action, Animation, Asset, Content, Material, Node, Pose, Target, Vec } from './types';

const { degToRad, radToDeg } = THREE.MathUtils;
const TONES = { neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, none: THREE.NoToneMapping };

export interface PartInfo { key: string; name: string; mesh: boolean; children: PartInfo[] }
interface Origin extends Pose { visible: boolean; material?: THREE.Material | THREE.Material[] }
interface Entry { node: Node; key: string; object: THREE.Object3D; parts: Map<string, { object: THREE.Object3D; origin: Origin }>; clips: THREE.AnimationClip[]; bound: Map<string, Array<(time: number) => void>> }

export interface StageOptions {
  base: string;
  /** For the editor: the camera goes anywhere, whatever visitors may do. */
  free?: boolean;
  /** Before each frame that is drawn. */
  onFrame?: () => void;
  onEnd?: (animation: string) => void;
  onError?: (asset: Asset) => void;
  /** A model has arrived. */
  onLoad?: () => void;
}

const vec = ({ x, y, z }: { x: number; y: number; z: number }): Vec => [x, y, z];
export const poseOf = (object: THREE.Object3D): Pose => ({
  position: vec(object.position), rotation: [radToDeg(object.rotation.x), radToDeg(object.rotation.y), radToDeg(object.rotation.z)], scale: vec(object.scale),
});
const setPose = (object: THREE.Object3D, { position, rotation, scale }: Pose) => {
  object.position.set(...position);
  object.rotation.set(degToRad(rotation[0]), degToRad(rotation[1]), degToRad(rotation[2]));
  object.scale.set(...scale);
};
/** Names from files may hold anything. Without these characters they are safe in every place they are stored. */
const partKey = (name: string) => name.replace(/[<>&"'\\/%\x00-\x1f\s]+/g, '_').slice(0, 180);
const isMesh = (object: THREE.Object3D): object is THREE.Mesh => (object as THREE.Mesh).isMesh;

let areaLights = false;

export function gltfLoader(base: string): GLTFLoader {
  return new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${base}draco/`)).setMeshoptDecoder(MeshoptDecoder);
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera();
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  /** What actions have changed for as long as the page is open. */
  readonly state = { visible: new Map<Target, boolean>(), material: new Map<Target, string>() };
  content: Content;

  private entries = new Map<string, Entry>();
  private defs = new Map<string, Material>();
  private assets = new Map<number, Asset>();
  private models = new Map<string, Promise<GLTF>>();
  private loading = new Set<Promise<unknown>>();
  private heads = new Map<string, Playhead>();
  private materials: Materials;
  private generator: THREE.PMREMGenerator;
  private environment: { key: string; target?: { texture: THREE.Texture; dispose(): void } } = { key: '' };
  /** Without effects the scene is drawn here and then copied: with the antialiasing of the canvas itself, NVIDIA cards leave out surfaces.
   * three.js only draws finished colours, as on a canvas, into a target that is marked like this. */
  private picture = Object.assign(new THREE.WebGLRenderTarget(1, 1, { samples: 4, internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace }), { isXRRenderTarget: true });
  private copy = new FullScreenQuad(new THREE.ShaderMaterial({ ...CopyShader, uniforms: { tDiffuse: { value: this.picture.texture }, opacity: { value: 1 } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false }));
  private composer: { key: string; it: EffectComposer; ao?: GTAOPass; bloom?: UnrealBloomPass } | null = null;
  private ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ depthWrite: false }));
  private loader: GLTFLoader;
  private flight: { from: THREE.Spherical; to: THREE.Spherical; a: THREE.Vector3; b: THREE.Vector3; time: number; duration: number } | null = null;
  private frame = 0;
  private last = 0;
  private awake = true;
  private dirty = true;
  private shadows = true;
  private reach = new THREE.Sphere();
  private gone = false;
  private watcher: ResizeObserver;
  private size = { width: 0, height: 0 };

  constructor(private host: HTMLElement, content: Content, assets: Asset[], private options: StageOptions) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    host.append(this.renderer.domElement);
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    this.generator = new THREE.PMREMGenerator(this.renderer);
    this.materials = new Materials((id) => this.assets.get(id), () => this.invalidate(), Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.loader = gltfLoader(options.base);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.addEventListener('change', () => this.invalidate(false));
    this.controls.addEventListener('start', () => { this.flight = null; });
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.content = content;
    this.update(content, assets);
    this.home();
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(host);
    this.resize();
  }

  // ── Content ─────────────────────────────────────────────────

  update(content: Content, assets: Asset[]) {
    const before = this.content;
    this.content = content;
    this.assets = new Map(assets.map((asset) => [asset.id, asset]));
    this.defs = new Map(content.materials.map((material) => [material.id, material]));

    const ids = new Set(content.nodes.map(({ id }) => id));
    for (const [id, entry] of this.entries) if (!ids.has(id)) this.remove(id, entry);
    for (const node of content.nodes) {
      const asset = this.assets.get(node.asset);
      const key = JSON.stringify([node.type, node.type === 'model' ? asset?.url : 0, node.shape]);
      const entry = this.entries.get(node.id);
      if (entry?.key === key) {
        entry.node = node;
      } else {
        if (entry) this.remove(node.id, entry);
        this.entries.set(node.id, this.build(node, key, asset));
      }
    }
    for (const { node, object } of this.entries.values()) {
      const parent = this.entries.get(node.parent)?.object ?? this.scene;
      if (object.parent !== parent) parent.add(object);
    }
    for (const id of this.heads.keys()) if (!content.animations.some((animation) => animation.id === id)) this.heads.delete(id);
    for (const entry of this.entries.values()) entry.bound.clear();

    this.look();
    if (content.camera !== before.camera) this.setControls();
    this.apply();
  }

  private build(node: Node, key: string, asset?: Asset): Entry {
    const entry: Entry = { node, key, object: this.make(node), parts: new Map(), clips: [], bound: new Map() };
    entry.object.userData.target = node.id;
    if (node.type === 'model' && asset) {
      this.track(this.model(asset).then((gltf) => {
        if (this.entries.get(node.id) !== entry) return;
        this.fill(entry, gltf);
        this.apply();
        this.options.onLoad?.();
      }, () => this.options.onError?.(asset)));
    }
    return entry;
  }

  private make({ type, shape, light }: Node): THREE.Object3D {
    const { width, height, depth, radius, top, tube, bevel, segments } = shape;
    const mesh = (geometry: THREE.BufferGeometry) => new THREE.Mesh(geometry);
    const aimed = <T extends THREE.DirectionalLight | THREE.SpotLight>(it: T) => {
      // It shines where its own −Z points, so turning it turns the light.
      it.target.position.set(0, 0, -1);
      it.add(it.target);
      return it;
    };
    const rounding = Math.min(bevel, width / 2, height / 2, depth / 2);
    switch (type) {
      case 'box': return mesh(rounding > 0 ? new RoundedBoxGeometry(width, height, depth, 5, rounding) : new THREE.BoxGeometry(width, height, depth));
      case 'sphere': return mesh(new THREE.SphereGeometry(radius, segments, Math.max(2, Math.round(segments / 2))));
      case 'cylinder': return mesh(new THREE.CylinderGeometry(top, radius, height, segments));
      case 'cone': return mesh(new THREE.ConeGeometry(radius, height, segments));
      case 'torus': return mesh(new THREE.TorusGeometry(radius, tube, Math.max(8, Math.round(segments / 2)), segments));
      case 'capsule': return mesh(new THREE.CapsuleGeometry(radius, height, 12, segments));
      case 'plane': return mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2));
      case 'directional': return aimed(new THREE.DirectionalLight());
      case 'spot': return aimed(new THREE.SpotLight());
      case 'point': return new THREE.PointLight();
      case 'hemisphere': return new THREE.HemisphereLight();
      case 'area':
        if (!areaLights) { RectAreaLightUniformsLib.init(); areaLights = true; }
        return new THREE.RectAreaLight(light.color, light.intensity, light.width, light.height);
      default: return new THREE.Group();
    }
  }

  private model(asset: Asset): Promise<GLTF> {
    let model = this.models.get(asset.url);
    if (!model) {
      model = this.loader.loadAsync(asset.url);
      this.models.set(asset.url, model);
      // Another attempt may work.
      model.catch(() => this.models.delete(asset.url));
    }
    return model;
  }

  private fill(entry: Entry, gltf: GLTF) {
    const root = cloneWithBones(gltf.scene);
    root.traverse((object) => {
      if (object === root) return;
      const name = partKey(object.name) || `part_${entry.parts.size + 1}`;
      let key = name;
      for (let n = 2; entry.parts.has(key); n++) key = `${name}#${n}`;
      object.userData = { target: `${entry.node.id}/${key}`, part: key };
      // Lights and cameras of the file would mix with those of the scene.
      const visible = object.visible && !(object as THREE.Light).isLight;
      entry.parts.set(key, { object, origin: { ...poseOf(object), visible, material: isMesh(object) ? object.material : undefined } });
    });
    entry.object.add(root);
    entry.clips = gltf.animations;
  }

  private remove(id: string, { object, node }: Entry) {
    // Its children belong to nodes of their own.
    for (const child of [...object.children]) if (this.entries.has(child.userData.target)) this.scene.add(child);
    object.removeFromParent();
    if (node.type !== 'model' && isMesh(object)) object.geometry.dispose();
    (object as THREE.Light).isLight && (object as THREE.Light).dispose();
    this.entries.delete(id);
  }

  private track(work: Promise<unknown>) {
    this.loading.add(work);
    void work.finally(() => this.loading.delete(work));
  }

  /** Until every model has arrived, or has failed to. */
  async ready() {
    while (this.loading.size) await Promise.allSettled([...this.loading]);
  }

  // ── Look ────────────────────────────────────────────────────

  private look() {
    const { environment, render } = this.content;
    const { scene, renderer } = this;
    const file = environment.preset === 'file' ? this.assets.get(environment.file) : undefined;
    const key = file ? file.url : environment.preset;
    if (key !== this.environment.key) {
      const old = this.environment.target;
      this.environment = { key };
      const use = (target?: { texture: THREE.Texture; dispose(): void }) => {
        old?.dispose();
        this.environment.target = target;
        this.surround();
      };
      if (file) {
        const loader = /\.exr($|\?)/i.test(file.url) ? new EXRLoader() : new HDRLoader();
        this.track(loader.loadAsync(file.url).then((texture: THREE.Texture) => {
          if (this.environment.key === key && !this.gone) use(this.generator.fromEquirectangular(texture));
          texture.dispose();
        }, () => { use(); this.options.onError?.(file); }));
      } else {
        use(environment.preset === 'none' || environment.preset === 'file' ? undefined : preset(environment.preset, this.generator));
      }
    }
    this.surround();
    renderer.toneMapping = TONES[render.toneMapping];
    renderer.toneMappingExposure = render.exposure;
    renderer.shadowMap.enabled = render.shadows;
    scene.fog = render.fog ? new THREE.Fog(render.fogColor, render.fogNear, render.fogFar) : null;
    this.ground.visible = render.ground && render.shadows;
    (this.ground.material as THREE.ShadowMaterial).opacity = render.groundOpacity;
    this.effects();
  }

  private surround() {
    const { environment } = this.content;
    const { scene } = this;
    const texture = this.environment.target?.texture ?? null;
    scene.environment = texture;
    scene.environmentIntensity = scene.backgroundIntensity = environment.intensity * LEVEL[environment.preset];
    scene.environmentRotation.y = scene.backgroundRotation.y = degToRad(environment.rotation);
    scene.background = environment.background === 'environment' ? texture : null;
    scene.backgroundBlurriness = environment.blur;
    // A colour of the page itself: no tone mapping changes it, and effects do not either.
    this.renderer.domElement.style.background = environment.background === 'transparent' ? '' : environment.color;
    this.invalidate();
  }

  private effects() {
    const { ao, aoIntensity, aoRadius, bloom, bloomRadius, bloomThreshold } = this.content.render;
    const { width, height } = this.size;
    const key = `${ao} ${bloom > 0}`;
    if (!ao && bloom <= 0) {
      this.dropEffects();
      return;
    }
    if (this.composer?.key !== key) {
      this.dropEffects();
      this.picture.dispose();
      const it = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
      it.addPass(new RenderPass(this.scene, this.camera));
      this.composer = { key, it };
      if (ao) it.addPass(this.composer.ao = new GTAOPass(this.scene, this.camera, 1, 1));
      if (bloom > 0) it.addPass(this.composer.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 1, 0, 0));
      it.addPass(new OutputPass());
      it.setPixelRatio(this.renderer.getPixelRatio());
      if (width) it.setSize(width, height);
    }
    if (this.composer.ao) {
      this.composer.ao.blendIntensity = aoIntensity;
      this.composer.ao.updateGtaoMaterial({ radius: aoRadius, distanceExponent: 1, thickness: 1, scale: 1, samples: 16 });
    }
    if (this.composer.bloom) Object.assign(this.composer.bloom, { strength: bloom, radius: bloomRadius, threshold: bloomThreshold });
  }

  private dropEffects() {
    for (const pass of this.composer?.it.passes ?? []) pass.dispose();
    this.composer?.it.dispose();
    this.composer = null;
  }

  // ── State ───────────────────────────────────────────────────

  /** Puts everything where it belongs: the content, then what actions have changed, then the animations. */
  apply() {
    const { state } = this;
    for (const [id, entry] of this.entries) {
      const { node, object } = entry;
      setPose(object, node);
      object.visible = state.visible.get(id) ?? node.visible;
      const material = state.material.get(id) ?? node.material;
      if (node.type === 'model') {
        for (const child of object.children) if (!child.userData.target) this.dress(entry, child, material);
      } else if (isMesh(object)) {
        const def = this.defs.get(material);
        object.material = def ? this.materials.get(def, false) : PLAIN;
        object.castShadow = node.castShadow;
        object.receiveShadow = node.receiveShadow;
      } else if ((object as THREE.Light).isLight) {
        this.light(object as THREE.Light, node, this.content.render);
      }
    }
    for (const { id } of this.content.animations) if (this.heads.has(id)) this.show(id, false);
    this.scene.updateMatrixWorld(true);
    this.reach.makeEmpty();
    this.invalidate();
  }

  private dress(entry: Entry, object: THREE.Object3D, material: string) {
    const key = object.userData.part as string | undefined;
    const origin = key === undefined ? undefined : entry.parts.get(key)?.origin;
    if (origin) {
      const part = entry.node.parts[key!];
      const target = `${entry.node.id}/${key}`;
      setPose(object, { ...origin, ...part });
      object.visible = this.state.visible.get(target) ?? part?.visible ?? origin.visible;
      material = this.state.material.get(target) ?? (part?.material || material);
    }
    if (isMesh(object)) {
      const def = this.defs.get(material);
      object.material = def ? this.materials.get(def, true) : origin!.material!;
      object.castShadow = entry.node.castShadow;
      object.receiveShadow = entry.node.receiveShadow;
    }
    for (const child of object.children) this.dress(entry, child, material);
  }

  private light(light: THREE.Light, { light: def, castShadow }: Node, { shadows, shadowSize: size, shadowSoftness: softness }: Content['render']) {
    light.color.set(def.color);
    light.intensity = def.intensity;
    if (light instanceof THREE.HemisphereLight) light.groundColor.set(def.ground);
    if (light instanceof THREE.RectAreaLight) { light.width = def.width; light.height = def.height; }
    if (light instanceof THREE.PointLight || light instanceof THREE.SpotLight) light.distance = def.distance;
    if (light instanceof THREE.SpotLight) { light.angle = degToRad(def.angle); light.penumbra = def.penumbra; }
    const { shadow } = light as THREE.DirectionalLight;
    if (!shadow) return;
    light.castShadow = castShadow && shadows;
    // Six pictures for a light in all directions.
    const edge = light instanceof THREE.PointLight ? size / 2 : size;
    if (shadow.mapSize.x !== edge) {
      shadow.mapSize.setScalar(edge);
      shadow.map?.dispose();
      shadow.map = null;
    }
    // In texels, and the same width whatever the resolution.
    shadow.radius = 1 + (softness * edge) / 48;
  }

  /** All of the resolution for what is there, wherever the light stands. */
  private fitShadows() {
    this.scene.updateMatrixWorld();
    // It grows with what moves, and does not shrink again meanwhile: shadows would flicker.
    const sphere = this.reach.union(this.bounds().getBoundingSphere(new THREE.Sphere()));
    const radius = Math.max(sphere.radius, 0.01);
    this.ground.scale.setScalar(radius * 40);
    this.ground.position.y = -radius * 0.0005;
    this.camera.near = Math.max(radius / 200, 0.001);
    this.camera.far = Math.max(radius * 60, this.content.camera.maxDistance * 3);
    this.camera.updateProjectionMatrix();
    for (const { object } of this.entries.values()) {
      if (object instanceof THREE.DirectionalLight) {
        const { shadow } = object;
        const view = new THREE.Object3D();
        const from = object.getWorldPosition(new THREE.Vector3()), to = object.target.getWorldPosition(new THREE.Vector3());
        // As the shadow camera will look: a camera sees along −Z.
        view.position.copy(from);
        view.lookAt(from.clone().multiplyScalar(2).sub(to));
        view.updateMatrixWorld();
        const middle = view.worldToLocal(sphere.center.clone());
        Object.assign(shadow.camera, { left: middle.x - radius, right: middle.x + radius, bottom: middle.y - radius, top: middle.y + radius, near: -middle.z - radius * 2, far: -middle.z + radius * 2 });
        shadow.camera.updateProjectionMatrix();
        shadow.normalBias = (radius * 2 / shadow.mapSize.x) * 1.5;
        shadow.bias = -0.0004;
      } else if (object instanceof THREE.SpotLight || object instanceof THREE.PointLight) {
        const reach = object.getWorldPosition(new THREE.Vector3()).distanceTo(sphere.center) + radius * 2;
        object.shadow.camera.near = reach / 500;
        object.shadow.camera.far = reach;
        object.shadow.camera.updateProjectionMatrix();
        object.shadow.normalBias = reach / 1500;
        object.shadow.bias = -0.0008;
      }
    }
  }

  // ── Animations ──────────────────────────────────────────────

  private animation = (id: string) => this.content.animations.find((animation) => animation.id === id);

  play(id: string, mode: Action['mode'] = 'forward') {
    const animation = this.animation(id);
    if (!animation) return;
    if (mode === 'stop') {
      this.rewind(id);
      return;
    }
    const known = this.heads.get(id);
    const head = known ?? { time: 0, direction: 1, playing: false };
    if (animation.loop !== 'once') {
      head.playing = mode !== 'toggle' || !head.playing;
      if (mode !== 'toggle') head.direction = mode === 'backward' ? -1 : 1;
    } else {
      const forward = mode === 'forward' || (mode === 'toggle' && (!known || head.direction === -1));
      if (mode === 'forward' && head.time >= animation.duration) head.time = 0;
      head.direction = forward ? 1 : -1;
      head.playing = true;
    }
    this.heads.set(id, head);
    this.invalidate();
  }

  /** As if it had never been played. */
  rewind(id: string) {
    if (this.heads.delete(id)) this.apply();
  }

  seek(id: string, time: number) {
    if (!this.animation(id)) return;
    this.heads.set(id, { time, direction: 1, playing: false });
    this.show(id, true);
    this.invalidate();
  }

  head = (id: string): Readonly<Playhead> | undefined => this.heads.get(id);

  private show(id: string, camera: boolean) {
    const animation = this.animation(id)!;
    const { time } = this.heads.get(id)!;
    if (animation.kind === 'clip') {
      for (const set of this.bind(animation)) set(time);
      return;
    }
    for (const { target, property, keys } of animation.tracks) {
      const value = sample(keys, time);
      if (!value) continue;
      if (target === 'camera') {
        // Afterwards the visitor may look around, so it is only moved while the animation moves.
        if (!camera) continue;
        if (property === 'position') this.camera.position.set(...value);
        if (property === 'target') this.controls.target.set(...value);
        if (property === 'fov') this.setFov(value[0]);
        this.camera.lookAt(this.controls.target);
        continue;
      }
      const object = this.find(target);
      if (!object) continue;
      if (property === 'position' || property === 'scale') object[property].set(...value);
      if (property === 'rotation') object.rotation.set(degToRad(value[0]), degToRad(value[1]), degToRad(value[2]));
      if (property === 'intensity' && (object as THREE.Light).isLight) (object as THREE.Light).intensity = value[0];
    }
  }

  /** An animation from the file. three.js has a mixer for these, but it does not notice when something else has moved the parts. */
  private bind(animation: Animation) {
    const entry = this.entries.get(animation.node);
    if (!entry) return [];
    let bound = entry.bound.get(animation.id);
    if (!bound && entry.parts.size) {
      const root = entry.object.children.find((child) => !child.userData.target)!;
      bound = (entry.clips.find(({ name }) => name === animation.clip)?.tracks ?? []).map((track) => {
        const binding = THREE.PropertyBinding.create(root, track.name) as unknown as { setValue(values: ArrayLike<number>, offset: number): void };
        const interpolant = (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant();
        return (time: number) => binding.setValue(interpolant.evaluate(time) as ArrayLike<number>, 0);
      });
      entry.bound.set(animation.id, bound);
    }
    return bound ?? [];
  }

  // ── Camera ──────────────────────────────────────────────────

  private setControls() {
    const { camera } = this.content;
    const { controls } = this;
    controls.enableRotate = camera.orbit;
    controls.enableZoom = camera.zoom;
    controls.enablePan = camera.pan;
    controls.autoRotate = camera.autoRotate && !calm();
    controls.autoRotateSpeed = camera.autoRotateSpeed;
    controls.minDistance = Math.min(camera.minDistance, camera.maxDistance);
    controls.maxDistance = camera.maxDistance;
    controls.minPolarAngle = degToRad(Math.min(camera.minPolar, camera.maxPolar));
    controls.maxPolarAngle = degToRad(camera.maxPolar);
    this.setFov(camera.fov);
    if (this.options.free) Object.assign(controls, { enableRotate: true, enableZoom: true, enablePan: true, autoRotate: false, minDistance: 0.01, maxDistance: Infinity, minPolarAngle: 0, maxPolarAngle: Math.PI });
  }

  private fov = 35;
  private setFov(fov: number) {
    this.fov = fov;
    const { width, height } = this.size;
    // In a window higher than wide, the sides stay in view.
    const wide = Math.max(1, 1.15 / (width && height ? width / height : 2));
    this.camera.fov = radToDeg(2 * Math.atan(Math.tan(degToRad(fov) / 2) * wide));
    this.camera.updateProjectionMatrix();
  }

  home(seconds = 0) {
    this.setControls();
    this.fly(this.content.camera, seconds);
  }

  /** Around the target rather than straight ahead, which could lead through it. */
  fly({ position, target }: { position: Vec; target: Vec }, seconds = 1.1) {
    const { camera, controls } = this;
    const a = controls.target.clone(), b = new THREE.Vector3(...target);
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(a));
    const to = new THREE.Spherical().setFromVector3(new THREE.Vector3(...position).sub(b));
    from.theta += Math.round((to.theta - from.theta) / (2 * Math.PI)) * 2 * Math.PI;
    this.flight = { from, to, a, b, time: 0, duration: calm() ? 0 : seconds };
    if (!this.flight.duration) this.travel(0);
    this.invalidate(false);
  }

  private travel(delta: number) {
    const flight = this.flight!;
    flight.time += delta;
    const x = flight.duration ? Math.min(1, flight.time / flight.duration) : 1;
    const k = x * x * (3 - 2 * x);
    const mix = (key: 'radius' | 'phi' | 'theta') => flight.from[key] + (flight.to[key] - flight.from[key]) * k;
    this.controls.target.lerpVectors(flight.a, flight.b, k);
    this.camera.position.setFromSpherical(new THREE.Spherical(mix('radius'), mix('phi'), mix('theta'))).add(this.controls.target);
    this.camera.lookAt(this.controls.target);
    if (x === 1) this.flight = null;
  }

  view = (): { position: Vec; target: Vec } => ({ position: vec(this.camera.position), target: vec(this.controls.target) });

  // ── Looking things up ───────────────────────────────────────

  find(target: Target): THREE.Object3D | undefined {
    const slash = target.indexOf('/');
    return slash < 0 ? this.entries.get(target)?.object : this.entries.get(target.slice(0, slash))?.parts.get(target.slice(slash + 1))?.object;
  }

  /** Where the content puts it, without animations. */
  basePose(target: Target): Pose | undefined {
    const slash = target.indexOf('/');
    if (slash < 0) return this.entries.get(target)?.node;
    const entry = this.entries.get(target.slice(0, slash));
    const key = target.slice(slash + 1);
    const origin = entry?.parts.get(key)?.origin;
    return origin && { ...origin, ...entry!.node.parts[key] };
  }

  /** The same place, seen from inside another node, or from the scene. */
  poseIn(id: string, parent: string): Pose | undefined {
    const object = this.entries.get(id)?.object;
    if (!object) return undefined;
    const outer = this.entries.get(parent)?.object ?? this.scene;
    outer.updateWorldMatrix(true, false);
    const seen = new THREE.Object3D();
    outer.matrixWorld.clone().invert().multiply(object.matrixWorld).decompose(seen.position, seen.quaternion, seen.scale);
    return poseOf(seen);
  }

  /** The material a model or part has in its file, if it is the same everywhere. */
  original(target: Target): THREE.Material | undefined {
    const slash = target.indexOf('/');
    const entry = this.entries.get(slash < 0 ? target : target.slice(0, slash));
    const parts = [...entry?.parts.entries() ?? []];
    const start = slash < 0 ? entry?.object : this.find(target);
    const found = new Set(parts.filter(([, { object }]) => {
      for (let at: THREE.Object3D | null = object; at; at = at.parent) if (at === start) return true;
      return false;
    }).flatMap(([, { origin }]) => origin.material ?? []));
    return found.size === 1 ? [...found][0] : undefined;
  }

  clips = (id: string): Array<{ name: string; duration: number }> => (this.entries.get(id)?.clips ?? []).map(({ name, duration }) => ({ name, duration }));

  parts(id: string): PartInfo[] {
    const entry = this.entries.get(id);
    const list = (object: THREE.Object3D): PartInfo[] => object.children
      .filter((child) => child.userData.part !== undefined && !(child as THREE.Bone).isBone && !(child as THREE.Light).isLight && !(child as THREE.Camera).isCamera)
      .map((child) => ({ key: child.userData.part as string, name: child.name || (child.userData.part as string), mesh: isMesh(child), children: list(child) }));
    return (entry?.object.children ?? []).filter((child) => !child.userData.target).flatMap(list);
  }

  bounds(target?: Target): THREE.Box3 {
    const box = new THREE.Box3();
    const add = (object: THREE.Object3D) => {
      if (!object.visible) return;
      if (isMesh(object)) box.expandByObject(object);
      else object.children.forEach(add);
    };
    if (target) { const object = this.find(target); if (object) add(object); } else for (const { object } of this.entries.values()) if (object.parent === this.scene) add(object);
    if (box.isEmpty()) box.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
    return box;
  }

  /** What lies under a point of the window: the smallest part first, then what it belongs to. */
  pick(x: number, y: number): Target[] {
    const box = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), this.camera);
    const roots = [...this.entries.values()].map(({ object }) => object).filter(({ parent }) => parent === this.scene);
    for (const { object } of ray.intersectObjects(roots, true)) {
      if (!isMesh(object)) continue;
      const chain: Target[] = [];
      let visible = true;
      for (let at: THREE.Object3D | null = object; at; at = at.parent) {
        visible &&= at.visible;
        if (at.userData.target) chain.push(at.userData.target);
      }
      if (visible && chain.length) return chain;
    }
    return [];
  }

  shown(target: Target): boolean {
    const object = this.find(target);
    for (let at: THREE.Object3D | null = object ?? null; at; at = at.parent) if (!at.visible) return false;
    return !!object;
  }

  /** Where in the canvas something is, or null if it cannot be seen. */
  project(target: Target): { x: number; y: number } | null {
    if (!this.shown(target)) return null;
    const point = this.find(target)?.getWorldPosition(new THREE.Vector3()).project(this.camera);
    if (!point || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null;
    return { x: (point.x + 1) / 2 * this.size.width, y: (1 - point.y) / 2 * this.size.height };
  }

  // ── Drawing ─────────────────────────────────────────────────

  /** Draws only when something has changed, so a scene at rest costs nothing. */
  invalidate(shadows = true) {
    this.dirty = true;
    this.shadows ||= shadows;
    if (!this.frame && this.awake && !this.gone) this.frame = requestAnimationFrame(this.tick);
  }

  /** Whether anybody can see it. */
  wake(awake: boolean) {
    this.awake = awake;
    this.last = 0;
    if (awake) this.invalidate(false);
  }

  private tick = (now: number) => {
    this.frame = 0;
    const delta = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    let moving = false;
    const ended: string[] = [];
    for (const [id, head] of this.heads) {
      if (!head.playing) continue;
      if (advance(head, this.animation(id)!, delta)) ended.push(id);
      this.show(id, true);
      this.dirty = this.shadows = moving = true;
    }
    if (this.flight) {
      this.travel(delta);
      this.dirty = moving = true;
    }
    if (this.controls.enabled && this.controls.update(delta)) this.dirty = moving = true;
    if (this.controls.autoRotate) moving = true;
    if (this.dirty) {
      this.dirty = false;
      this.draw();
    }
    if (moving || this.dirty) this.invalidateLater(); else this.last = 0;
    ended.forEach((id) => this.options.onEnd?.(id));
  };

  private invalidateLater() {
    if (!this.frame && this.awake && !this.gone) this.frame = requestAnimationFrame(this.tick);
  }

  private draw() {
    if (!this.size.width) return;
    this.options.onFrame?.();
    if (this.shadows) this.fitShadows();
    this.renderer.shadowMap.needsUpdate = this.shadows;
    this.shadows = false;
    if (this.composer) {
      this.composer.it.render(0);
      return;
    }
    const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.picture.setSize(x, y);
    this.renderer.setRenderTarget(this.picture);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.copy.render(this.renderer);
  }

  private resize(width = this.host.clientWidth, height = this.host.clientHeight) {
    if (!width || !height || (width === this.size.width && height === this.size.height)) return;
    this.size = { width, height };
    this.renderer.setSize(width, height, false);
    this.composer?.it.setSize(width, height);
    this.camera.aspect = width / height;
    this.setFov(this.fov);
    this.invalidate(false);
    // At once: the new canvas is empty until it is drawn.
    this.draw();
  }

  /** A picture of the scene as it is now. */
  snapshot(width: number, height: number, type = 'image/webp', quality = 0.82): string {
    const { size } = this;
    const ratio = this.renderer.getPixelRatio();
    const picture = document.createElement('canvas');
    picture.width = width;
    picture.height = height;
    const context = picture.getContext('2d')!;
    const { background, color } = this.content.environment;
    if (background !== 'transparent' || type === 'image/jpeg') {
      context.fillStyle = background === 'transparent' ? '#ffffff' : color;
      context.fillRect(0, 0, width, height);
    }
    this.renderer.setPixelRatio(1);
    this.composer?.it.setPixelRatio(1);
    this.resize(width, height);
    this.shadows = true;
    this.draw();
    context.drawImage(this.renderer.domElement, 0, 0, width, height);
    this.renderer.setPixelRatio(ratio);
    this.composer?.it.setPixelRatio(ratio);
    this.size = { width: 0, height: 0 };
    this.resize(size.width, size.height);
    return picture.toDataURL(type, quality);
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.watcher.disconnect();
    this.controls.dispose();
    for (const [id, entry] of [...this.entries]) this.remove(id, entry);
    for (const model of this.models.values()) {
      void model.then(({ scene }) => scene.traverse((object) => {
        if (!isMesh(object)) return;
        object.geometry.dispose();
        for (const material of [object.material].flat()) material.dispose();
      }), () => undefined);
    }
    this.materials.dispose();
    this.environment.target?.dispose();
    this.generator.dispose();
    this.dropEffects();
    this.picture.dispose();
    this.copy.material.dispose();
    this.copy.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** For objects without a material. */
const PLAIN = new THREE.MeshStandardMaterial({ color: '#bfbcb5', roughness: 0.6 });

/** Whether the visitor has asked their system for less motion. */
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
