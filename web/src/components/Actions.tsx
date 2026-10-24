/** What happens: the same list for a click in the scene and for an option of the configurator. */
import { ArrowDown, ArrowUp, Crosshair, Plus, Trash2, X } from 'lucide-react';
import { Hint, IconButton } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { Pick, Text, Toggle } from '@/components/controls';
import { MaterialPick } from '@/components/NodeInspector';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';
import { nameOf, newAction, rows } from '@/lib/scene';
import type { Action, Target } from '@/scene/types';

/** The names of all objects and parts, with those inside others further in. */
export function useTargets(): Array<[Target, string]> {
  const { content, stage } = useEditor();
  return rows(content, (id) => stage?.parts(id) ?? [], 'all').map(({ target, name, depth }) => [target, `${'\u00a0\u00a0\u00a0'.repeat(depth)}${name}`]);
}

export function TargetPick({ label, value, onChange, extra = [] }: { label: string; value: Target; onChange: (target: Target) => void; extra?: Array<[Target, string]> }) {
  const { content, setPicking, stage } = useEditor();
  const targets = useTargets();
  const known = value === '' || [...targets, ...extra].some(([target]) => target === value);
  return (
    <div className="space-y-1.5">
      <span className="block text-[13px]">{label}</span>
      <div className="flex items-center gap-1">
        <Pick hidden label={label} value={value} onChange={onChange} options={[['', t('Choose an object')], ...extra, ...targets, ...(known ? [] : [[value, nameOf(content, value)] as [string, string]])]} />
        <IconButton icon={Crosshair} label={t('Choose in the scene')} disabled={!stage} onClick={() => setPicking(onChange)} />
      </div>
    </div>
  );
}

function Targets({ value, onChange }: { value: Target[]; onChange: (targets: Target[]) => void }) {
  const { content } = useEditor();
  const add = (target: Target) => { if (target && !value.includes(target)) onChange([...value, target]); };
  return (
    <div className="space-y-2">
      <TargetPick label={value.length ? t('Add another object') : t('Object')} value="" onChange={add} />
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {value.map((target) => (
            <li key={target} className="flex max-w-full items-center gap-1 rounded-full bg-[var(--color-bg-muted)] py-0.5 pl-2.5 pr-1 text-xs">
              <span className="truncate">{nameOf(content, target)}</span>
              <button type="button" aria-label={`${t('Remove')}: ${nameOf(content, target)}`} onClick={() => onChange(value.filter((other) => other !== target))} className="grid size-5 place-items-center rounded-full hover:bg-[var(--color-border)]"><X className="size-3" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Actions({ value, onChange }: { value: Action[]; onChange: (actions: Action[]) => void }) {
  const { content } = useEditor();
  const types: Array<[Action['type'], string]> = [
    ['show', t('Show objects')], ['hide', t('Hide objects')], ['toggle', t('Show or hide in turn')], ['material', t('Change the material')], ['play', t('Play an animation')],
    ['camera', t('Move the camera')], ['info', t('Show a text')], ['link', t('Open a link')], ['event', t('Send an event to scripts')],
  ];
  const swap = (index: number, by: number) => {
    const next = [...value];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {value.map((action, index) => {
        const set = (patch: Partial<Action>) => onChange(value.map((one, at) => at === index ? { ...one, ...patch } : one));
        return (
          <div key={index} className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
            <div className="flex items-center gap-1">
              <Pick hidden label={t('Action {n}', { n: index + 1 })} value={action.type} options={types} onChange={(type) => set({ type })} />
              {index > 0 && <IconButton icon={ArrowUp} label={t('Move up')} className="!size-7" onClick={() => swap(index, -1)} />}
              {index < value.length - 1 && <IconButton icon={ArrowDown} label={t('Move down')} className="!size-7" onClick={() => swap(index, 1)} />}
              <IconButton icon={Trash2} label={t('Delete')} className="!size-7" onClick={() => onChange(value.filter((_, at) => at !== index))} />
            </div>
            {['show', 'hide', 'toggle', 'material'].includes(action.type) && <Targets value={action.targets} onChange={(targets) => set({ targets })} />}
            {action.type === 'material' && <MaterialPick value={action.material} empty={t('Choose a material')} onChange={(material) => set({ material })} />}
            {action.type === 'play' && (
              <>
                <Pick label={t('Animation')} value={action.animation} options={[['', t('Choose an animation')], ...content.animations.map(({ id, name }): [string, string] => [id, name])]} onChange={(animation) => set({ animation })} />
                <Pick label={t('How')} value={action.mode} options={[['forward', t('Forwards')], ['backward', t('Backwards')], ['toggle', t('Forwards and backwards in turn')], ['stop', t('Stop and reset')]]} onChange={(mode) => set({ mode })} />
              </>
            )}
            {action.type === 'camera' && <Pick label={t('View')} value={action.view} options={[['', t('The view at the start')], ...content.views.map(({ id, name }): [string, string] => [id, name])]} onChange={(view) => set({ view })} />}
            {action.type === 'info' && <Text lines label={t('Text')} value={action.text} onChange={(text) => set({ text })} />}
            {action.type === 'link' && <><Text label={t('Address')} placeholder="https://" value={action.url} onChange={(url) => set({ url })} /><Toggle label={t('In a new tab')} value={action.newTab} onChange={(newTab) => set({ newTab })} /></>}
            {action.type === 'event' && <><Text label={t('Name of the event')} value={action.name} onChange={(name) => set({ name })} /><Hint>{t('Your own JavaScript hears it as “openvision:event” on the page, with this name in event.detail.name.')}</Hint></>}
          </div>
        );
      })}
      <Button variant="outline" size="sm" onClick={() => onChange([...value, newAction()])}><Plus />{t('Add an action')}</Button>
    </div>
  );
}
