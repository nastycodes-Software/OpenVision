/** Light from all around: rooms made of bright planes, skies, or a file. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import type { Environment } from './types';

type Lamp = [strength: number, color: string, position: [number, number, number], size: [number, number]];

/** Softboxes around the middle, in a room of one colour. */
function room(wall: string, brightness: number, lamps: Lamp[]): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(wall).multiplyScalar(brightness);
  for (const [strength, color, position, size] of lamps) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }));
    lamp.position.set(...position);
    lamp.lookAt(0, 0, 0);
    scene.add(lamp);
  }
  return scene;
}

function sky(elevation: number, turbidity: number, rayleigh: number): THREE.Scene {
  const scene = new THREE.Scene();
  const dome = new Sky();
  dome.scale.setScalar(50);
  const values = dome.material.uniforms as Record<string, { value: unknown }>;
  values.turbidity!.value = turbidity;
  values.rayleigh!.value = rayleigh;
  // The disc is too small and bright for reflections; a directional light is the better sun.
  values.showSunDisc!.value = 0;
  (values.sunPosition!.value as THREE.Vector3).setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), Math.PI / 4);
  scene.add(dome);
  return scene;
}

const SCENES: Record<Exclude<Environment, 'file' | 'none'>, () => THREE.Scene> = {
  studio: () => room('#dcdce0', 0.35, [
    [3.2, '#ffffff', [0, 6, 0], [6, 6]], [6, '#fff4e6', [-7, 2, 4], [3, 7]], [5, '#e8f0ff', [7, 1.5, 3], [2, 8]], [3, '#ffffff', [0, 3, -8], [8, 1.2]],
  ]),
  soft: () => room('#f3f1ec', 0.85, [[2.4, '#ffffff', [0, 7, 1], [10, 10]], [1.6, '#fff8ee', [-7, 2, 5], [6, 6]]]),
  room: () => new RoomEnvironment(),
  daylight: () => sky(42, 3, 1),
  sunset: () => sky(3, 8, 2.6),
  night: () => room('#0b1022', 0.5, [[5, '#5b7dff', [-6, 4, -4], [3, 5]], [4, '#ff5fa8', [7, 2, 1], [1.2, 6]], [1.5, '#8fb4ff', [0, 7, 2], [4, 1]]]),
};

export function preset(name: Exclude<Environment, 'file' | 'none'>, generator: THREE.PMREMGenerator) {
  const scene = SCENES[name]();
  // The sky is made for a tone mapping of its own, and far brighter than the rooms.
  const target = generator.fromScene(scene, 0.02, 0.1, 200);
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) { object.geometry.dispose(); (object.material as THREE.Material).dispose(); }
  });
  return target;
}

/** How bright a preset is beside the others. */
export const LEVEL: Record<Environment, number> = { studio: 0.9, soft: 0.8, room: 1, daylight: 0.4, sunset: 1, night: 1, file: 1, none: 0 };
