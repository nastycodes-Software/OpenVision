/** The scene as it is edited: the stage visitors see, with a grid, marks for lights, and handles to move things. */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { Cloud, Crosshair, Lightbulb, MapPin, Sun, type LucideIcon } from 'lucide-react';
import { useEditor } from '@/components/EditorContext';
import { toast } from '@/components/ui/sonner';
import { host } from '@/lib/host';
import { t } from '@/lib/i18n';
import { isLight, nodeOf } from '@/lib/scene';
import { cn } from '@/lib/utils';
import { poseOf, Stage } from '@/scene/stage';
import type { NodeType, Property } from '@/scene/types';

export type Tool = 'translate' | 'rotate' | 'scale';
const PROPERTY: Record<Tool, Property> = { translate: 'position', rotate: 'rotation', scale: 'scale' };
const MARK: Partial<Record<NodeType, LucideIcon>> = { directional: Sun, hemisphere: Cloud, hotspot: MapPin };

interface Helpers { group: THREE.Group; gizmo: TransformControls; box: THREE.Box3Helper; arrow: THREE.ArrowHelper }

/** What the editor adds never appears in a picture. */
export function photograph(stage: Stage, width: number, height: number, type?: string): string {
  const group = stage.scene.getObjectByName('editor');
  const { position, target } = stage.view();
  if (group) group.visible = false;
  stage.fly(stage.content.camera, 0);
  const picture = stage.snapshot(width, height, type);
  stage.fly({ position, target }, 0);
  if (group) group.visible = true;
  stage.invalidate();
  return picture;
}

export function Viewport({ tool, snap, world, onStage, onLoaded }: { tool: Tool; snap: boolean; world: boolean; onStage: (stage: Stage | null) => void; onLoaded: () => void }) {
  const editor = useEditor();
  const { content, assets, selection, stage, clock } = editor;
  const element = useRef<HTMLDivElement>(null);
  const marks = useRef(new Map<string, HTMLElement>());
  const helpers = useRef<Helpers | null>(null);
  const latest = useRef({ editor, tool });
  latest.current = { editor, tool };
  const [failed, setFailed] = useState(false);
  const target = selection?.kind === 'node' ? selection.id : null;

  useEffect(() => {
    let stage: Stage;
    try {
      stage = new Stage(element.current!, latest.current.editor.content, latest.current.editor.assets, {
        base: host.base, free: true,
        onFrame: () => {
          for (const [id, mark] of marks.current) {
            const at = stage?.project(id);
            mark.style.display = at ? '' : 'none';
            if (at) mark.style.transform = `translate(${at.x}px, ${at.y}px)`;
          }
        },
        onError: (asset) => toast.error(t('“{name}” could not be loaded.', { name: asset.name })),
        onLoad: onLoaded,
      });
    } catch (error) {
      console.error(error);
      setFailed(true);
      return;
    }
    const group = new THREE.Group();
    group.name = 'editor';
    const grid = new THREE.GridHelper(20, 20, '#8a857a', '#a9a498');
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    const box = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#ff4a1c'));
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(), 1, '#ff4a1c', 0.16, 0.08);
    box.visible = arrow.visible = false;
    const gizmo = new TransformControls(stage.camera, stage.renderer.domElement);
    group.add(grid, box, arrow, gizmo.getHelper());
    stage.scene.add(group);
    helpers.current = { group, gizmo, box, arrow };

    gizmo.addEventListener('change', () => stage.invalidate(false));
    gizmo.addEventListener('dragging-changed', ({ value }) => { stage.controls.enabled = !value; });
    gizmo.addEventListener('objectChange', () => {
      const { editor: now, tool: used } = latest.current;
      if (now.selection?.kind !== 'node' || !gizmo.object) return;
      const value = poseOf(gizmo.object)[PROPERTY[used] as 'position'];
      now.move(now.selection.id, PROPERTY[used], value.map((number) => +number.toFixed(4)) as typeof value);
    });

    const canvas = stage.renderer.domElement;
    let down: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', ({ clientX: x, clientY: y }) => { down = gizmo.dragging || gizmo.axis ? null : { x, y }; });
    canvas.addEventListener('pointerup', ({ clientX: x, clientY: y, button }) => {
      if (!down || button !== 0 || Math.hypot(x - down.x, y - down.y) > 5) return;
      const { editor: now } = latest.current;
      const chain = stage.pick(x, y);
      const nodes = chain.filter((one) => !one.includes('/'));
      const part = chain.find((one) => one.includes('/'));
      if (now.picking) {
        // Somebody who wants the whole model finds it in the list.
        const answer = part ?? nodes[0];
        if (answer) { now.picking(answer); now.setPicking(null); }
        return;
      }
      if (!chain.length) { now.select(null); return; }
      const chosen = now.selection?.kind === 'node' ? now.selection.id : null;
      // First the outermost, and with each click one level further in.
      const levels = [...nodes].reverse();
      if (part) levels.push(part);
      const at = chosen ? levels.indexOf(chosen) : -1;
      const inside = at < 0 && chosen && nodeOf(chosen) === nodes[0] && part ? part : levels[Math.min(at + 1, levels.length - 1)]!;
      now.select({ kind: 'node', id: inside });
    });
    onStage(stage);
    return () => {
      onStage(null);
      gizmo.dispose();
      helpers.current = null;
      stage.dispose();
    };
  }, [onStage, onLoaded]);

  // After the content, so the handles find what has been built.
  useEffect(() => {
    if (!stage || !helpers.current) return;
    const { gizmo, box, arrow } = helpers.current;
    stage.update(content, assets);
    if (clock) stage.seek(clock.animation, clock.time);
    const object = target ? stage.find(target) : undefined;
    if (!object) gizmo.detach(); else if (gizmo.object !== object) gizmo.attach(object);
    const node = target ? content.nodes.find(({ id }) => id === nodeOf(target)) : undefined;
    const solid = !!object && !!node && !isLight(node.type) && node.type !== 'hotspot';
    box.visible = solid;
    if (solid) box.box.copy(stage.bounds(target!));
    arrow.visible = !!object && !!node && ['directional', 'spot', 'area'].includes(node.type);
    if (arrow.visible) {
      arrow.position.copy(object!.getWorldPosition(new THREE.Vector3()));
      arrow.setDirection(new THREE.Vector3(0, 0, -1).transformDirection(object!.matrixWorld));
    }
    stage.invalidate();
  }, [stage, content, assets, target, clock, editor.loaded]);

  useEffect(() => {
    const gizmo = helpers.current?.gizmo;
    if (!gizmo) return;
    gizmo.setMode(tool);
    gizmo.setSpace(world && tool !== 'scale' ? 'world' : 'local');
    gizmo.setTranslationSnap(snap ? 0.1 : null);
    gizmo.setRotationSnap(snap ? THREE.MathUtils.degToRad(15) : null);
    gizmo.setScaleSnap(snap ? 0.1 : null);
    gizmo.size = 0.85;
  }, [stage, tool, snap, world]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div ref={element} className={cn('absolute inset-0', editor.picking && 'cursor-crosshair')} />
      {failed && <p role="alert" className="absolute inset-0 grid place-content-center p-8 text-center">{t('This browser cannot draw the scene because WebGL is switched off.')}</p>}
      <div className="pointer-events-none absolute inset-0">
        {content.nodes.filter(({ type }) => isLight(type) || type === 'hotspot').map(({ id, type, name }) => {
          const Icon = MARK[type] ?? Lightbulb;
          return (
            <button
              key={id} type="button" title={name} aria-label={name} tabIndex={-1} ref={(mark) => { if (mark) marks.current.set(id, mark); else marks.current.delete(id); }}
              onClick={() => editor.select({ kind: 'node', id })}
              className={cn('pointer-events-auto absolute -left-3 -top-3 grid size-6 place-items-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg)] text-[var(--color-fg)] opacity-80 hover:opacity-100', target === id && 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-foreground)] opacity-100')}
            ><Icon className="size-3.5" /></button>
          );
        })}
      </div>
      {editor.picking && <p role="status" className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--color-ink)] px-3 py-1.5 text-xs text-[var(--color-ink-foreground)]"><Crosshair className="size-3.5" />{t('Click an object in the scene. Esc cancels.')}</p>}
    </div>
  );
}
