/** Steps and options of a product, and its connection to the shop. */
import { useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, ListChecks, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { Actions } from '@/components/Actions';
import { Hint, IconButton, Section } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { TextureField } from '@/components/Materials';
import { bind, Color, ListItem, NumberInput, Pick, Row, Text, Toggle } from '@/components/controls';
import { Button } from '@/components/ui/button';
import { host } from '@/lib/host';
import { t } from '@/lib/i18n';
import { newOption, newStep, removeChoice, ruleOf } from '@/lib/scene';
import { money } from '@/scene/configurator';
import type { Configurator, Option, Step } from '@/scene/types';

const swapped = <T,>(list: T[], index: number, by: number): T[] => {
  const next = [...list];
  [next[index], next[index + by]] = [next[index + by]!, next[index]!];
  return next;
};
const adminUrl = (id: number) => window.location.pathname.replace(/[^/]*$/, `post.php?post=${id}&action=edit`);

export function ConfiguratorPanel({ onCreate, creating }: { onCreate: (publish: boolean) => void; creating: boolean }) {
  const { content, change, selection, select, shop } = useEditor();
  const [publish, setPublish] = useState(true);
  const { configurator } = content;
  const set = (patch: Partial<Configurator>, key: string) => change((now) => ({ ...now, configurator: { ...now.configurator, ...patch } }), `configurator ${key}`);
  const f = bind(ruleOf('configurator'), configurator, set);
  const add = () => {
    const step = newStep({ title: t('Step {n}', { n: configurator.steps.length + 1 }), options: [newOption({ label: t('Option {n}', { n: 1 }), selected: true })] });
    change((now) => ({ ...now, configurator: { ...now.configurator, enabled: true, steps: [...now.configurator.steps, step] } }), step.id);
    select({ kind: 'step', id: step.id });
  };

  return (
    <>
      <Section title={t('Configurator')}>
        <Toggle label={t('Show the configurator')} hint={t('Visitors put the product together step by step, beside the scene.')} {...f('enabled')} />
        <Button variant="outline" size="sm" className="w-full" onClick={add}><Plus />{t('Add a step')}</Button>
        <div className="-mx-2">
          {configurator.steps.map((step, index) => (
            <ListItem
              key={step.id} active={selection?.kind === 'step' && selection.id === step.id} onSelect={() => select({ kind: 'step', id: step.id })} icon={<span className="w-5 shrink-0 text-center font-mono text-[11px] text-[var(--color-fg-muted)]">{index + 1}</span>}
              actions={(
                <>
                  <span className="font-mono text-[10px] text-[var(--color-fg-muted)]">{step.options.length}</span>
                  {index > 0 && <IconButton icon={ArrowUp} label={t('Move up')} className="!size-6" onClick={() => set({ steps: swapped(configurator.steps, index, -1) }, `up ${step.id}`)} />}
                  {index < configurator.steps.length - 1 && <IconButton icon={ArrowDown} label={t('Move down')} className="!size-6" onClick={() => set({ steps: swapped(configurator.steps, index, 1) }, `down ${step.id}`)} />}
                  <IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => { change((now) => removeChoice(now, step.id), `delete ${step.id}`); if (selection?.id === step.id) select(null); }} />
                </>
              )}
            >{step.title || t('Untitled')}</ListItem>
          ))}
        </div>
      </Section>
      {host.shop && shop && (
        <Section title={t('Price and product')}>
          {shop.product ? (
            <>
              <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3 text-[13px]">
                <p className="flex items-center gap-2 font-medium"><ShoppingCart className="size-3.5" aria-hidden />{shop.product.name}</p>
                <p className="mt-1 text-xs text-[var(--color-fg-muted)]">{shop.product.public ? t('Visitors can order their configuration.') : t('A draft. Visitors can order once you publish it.')}</p>
                <div className="mt-2 flex gap-3 text-xs"><a className="inline-flex items-center gap-1 underline" target="_blank" rel="noreferrer" href={adminUrl(shop.product.id)}>{t('Edit the product')}<ExternalLink className="size-3" /></a><a className="inline-flex items-center gap-1 underline" target="_blank" rel="noreferrer" href={shop.product.url}>{t('View')}<ExternalLink className="size-3" /></a></div>
              </div>
              <Hint>{t('Base price: {price}. It is the price of the product, so change it in WooCommerce.', { price: money(shop.base, { ...shop, factor: 1 }) })}</Hint>
            </>
          ) : (
            <>
              <Row label={t('Base price')} trailing={<span className="text-xs text-[var(--color-fg-muted)]">{shop.format.symbol}</span>}><NumberInput aria-label={t('Base price')} {...f('basePrice')} min={0} max={1e9} step={1} /></Row>
              <Toggle label={t('Publish at once')} value={publish} onChange={setPublish} />
              <Button size="sm" className="w-full" disabled={!configurator.enabled || !configurator.steps.length} loading={creating} onClick={() => onCreate(publish)}><ShoppingCart />{t('Create the product')}</Button>
              <Hint>{t('Creates a WooCommerce product with this configurator. Visitors put their configuration into the cart, at the price of the chosen options.')}</Hint>
            </>
          )}
          <Hint>{t('To sell one certain configuration as a product of its own, choose it in the preview.')}</Hint>
        </Section>
      )}
      <Section title={t('Texts')}>
        <Text lines label={t('Introduction')} {...f('intro')} />
        <Text lines label={t('Note below the summary')} {...f('note')} />
        <Text label={t('Text of the last button')} placeholder={shop?.product ? t('Add to cart') : ''} {...f('button')} />
        {!shop?.product && <><Text label={t('Address of the last button')} placeholder="mailto:sales@example.com" {...f('url')} /><Hint>{t('The configuration is added to it: as the text of a mail, or as “configuration” for a page with a form.')}</Hint></>}
      </Section>
    </>
  );
}

/** Options of earlier steps, one of which must be chosen. */
function Condition({ before, value, onChange }: { before: Step[]; value: string[]; onChange: (only: string[]) => void }) {
  const options = before.flatMap((step) => step.options.map(({ id, label }): [string, string] => [id, `${step.title}: ${label}`]));
  if (!options.length) return null;
  return (
    <div className="space-y-2">
      <Pick label={value.length ? t('Only with one of these') : t('Only with …')} value="" options={[['', value.length ? t('Add another option') : t('Always offered')], ...options.filter(([id]) => !value.includes(id))]} onChange={(id) => { if (id) onChange([...value, id]); }} />
      {value.map((id) => <div key={id} className="flex items-center gap-1 text-xs"><span className="min-w-0 flex-1 truncate">{options.find(([other]) => other === id)?.[1] ?? t('An option of a later step, which never applies')}</span><IconButton icon={Trash2} label={t('Remove')} className="!size-6" onClick={() => onChange(value.filter((other) => other !== id))} /></div>)}
    </div>
  );
}

export function StepInspector({ id }: { id: string }) {
  const { content, change, shop } = useEditor();
  const [open, setOpen] = useState<string | null>(null);
  const { steps } = content.configurator;
  const index = steps.findIndex((one) => one.id === id);
  const step = steps[index];
  if (!step) return null;
  const update = (make: (step: Step) => Step, key: string) => change((now) => ({ ...now, configurator: { ...now.configurator, steps: now.configurator.steps.map((one) => one.id === id ? make(one) : one) } }), `${id} ${key}`);
  const f = bind(ruleOf('configurator', 'steps'), step, (patch: Partial<Step>, key) => update((now) => ({ ...now, ...patch }), key));
  const add = () => {
    const made = newOption({ label: t('Option {n}', { n: step.options.length + 1 }) });
    update((now) => ({ ...now, options: [...now.options, made] }), made.id);
    setOpen(made.id);
  };
  const setOption = (option: string, patch: Partial<Option>, key: string) => update((now) => ({
    ...now,
    options: now.options.map((one) => one.id === option ? { ...one, ...patch }
      // Only one can be chosen at the start, unless several can be chosen at all.
      : patch.selected && !now.multiple ? { ...one, selected: false } : one),
  }), `${option} ${key}`);

  return (
    <>
      <Section title={t('Step {n}', { n: index + 1 })}>
        <Text label={t('Title')} {...f('title')} />
        <Text lines label={t('Text')} {...f('text')} />
        <Toggle label={t('A choice is required')} {...f('required')} />
        <Toggle label={t('Several options at once')} {...f('multiple')} />
        <Pick label={t('View')} {...f('view')} options={[['', t('The view at the start')], ...content.views.map((view): [string, string] => [view.id, view.name])]} />
        <Condition before={steps.slice(0, index)} {...f('only')} />
      </Section>
      <Section title={t('Options')} action={<IconButton icon={Plus} label={t('Add an option')} className="!size-7" onClick={add} />}>
        {step.options.map((option, at) => {
          const o = bind(ruleOf('configurator', 'steps', 'options'), option, (patch: Partial<Option>, key) => setOption(option.id, patch, key));
          const expanded = open === option.id;
          return (
            <div key={option.id} className="rounded-[var(--radius-md)] border border-[var(--color-border)]">
              <div className="flex h-9 items-center gap-1 pl-3 pr-1">
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : option.id)} className="flex h-full min-w-0 flex-1 items-center gap-2 text-left text-[13px]">
                  {option.color ? <i aria-hidden className="size-3.5 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.2)]" style={{ background: option.color }} /> : <ListChecks className="size-3.5 shrink-0 text-[var(--color-fg-muted)]" aria-hidden />}
                  <span className={option.selected ? 'truncate font-medium' : 'truncate'}>{option.label || t('Untitled')}</span>
                  {shop && option.price !== 0 && <span className="ml-auto shrink-0 font-mono text-[11px] text-[var(--color-fg-muted)]">{money(option.price, { ...shop, factor: 1 }, true)}</span>}
                </button>
                {at > 0 && <IconButton icon={ArrowUp} label={t('Move up')} className="!size-6" onClick={() => update((now) => ({ ...now, options: swapped(now.options, at, -1) }), `up ${option.id}`)} />}
                <IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => change((now) => removeChoice(now, id, option.id), `delete ${option.id}`)} />
              </div>
              {expanded && (
                <div className="space-y-3 border-t border-[var(--color-border)] p-3">
                  <Text label={t('Name')} {...o('label')} />
                  <Text label={t('Description')} {...o('text')} />
                  {shop && <Row label={t('Surcharge')} trailing={<span className="text-xs text-[var(--color-fg-muted)]">{shop.format.symbol}</span>}><NumberInput aria-label={t('Surcharge')} {...o('price')} min={-1e9} step={1} /></Row>}
                  <Toggle label={t('Chosen at the start')} {...o('selected')} />
                  <Toggle label={t('Colour sample')} value={option.color !== ''} onChange={(on) => setOption(option.id, { color: on ? '#c79a66' : '' }, 'color')} />
                  {option.color !== '' && <Color label={t('Colour')} {...o('color')} />}
                  <TextureField label={t('Picture')} {...o('image')} />
                  <Condition before={steps.slice(0, index)} {...o('only')} />
                  <p className="pt-1 text-[13px] font-medium">{t('What changes in the scene')}</p>
                  <Actions {...o('actions')} />
                </div>
              )}
            </div>
          );
        })}
        <Button variant="outline" size="sm" onClick={add}><Plus />{t('Add an option')}</Button>
      </Section>
    </>
  );
}
