/** Everything in the scene, and what can be added to it. */
import { useMemo, useRef, useState } from 'react';
import { Box, Boxes, ChevronRight, Circle, Cloud, Cone, CopyPlus, Cylinder, Eye, EyeOff, FileUp, Folder, Lightbulb, MapPin, Pill, Puzzle, RectangleHorizontal, Square, Sun, Torus, Trash2, type LucideIcon } from 'lucide-react';
import { IconButton, Section, Hint } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { ListItem } from '@/components/controls';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';
import { duplicateNode, FILES, newNode, NODE_NAMES, nodeOf, partOf, removeNode, rows, withTarget } from '@/lib/scene';
import { cn } from '@/lib/utils';
import type { NodeType, Target } from '@/scene/types';

const ICONS: Record<NodeType, LucideIcon> = {
  group: Folder, model: Boxes, box: Box, sphere: Circle, cylinder: Cylinder, cone: Cone, torus: Torus, capsule: Pill, plane: Square,
  directional: Sun, point: Lightbulb, spot: Lightbulb, area: RectangleHorizontal, hemisphere: Cloud, hotspot: MapPin,
};
const SHAPES: NodeType[] = ['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule', 'plane'];
const LIGHTS: NodeType[] = ['directional', 'spot', 'area', 'point', 'hemisphere'];

export function FileButton({ label, accept = FILES, onFiles, busy, primary }: { label: string; primary?: boolean; accept?: string; onFiles: (files: File[]) => void; busy?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...(!primary && { variant: 'outline', size: 'sm', className: 'w-full' })} loading={busy} onClick={() => input.current!.click()}><FileUp />{label}</Button>
      <input ref={input} type="file" multiple accept={accept} hidden onChange={(event) => { onFiles([...event.target.files!]); event.target.value = ''; }} />
    </>
  );
}

export function ScenePanel() {
  const { content, change, selection, select, stage, loaded, bring, busy } = useEditor();
  const [opened, setOpened] = useState<Set<Target>>(new Set());
  const target = selection?.kind === 'node' ? selection.id : null;

  // What was clicked in the scene can be seen in the list.
  const open = useMemo(() => {
    const all = new Set(opened);
    for (let node = content.nodes.find(({ id }) => id === (target && nodeOf(target))); node; node = content.nodes.find(({ id }) => id === node!.parent)) {
      if (node.id !== target) all.add(node.id);
    }
    const part = target && partOf(target);
    if (part && stage) for (let at = stage.find(target)?.parent; at; at = at.parent) if (at.userData.target) all.add(at.userData.target as string);
    return all;
  }, [opened, target, content.nodes, stage, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => rows(content, (id) => stage?.parts(id) ?? [], open), [content, stage, open, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  function add(type: NodeType) {
    // Into the group that is selected.
    const chosen = content.nodes.find(({ id }) => id === target);
    const node = newNode(type, chosen?.type === 'group' ? { parent: chosen.id } : {});
    change((now) => ({ ...now, nodes: [...now.nodes, node] }), node.id);
    select({ kind: 'node', id: node.id });
  }
  const tiles = (types: NodeType[]) => (
    <div className="grid grid-cols-3 gap-1.5">
      {types.map((type) => {
        const Icon = ICONS[type];
        return <button key={type} type="button" onClick={() => add(type)} className="flex flex-col items-center gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] px-0.5 py-2 text-[10.5px] leading-tight transition-colors hover:border-[var(--color-border-strong)]"><Icon className="size-4" aria-hidden /><span className="max-w-full truncate">{t(NODE_NAMES[type])}</span></button>;
      })}
    </div>
  );

  return (
    <>
      <Section title={t('Add')}>
        <FileButton label={t('Import a model')} busy={busy} onFiles={bring} />
        {tiles(SHAPES)}
        {tiles(LIGHTS)}
        {tiles(['group', 'hotspot'])}
      </Section>
      <Section title={t('Objects')}>
        {list.length === 0 && <Hint>{t('The scene is empty. Drop a file on it, or add a shape.')}</Hint>}
        <div className="-mx-2">
          {list.map(({ target: id, name, depth, node, part, open: isOpen }) => {
            const Icon = part ? Puzzle : ICONS[node.type];
            const visible = part ? node.parts[part.key]?.visible ?? true : node.visible;
            const toggle = () => setOpened((now) => { const next = new Set(now); if (isOpen) next.delete(id); else next.add(id); return next; });
            return (
              <ListItem
                key={id} indent={depth} active={id === target} onSelect={() => select({ kind: 'node', id })}
                icon={(
                  <>
                    {isOpen === null ? <span className="w-4 shrink-0" /> : <button type="button" aria-expanded={isOpen} aria-label={`${name}: ${t('Contents')}`} onClick={toggle} className="grid size-4 shrink-0 place-items-center"><ChevronRight className={cn('size-3 transition-transform', isOpen && 'rotate-90')} /></button>}
                    <Icon className={cn('size-3.5 shrink-0 text-[var(--color-fg-muted)]', !visible && 'opacity-40')} aria-hidden />
                  </>
                )}
                actions={(
                  <>
                    <IconButton icon={visible ? Eye : EyeOff} label={visible ? t('Hide') : t('Show')} className={cn('!size-6', visible && 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100')} onClick={() => change((now) => withTarget(now, id, { visible: !visible }), `visible ${id}`)} />
                    {!part && id === target && (
                      <>
                        <IconButton icon={CopyPlus} label={t('Duplicate')} className="!size-6" onClick={() => { const copy = duplicateNode(content, id); change(() => copy.content, copy.id); select({ kind: 'node', id: copy.id }); }} />
                        <IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => { change((now) => removeNode(now, id), `delete ${id}`); select(null); }} />
                      </>
                    )}
                  </>
                )}
              ><span className={cn(!visible && 'opacity-50')}>{name}</span></ListItem>
            );
          })}
        </div>
      </Section>
    </>
  );
}
