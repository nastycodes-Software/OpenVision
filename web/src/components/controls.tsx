/** Controls for one value each. Limits come from the schema the server checks against. */
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Segments } from '@/components/Chrome';
import { SwitchField } from '@/components/ui/field';
import { inputClassName } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import type { Rule } from '@/lib/scene';
import type { Vec } from '@/scene/types';

export interface Bound<T> { value: T; onChange: (value: T) => void; rule?: Rule }

/** `const f = bind(rule, light, set); <Range label="…" {...f('angle')} />` */
export const bind = <T extends object>(rule: Rule, value: T, set: (patch: Partial<T>, key: string) => void) =>
  <K extends keyof T & string>(name: K): Bound<T[K]> => ({ value: value[name], onChange: (next) => set({ [name]: next } as unknown as Partial<T>, name), rule: rule.properties?.[name] });

export function Row({ label, htmlFor, children, trailing }: { label: ReactNode; htmlFor?: string; children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex min-h-5 items-center justify-between gap-2 text-[13px]"><label htmlFor={htmlFor}>{label}</label>{trailing}</div>
      {children}
    </div>
  );
}

export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string } & Bound<boolean>) {
  const id = useId();
  return <SwitchField label={<span className="text-[13px] font-normal">{label}</span>} hint={hint} htmlFor={id}><Switch id={id} checked={value} onCheckedChange={onChange} /></SwitchField>;
}

export function Choice<K extends string>({ label, value, options, onChange }: { label: string; options: Array<[K, string]> } & Bound<K>) {
  return <Row label={label}><Segments label={label} value={value} items={options.map(([key, name]) => ({ key, label: name }))} onChange={onChange} /></Row>;
}

const compact = cn(inputClassName, 'h-8 px-2 text-[13px]');

/** The platform's own list: it stays quick with the hundreds of parts a model may have. */
export function Pick<K extends string>({ label, value, options, onChange, hidden = false }: { label: string; options: Array<[K, string]>; hidden?: boolean } & Bound<K>) {
  const id = useId();
  const select = (
    <select id={id} aria-label={hidden ? label : undefined} value={value} onChange={(event) => onChange(event.target.value as K)} className={compact}>
      {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  );
  return hidden ? select : <Row label={label} htmlFor={id}>{select}</Row>;
}

/** Text while it is typed, a number once it is one. */
export function NumberInput({ value, onChange, min = -1e6, max = 1e6, step = 0.1, ...props }: { value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; id?: string; 'aria-label'?: string; className?: string }) {
  const shown = String(+value.toFixed(4));
  const [typed, setTyped] = useState<string | null>(null);
  const move = (by: number) => { setTyped(null); onChange(Math.max(min, Math.min(max, +(value + by).toFixed(4)))); };
  return (
    <input
      {...props} inputMode="decimal" value={typed ?? shown} onFocus={(event) => event.target.select()} onBlur={() => setTyped(null)}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        move((event.key === 'ArrowUp' ? step : -step) * (event.shiftKey ? 10 : 1));
      }}
      onChange={(event) => {
        setTyped(event.target.value);
        const number = Number(event.target.value.replace(',', '.'));
        if (event.target.value.trim() && Number.isFinite(number)) onChange(Math.max(min, Math.min(max, number)));
      }}
      className={cn(compact, 'text-right font-mono text-[11px]', props.className)}
    />
  );
}

/** `top`: where the slider ends. Larger values can be typed, up to the limit of the schema. */
export function Range({ label, value, onChange, rule, top, step, unit, trailing }: { label: string; top?: number; step?: number; unit?: string; trailing?: ReactNode } & Bound<number>) {
  const id = useId();
  const min = rule?.minimum ?? 0, max = rule?.maximum ?? 1;
  const end = Math.min(top ?? max, max);
  const by = step ?? (rule?.type === 'integer' ? 1 : end - min > 50 ? 1 : 0.01);
  return (
    <Row label={label} htmlFor={id} trailing={<span className="flex items-center gap-1">{trailing}<NumberInput value={value} onChange={onChange} min={min} max={max} step={by} aria-label={`${label} (${unit ?? '#'})`} className="h-6 w-16" />{unit && <span className="w-4 font-mono text-[11px] text-[var(--color-fg-muted)]">{unit}</span>}</span>}>
      <input id={id} type="range" min={min} max={end} step={by} value={value} onChange={(event) => onChange(Number(event.target.value))} className="range" />
    </Row>
  );
}

export function Vector({ label, value, onChange, step = 0.1, trailing }: { label: string; step?: number; trailing?: ReactNode } & Bound<Vec>) {
  return (
    <Row label={label} trailing={trailing}>
      <div role="group" aria-label={label} className="grid grid-cols-3 gap-1.5">
        {(['X', 'Y', 'Z'] as const).map((axis, index) => (
          <div key={axis} className="relative">
            <span aria-hidden className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] font-medium" style={{ color: ['#d8412f', '#3c8f4a', '#2f6fd8'][index] }}>{axis}</span>
            <NumberInput value={value[index]!} step={step} aria-label={`${label} ${axis}`} className="pl-5" onChange={(next) => onChange(value.map((old, at) => at === index ? next : old) as Vec)} />
          </div>
        ))}
      </div>
    </Row>
  );
}

export function Text({ label, value, onChange, lines = false, placeholder }: { label: string; lines?: boolean; placeholder?: string } & Bound<string>) {
  const id = useId();
  const props = { id, value, placeholder, onChange: (event: { target: { value: string } }) => onChange(event.target.value) };
  return <Row label={label} htmlFor={id}>{lines ? <textarea {...props} rows={3} className={cn(compact, 'h-auto py-1.5')} /> : <input {...props} className={compact} />}</Row>;
}

export function Color({ label, value, onChange }: { label: string } & Bound<string>) {
  const [typed, setTyped] = useState(value);
  useEffect(() => setTyped(value), [value]);
  const id = useId();
  const commit = (text: string) => {
    setTyped(text);
    const hex = text.trim().replace(/^#?/, '#');
    if (/^#[\da-f]{6}$/i.test(hex)) onChange(hex.toLowerCase());
  };
  return (
    <div className="flex h-8 items-center gap-2">
      <label htmlFor={id} className="min-w-0 flex-1 truncate text-[13px]">{label}</label>
      <input value={typed} onChange={(event) => commit(event.target.value)} onBlur={() => setTyped(value)} aria-label={`${label} (Hex)`} spellCheck={false} maxLength={7} className={cn(inputClassName, 'h-7 w-20 px-2 font-mono text-[11px]')} />
      <input id={id} type="color" value={value || '#ffffff'} onChange={(event) => onChange(event.target.value)} className="size-7 shrink-0 cursor-pointer appearance-none overflow-hidden rounded-full border border-[var(--color-border-strong)] bg-transparent p-0 [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0" />
    </div>
  );
}

/** One line of a list: what it is, and what can be done with it. */
export function ListItem({ active = false, onSelect, icon, children, actions, indent = 0 }: { active?: boolean; onSelect: () => void; icon?: ReactNode; children: ReactNode; actions?: ReactNode; indent?: number }) {
  return (
    <div className={cn('group flex h-8 items-center gap-1 rounded-[var(--radius-md)] pr-1 text-[13px] transition-colors hover:bg-[var(--color-bg-muted)]', active && 'bg-[var(--color-accent-subtle)] hover:bg-[var(--color-accent-subtle)]')} style={{ paddingLeft: 6 + indent * 14 }}>
      {icon}
      <button type="button" aria-pressed={active} onClick={onSelect} className="h-full min-w-0 flex-1 truncate rounded-sm text-left">{children}</button>
      {actions}
    </div>
  );
}

/** A small round picture of a material. */
export const Ball = ({ color, metal = 0, glow = false }: { color: string; metal?: number; glow?: boolean }) => (
  <i aria-hidden className="block size-5 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.18)]" style={{ background: glow ? color : `radial-gradient(circle at 32% 28%, ${metal > 0.5 ? '#fff' : 'rgba(255,255,255,.7)'} 0, transparent ${metal > 0.5 ? 38 : 45}%), radial-gradient(circle at 60% 70%, transparent 40%, rgba(0,0,0,.45) 100%), ${color}` }} />
);
