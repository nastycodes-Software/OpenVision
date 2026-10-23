import { useState, type PointerEvent } from 'react';
import { Camera, Circle, Clapperboard, Diamond, Eye, Pause, Play, Plus, Trash2, X } from 'lucide-react';
import { TargetPick } from '@/components/Actions';
import { GROUND } from '@/components/Chrome';
import { Hint, IconButton, Section } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { bind, ListItem, NumberInput, Pick, Range, Text, Vector } from '@/components/controls';
import { Button } from '@/components/ui/button';
import { t, type Key as Words } from '@/lib/i18n';
import { nameOf, newAnimation, newView, removeAnimation, removeView, ruleOf, withKey } from '@/lib/scene';
import { cn } from '@/lib/utils';
import type { Animation, Ease, Property, Track, View } from '@/scene/types';

const PROPERTIES: Record<Property, Words> = { position: 'Position', rotation: 'Rotation', scale: 'Scale', intensity: 'Brightness', target: 'Looks at', fov: 'Angle of view' };

export function AnimationsPanel() {
  const { content, change, selection, select, setClock, stage } = useEditor();
  const add = () => {
    const made = newAnimation({ name: t('New animation') });
    change((now) => ({ ...now, animations: [...now.animations, made] }), made.id);
    open(made.id);
  };
  const open = (id: string) => { select({ kind: 'animation', id }); setClock({ animation: id, time: 0, recording: false }); };
  const keep = () => {
    if (!stage) return;
    const { position, target } = round(stage.view());
    const made = newView({ name: t('View {n}', { n: content.views.length + 1 }), position, target });
    change((now) => ({ ...now, views: [...now.views, made] }), made.id);
    select({ kind: 'view', id: made.id });
  };
  return (
    <>
      <Section title={t('Animations')}>
        <Hint>{t('An animation moves objects, lights or the camera from key to key. Those from imported models are listed here too.')}</Hint>
        <Button variant="outline" size="sm" className="w-full" onClick={add}><Plus />{t('New animation')}</Button>
        <div className="-mx-2">
          {content.animations.map(({ id, name }) => (
            <ListItem
              key={id} active={selection?.kind === 'animation' && selection.id === id} onSelect={() => open(id)} icon={<Clapperboard className="size-3.5 shrink-0 text-[var(--color-fg-muted)]" aria-hidden />}
              actions={<IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => { setClock((now) => now?.animation === id ? null : now); change((now) => removeAnimation(now, id), `delete ${id}`); if (selection?.id === id) select(null); }} />}
            >{name}</ListItem>
          ))}
        </div>
      </Section>
      <Section title={t('Views')}>
        <Hint>{t('Places for the camera. Functions and steps of the configurator can move there.')}</Hint>
        <Button variant="outline" size="sm" className="w-full" disabled={!stage} onClick={keep}><Camera />{t('Keep the current view')}</Button>
        <div className="-mx-2">
          {content.views.map((view) => (
            <ListItem
              key={view.id} active={selection?.kind === 'view' && selection.id === view.id} onSelect={() => { select({ kind: 'view', id: view.id }); stage?.fly(view, 0.6); }} icon={<Eye className="size-3.5 shrink-0 text-[var(--color-fg-muted)]" aria-hidden />}
              actions={<IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => { change((now) => removeView(now, view.id), `delete ${view.id}`); if (selection?.id === view.id) select(null); }} />}
            >{view.name}</ListItem>
          ))}
        </div>
      </Section>
    </>
  );
}

export const round = <T extends { position: number[]; target: number[] }>(view: T): T => ({ ...view, position: view.position.map((n) => +n.toFixed(3)), target: view.target.map((n) => +n.toFixed(3)) });

export function ViewInspector({ id }: { id: string }) {
  const { content, change, stage } = useEditor();
  const view = content.views.find((one) => one.id === id);
  if (!view) return null;
  const set = (patch: Partial<View>, key: string) => change((now) => ({ ...now, views: now.views.map((one) => one.id === id ? { ...one, ...patch } : one) }), `${id} ${key}`);
  const f = bind(ruleOf('views'), view, set);
  return (
    <Section title={t('View')}>
      <Text label={t('Name')} {...f('name')} />
      <Vector label={t('Position')} {...f('position')} />
      <Vector label={t('Looks at')} {...f('target')} />
      <Button variant="outline" size="sm" disabled={!stage} onClick={() => set(round(stage!.view()), 'view')}><Camera />{t('Use the current view')}</Button>
    </Section>
  );
}

export function AnimationInspector({ id }: { id: string }) {
  const { content, change, stage } = useEditor();
  const animation = content.animations.find((one) => one.id === id);
  if (!animation) return null;
  const f = bind(ruleOf('animations'), animation, (patch: Partial<Animation>, key) => change((now) => ({ ...now, animations: now.animations.map((one) => one.id === id ? { ...one, ...patch } : one) }), `${id} ${key}`));
  const clips = stage?.clips(animation.node) ?? [];
  return (
    <Section title={t('Animation')}>
      <Text label={t('Name')} {...f('name')} />
      {animation.kind === 'clip'
        ? <Pick label={t('Animation of the file')} {...f('clip')} options={(clips.some(({ name }) => name === animation.clip) ? clips.map(({ name }) => name) : [animation.clip, ...clips.map(({ name }) => name)]).map((name) => [name, name])} />
        : <Range label={t('Duration')} top={20} step={0.1} unit="s" {...f('duration')} />}
      <Range label={t('Speed')} top={3} step={0.05} unit="×" {...f('speed')} />
      <Pick label={t('Starts')} {...f('start')} options={[['action', t('By a function or an option')], ['auto', t('By itself')], ['scroll', t('With the scrolling of the page')]]} />
      {animation.start !== 'scroll' && <Pick label={t('At the end')} {...f('loop')} options={[['once', t('Stops')], ['repeat', t('Starts again')], ['pingpong', t('Runs back and forth')]]} />}
      {animation.start === 'scroll' && <Hint>{t('It begins when the scene comes into the window from below, and ends when it leaves at the top.')}</Hint>}
    </Section>
  );
}

const EASES: Array<[Ease, Words]> = [['smooth', 'Smooth'], ['linear', 'Even'], ['in', 'Gathers speed'], ['out', 'Slows down'], ['back', 'Overshoots'], ['hold', 'Jumps']];

/** The chosen animation over time. The playhead is an ordinary slider, so it works with the keyboard too. */
export function Timeline({ playing, setPlaying }: { playing: boolean; setPlaying: (playing: boolean) => void }) {
  const { content, change, clock, setClock, stage, select } = useEditor();
  const [chosen, setChosen] = useState<{ track: number; key: number } | null>(null);
  const [moving, setMoving] = useState('');
  const animation = content.animations.find(({ id }) => id === clock?.animation);
  if (!clock || !animation) return null;
  const { duration, tracks } = animation;
  const update = (make: (animation: Animation) => Animation, key: string) => change((now) => ({ ...now, animations: now.animations.map((one) => one.id === animation.id ? make(one) : one) }), `${animation.id} ${key}`);
  const setTrack = (index: number, make: (track: Track) => Track, key: string) => update((now) => ({ ...now, tracks: now.tracks.map((track, at) => at === index ? make(track) : track) }), `track ${index} ${key}`);
  const at = (time: number) => setClock((now) => now && { ...now, time });
  const key = chosen && tracks[chosen.track]?.keys[chosen.key];

  const drag = (event: PointerEvent<HTMLButtonElement>, track: number, index: number) => {
    const line = event.currentTarget.parentElement!.getBoundingClientRect();
    const button = event.currentTarget;
    button.setPointerCapture(event.pointerId);
    setChosen({ track, key: index });
    setPlaying(false);
    const keys = tracks[track]!.keys;
    const from = event.clientX;
    at(keys[index]!.t);
    button.onpointermove = (move) => {
      if (Math.abs(move.clientX - from) < 3) return;
      // Between its neighbours, so the keys keep their order.
      const low = index ? keys[index - 1]!.t + 0.05 : 0, high = index < keys.length - 1 ? keys[index + 1]!.t - 0.05 : duration;
      const time = +Math.max(low, Math.min(high, Math.round(((move.clientX - line.left) / line.width) * duration * 20) / 20)).toFixed(3);
      setTrack(track, (now) => ({ ...now, keys: now.keys.map((one, n) => n === index ? { ...one, t: time } : one) }), `drag ${index}`);
      at(time);
    };
    button.onpointerup = button.onpointercancel = () => { button.onpointermove = null; };
  };
  const keepCamera = () => {
    const { position, target } = round(stage!.view());
    update((now) => withKey(withKey(now, 'camera', 'position', clock.time, position), 'camera', 'target', clock.time, target), `camera ${clock.time}`);
  };
  const place = (time: number) => `${duration ? Math.min(100, (time / duration) * 100) : 0}%`;
  const names = 'w-44 shrink-0 max-sm:w-28';

  return (
    <section aria-label={t('Timeline')} className="flex h-56 shrink-0 flex-col border-t border-[var(--color-border)] bg-[var(--color-bg)]">
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-[var(--color-border-subtle)] px-2 text-[13px]">
        <IconButton icon={playing ? Pause : Play} label={playing ? t('Pause') : t('Play')} onClick={() => setPlaying(!playing)} />
        <div className="w-48 max-sm:w-28"><Pick hidden label={t('Animation')} value={animation.id} options={content.animations.map(({ id, name }) => [id, name])} onChange={(id) => { setPlaying(false); setChosen(null); setClock({ animation: id, time: 0, recording: false }); select({ kind: 'animation', id }); }} /></div>
        <span className="font-mono text-[11px] tabular-nums text-[var(--color-fg-muted)]">{clock.time.toFixed(2)} / {duration.toFixed(2)} s</span>
        {animation.kind === 'keys' && (
          <>
            <Button variant="ghost" size="xs" aria-pressed={clock.recording} title={t('Everything you move becomes a key at this time.')} onClick={() => setClock({ ...clock, recording: !clock.recording })}><Circle className={cn(clock.recording && 'fill-[var(--color-danger)] text-[var(--color-danger)]')} />{t('Record')}</Button>
            <Button variant="ghost" size="xs" disabled={!stage} onClick={keepCamera}><Camera />{t('Key for the camera')}</Button>
          </>
        )}
        <span className="flex-1" />
        {key && (
          <>
            <NumberInput aria-label={t('Time of the key')} value={key.t} min={0} max={duration} step={0.05} className="w-16" onChange={(time) => setTrack(chosen.track, (now) => ({ ...now, keys: now.keys.map((one, n) => n === chosen.key ? { ...one, t: time } : one) }), `time ${chosen.key}`)} />
            <div className="w-36"><Pick hidden label={t('The way to the next key')} value={key.ease} options={EASES.map(([ease, name]) => [ease, t(name)])} onChange={(ease) => setTrack(chosen.track, (now) => ({ ...now, keys: now.keys.map((one, n) => n === chosen.key ? { ...one, ease } : one) }), `ease ${chosen.key}`)} /></div>
            <IconButton icon={Trash2} label={t('Delete the key')} onClick={() => { setChosen(null); update((now) => ({ ...now, tracks: now.tracks.map((track, n) => n === chosen.track ? { ...track, keys: track.keys.filter((_, m) => m !== chosen.key) } : track).filter(({ keys }) => keys.length > 0) }), 'delete key'); }} />
          </>
        )}
        <IconButton icon={X} label={t('Close the timeline')} onClick={() => { setPlaying(false); setClock(null); }} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 flex h-8 items-center gap-3 bg-[var(--color-bg)] px-3">
          <span className={cn(names, 'text-xs text-[var(--color-fg-muted)]')}>{t('Time')}</span>
          <input type="range" aria-label={t('Time')} min={0} max={duration} step={0.01} value={clock.time} onChange={(event) => { setPlaying(false); at(Number(event.target.value)); }} className="range -mx-[7px] flex-1" style={{ width: 'calc(100% + 14px)' }} />
        </div>
        {tracks.map((track, index) => (
          <div key={`${track.target} ${track.property}`} className="flex h-8 items-center gap-3 px-3">
            <button type="button" onClick={() => { if (track.target !== 'camera') select({ kind: 'node', id: track.target }); }} className={cn(names, 'truncate text-left text-xs')} title={`${nameOf(content, track.target)} · ${t(PROPERTIES[track.property])}`}>{nameOf(content, track.target)} · <span className="text-[var(--color-fg-muted)]">{t(PROPERTIES[track.property])}</span></button>
            <div className={cn('relative h-5 flex-1 rounded-sm', GROUND)}>
              <i aria-hidden className="absolute inset-y-0 w-px bg-[var(--color-accent)]" style={{ left: place(clock.time) }} />
              {track.keys.map(({ t: time }, n) => (
                <button
                  key={n} type="button" aria-label={`${t('Key')} ${time} s`} aria-pressed={chosen?.track === index && chosen.key === n} onPointerDown={(event) => drag(event, index, n)} onClick={() => { setChosen({ track: index, key: n }); at(time); }}
                  className={cn('absolute top-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none place-items-center', chosen?.track === index && chosen.key === n ? 'text-[var(--color-accent)]' : 'text-[var(--color-fg-muted)]')} style={{ left: place(time) }}
                ><Diamond className="size-3 fill-current" /></button>
              ))}
            </div>
          </div>
        ))}
        {animation.kind === 'keys' && (
          <div className="flex items-end gap-2 px-3 py-2">
            <div className="w-64"><TargetPick label={t('Animate another object')} value={moving} onChange={setMoving} /></div>
            {moving && (['position', 'rotation', 'scale'] as const).map((property) => (
              <Button key={property} variant="outline" size="xs" onClick={() => { const pose = stage?.basePose(moving); if (pose) update((now) => withKey(now, moving, property, clock.time, [...pose[property]]), `add ${moving} ${property}`); select({ kind: 'node', id: moving }); setMoving(''); }}><Plus />{t(PROPERTIES[property])}</Button>
            ))}
          </div>
        )}
        {animation.kind === 'keys' && tracks.length === 0 && <p className="px-3 pb-3 text-xs text-[var(--color-fg-muted)]">{t('Press “Record”, choose a time, and move something in the scene. Or set keys with the diamonds beside position, rotation and scale.')}</p>}
        {animation.kind === 'clip' && <p className="px-3 py-3 text-xs text-[var(--color-fg-muted)]">{t('This animation comes from the file of the model. Its keys are changed in the program it was made with.')}</p>}
      </div>
    </section>
  );
}
