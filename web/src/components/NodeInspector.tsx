import { useMemo, useState } from 'react';
import { Crosshair, Diamond, Pipette, Plus } from 'lucide-react';
import { Hint, IconButton, Section } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { bind, Color, NumberInput, Pick, Range, Row, Text, Toggle, Vector } from '@/components/controls';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { message, request } from '@/lib/api';
import { t, type Key } from '@/lib/i18n';
import { aim, family, isLight, isShape, keyAt, newMaterial, nodeOf, NODE_NAMES, partOf, ruleOf, trackOf, withNode, withTarget } from '@/lib/scene';
import { cn } from '@/lib/utils';
import type { Node, NodeType, Property, Target } from '@/scene/types';

const SHAPE: Partial<Record<NodeType, Array<[keyof Node['shape'], Key]>>> = {
  box: [['width', 'Width'], ['height', 'Height'], ['depth', 'Depth'], ['bevel', 'Rounding']], sphere: [['radius', 'Radius'], ['segments', 'Segments']],
  cylinder: [['radius', 'Radius below'], ['top', 'Radius above'], ['height', 'Height'], ['segments', 'Segments']], cone: [['radius', 'Radius'], ['height', 'Height'], ['segments', 'Segments']],
  torus: [['radius', 'Radius'], ['tube', 'Thickness'], ['segments', 'Segments']], capsule: [['radius', 'Radius'], ['height', 'Height'], ['segments', 'Segments']], plane: [['width', 'Width'], ['depth', 'Depth']],
};

/** Sets a key at the time of the timeline. Only there while the timeline is open. */
export function KeyButton({ target, property }: { target: Target; property: Property }) {
  const { clock, content, setKey, valueOf } = useEditor();
  const animation = content.animations.find(({ id }) => id === clock?.animation);
  if (!clock || animation?.kind !== 'keys') return null;
  const set = !!keyAt(trackOf(animation, target, property), clock.time);
  return <IconButton icon={Diamond} label={t('Set a key at this time')} aria-pressed={set} className={cn('!size-5 [&_svg]:!size-3', set && 'text-[var(--color-accent)] [&_svg]:fill-current')} onClick={() => setKey(target, property, valueOf(target, property))} />;
}

export function MaterialPick({ value, onChange, empty, label = t('Material') }: { value: string; onChange: (id: string) => void; empty: string; label?: string }) {
  const { content } = useEditor();
  return <Pick label={label} value={value} onChange={onChange} options={[['', empty], ...content.materials.map(({ id, name }): [string, string] => [id, name || id])]} />;
}

export function NodeInspector({ target }: { target: Target }) {
  const editor = useEditor();
  const { content, change, select, stage, valueOf, move, addAsset, loaded } = editor;
  const [busy, setBusy] = useState(false);
  const node = content.nodes.find(({ id }) => id === nodeOf(target));
  const part = partOf(target);
  const original = useMemo(() => stage?.original(target), [stage, target, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!node) return null;

  const set = (patch: Partial<Node>, key: string) => change((now) => withNode(now, node.id, patch), `${node.id} ${key}`);
  const f = bind(ruleOf('nodes'), node, set);
  const shape = bind(ruleOf('nodes', 'shape'), node.shape, (patch, key) => set({ shape: { ...node.shape, ...patch } }, `shape ${key}`));
  const light = bind(ruleOf('nodes', 'light'), node.light, (patch, key) => set({ light: { ...node.light, ...patch } }, `light ${key}`));
  const material = part === null ? node.material : node.parts[part]?.material ?? '';
  const assign = (id: string) => change((now) => withTarget(now, target, { material: id }), `${target} material`);
  const lit = isLight(node.type);
  const relatives = family(content, node.id);
  const parents = content.nodes.filter(({ id, type }) => !relatives.has(id) && !isLight(type) && type !== 'hotspot');

  function create() {
    const made = newMaterial({ name: t('{name}: material', { name: part ?? node!.name }) });
    change((now) => withTarget({ ...now, materials: [...now.materials, made] }, target, { material: made.id }), made.id);
    select({ kind: 'material', id: made.id });
  }
  /** Its look stays; from now on it can be changed. */
  async function takeOver() {
    setBusy(true);
    try {
      const { extract } = await import('@/lib/import');
      const made = newMaterial(await extract(original!));
      for (const asset of await request<typeof editor.assets>('GET', '/assets')) addAsset(asset);
      change((now) => withTarget({ ...now, materials: [...now.materials, made] }, target, { material: made.id }), made.id);
      select({ kind: 'material', id: made.id });
    } catch (error) {
      toast.error(message(error));
    }
    setBusy(false);
  }

  return (
    <>
      <Section title={part === null ? t(NODE_NAMES[node.type]) : t('Part of “{name}”', { name: node.name })}>
        {part === null ? <Text label={node.type === 'hotspot' ? t('Label') : t('Name')} {...f('name')} /> : <p className="break-all font-mono text-xs">{part}</p>}
        {part === null && <Pick label={t('Inside')} value={parents.some(({ id }) => id === node.parent) ? node.parent : ''} options={[['', t('The scene')], ...parents.map(({ id, name }): [string, string] => [id, name])]} onChange={(parent) => {
          // It stays where it is, seen from outside.
          const pose = stage?.poseIn(node.id, parent);
          set({ parent, ...pose }, 'parent');
        }} />}
        <Toggle label={t('Visible at the start')} value={(part === null ? node.visible : node.parts[part]?.visible) ?? true} onChange={(visible) => change((now) => withTarget(now, target, { visible }), `${target} visible`)} />
        {node.type === 'hotspot' && <Hint>{t('A point visitors can click. What happens then is defined under “Functions”.')}</Hint>}
      </Section>
      <Section title={t('Position')}>
        <Vector label={t('Position')} value={valueOf(target, 'position')} onChange={(value) => move(target, 'position', value)} trailing={<KeyButton target={target} property="position" />} />
        {node.type !== 'hotspot' && node.type !== 'point' && node.type !== 'hemisphere' && <Vector label={t('Rotation')} step={5} value={valueOf(target, 'rotation')} onChange={(value) => move(target, 'rotation', value)} trailing={<KeyButton target={target} property="rotation" />} />}
        {!lit && node.type !== 'hotspot' && <Vector label={t('Scale')} value={valueOf(target, 'scale')} onChange={(value) => move(target, 'scale', value)} trailing={<KeyButton target={target} property="scale" />} />}
        {['directional', 'spot', 'area'].includes(node.type) && !node.parent && <Button variant="outline" size="xs" onClick={() => move(target, 'rotation', aim(node.position, content.camera.target))}><Crosshair />{t('Aim at the middle')}</Button>}
        {part !== null && node.parts[part] && <Button variant="outline" size="xs" onClick={() => set({ parts: Object.fromEntries(Object.entries(node.parts).filter(([key]) => key !== part)) }, 'reset')}>{t('As in the file')}</Button>}
      </Section>
      {isShape(node.type) && part === null && (
        <Section title={t('Shape')}>
          <div className="grid grid-cols-2 gap-3">
            {SHAPE[node.type]!.map(([name, label]) => <Row key={name} label={t(label)}><NumberInput aria-label={t(label)} {...shape(name)} min={shape(name).rule!.minimum} max={shape(name).rule!.maximum} step={name === 'segments' ? 4 : name === 'bevel' ? 0.01 : 0.1} /></Row>)}
          </div>
        </Section>
      )}
      {(isShape(node.type) || node.type === 'model') && (
        <Section title={t('Material')}>
          <MaterialPick value={material} onChange={assign} empty={part !== null ? t('As the model') : node.type === 'model' ? t('From the file') : t('None')} />
          <div className="flex flex-wrap gap-2">
            {material !== '' && <Button variant="outline" size="xs" onClick={() => select({ kind: 'material', id: material })}>{t('Edit')}</Button>}
            <Button variant="outline" size="xs" onClick={create}><Plus />{t('New')}</Button>
            {material === '' && original && <Button variant="outline" size="xs" loading={busy} onClick={() => void takeOver()}><Pipette />{t('Take over from the file')}</Button>}
          </div>
          {node.type === 'model' && part === null && <Hint>{t('Click the model again to select a single part of it.')}</Hint>}
        </Section>
      )}
      {part === null && (isShape(node.type) || node.type === 'model') && (
        <Section title={t('Shadows')}><Toggle label={t('Casts shadows')} {...f('castShadow')} /><Toggle label={t('Receives shadows')} {...f('receiveShadow')} /></Section>
      )}
      {lit && (
        <Section title={t('Light')}>
          <Color label={node.type === 'hemisphere' ? t('Colour from above') : t('Colour')} {...light('color')} />
          {node.type === 'hemisphere' && <Color label={t('Colour from below')} {...light('ground')} />}
          <Range label={t('Brightness')} top={node.type === 'spot' ? 200 : node.type === 'point' ? 60 : 12} step={0.1} rule={light('intensity').rule} value={valueOf(target, 'intensity')[0]} onChange={(value) => move(target, 'intensity', [value, 0, 0])} trailing={<KeyButton target={target} property="intensity" />} />
          {(node.type === 'point' || node.type === 'spot') && <Range label={t('Reach (0: endless)')} top={30} step={0.1} unit="m" {...light('distance')} />}
          {node.type === 'spot' && <><Range label={t('Angle')} unit="°" {...light('angle')} /><Range label={t('Soft edge')} {...light('penumbra')} /></>}
          {node.type === 'area' && <><Range label={t('Width')} top={10} step={0.1} unit="m" {...light('width')} /><Range label={t('Height')} top={10} step={0.1} unit="m" {...light('height')} /><Hint>{t('Area lights give soft reflections, but cast no shadows.')}</Hint></>}
          {['directional', 'point', 'spot'].includes(node.type) && <Toggle label={t('Casts shadows')} hint={node.type === 'point' ? t('Slow: the scene is drawn six times for it.') : undefined} {...f('castShadow')} />}
        </Section>
      )}
    </>
  );
}
