import { MousePointerClick, Plus, Trash2 } from 'lucide-react';
import { Actions, TargetPick } from '@/components/Actions';
import { Hint, IconButton, Section } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { bind, ListItem, Pick, Text } from '@/components/controls';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';
import { newInteraction, ruleOf } from '@/lib/scene';
import type { Interaction } from '@/scene/types';

/** What the scene does when it is touched, when it starts, or when an animation has ended. */
export function FunctionsPanel() {
  const { content, change, selection, select } = useEditor();
  const add = () => {
    const made = newInteraction({ name: t('New function'), target: selection?.kind === 'node' ? selection.id : '' });
    change((now) => ({ ...now, interactions: [...now.interactions, made] }), made.id);
    select({ kind: 'interaction', id: made.id });
  };
  return (
    <div className="space-y-3 p-4">
      <Hint>{t('Say what happens, and when: a click opens a door, a hotspot shows a text, the camera moves closer.')}</Hint>
      <Button variant="outline" size="sm" className="w-full" onClick={add}><Plus />{t('New function')}</Button>
      <div className="-mx-2">
        {content.interactions.map(({ id, name }) => (
          <ListItem
            key={id} active={selection?.kind === 'interaction' && selection.id === id} onSelect={() => select({ kind: 'interaction', id })} icon={<MousePointerClick className="size-3.5 shrink-0 text-[var(--color-fg-muted)]" aria-hidden />}
            actions={<IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => { change((now) => ({ ...now, interactions: now.interactions.filter((one) => one.id !== id) }), `delete ${id}`); if (selection?.id === id) select(null); }} />}
          >{name}</ListItem>
        ))}
      </div>
    </div>
  );
}

export function InteractionInspector({ id }: { id: string }) {
  const { content, change } = useEditor();
  const interaction = content.interactions.find((one) => one.id === id);
  if (!interaction) return null;
  const f = bind(ruleOf('interactions'), interaction, (patch: Partial<Interaction>, key) => change((now) => ({ ...now, interactions: now.interactions.map((one) => one.id === id ? { ...one, ...patch } : one) }), `${id} ${key}`));
  const { trigger } = interaction;
  return (
    <>
      <Section title={t('When')}>
        <Text label={t('Name')} {...f('name')} />
        <Pick label={t('Trigger')} {...f('trigger')} options={[['click', t('Click on an object')], ['hover', t('Pointer over an object')], ['start', t('The scene has loaded')], ['end', t('An animation has ended')]]} />
        {(trigger === 'click' || trigger === 'hover') && <TargetPick label={t('Object')} {...f('target')} />}
        {trigger === 'end' && <Pick label={t('Animation')} {...f('animation')} options={[['', t('Choose an animation')], ...content.animations.map((one): [string, string] => [one.id, one.name])]} />}
        {trigger === 'click' && <Hint>{t('The name is read to people who use the keyboard or a screen reader.')}</Hint>}
        {trigger === 'hover' && <Hint>{t('It is undone when the pointer leaves. Phones have no pointer, so use it for extras only.')}</Hint>}
      </Section>
      <Section title={t('What happens')}><Actions {...f('actions')} /></Section>
    </>
  );
}
