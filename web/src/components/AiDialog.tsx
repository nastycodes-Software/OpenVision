/** Has the AI stage the scene: light, colours, camera, things around it. The result is an ordinary scene, and one step to undo. */
import { useEffect, useRef, useState } from 'react';
import { Boxes, Image, ImagePlus, Sparkles, Sun, X } from 'lucide-react';
import { ListItem } from '@/components/controls';
import { IconButton } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { FileButton } from '@/components/ScenePanel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { toast } from '@/components/ui/sonner';
import { Textarea } from '@/components/ui/textarea';
import { message, request } from '@/lib/api';
import { compose, type Plan, type Subject } from '@/lib/compose';
import { pickImage } from '@/lib/host';
import { t } from '@/lib/i18n';
import { isLight, newMaterial, newNode, withoutLights } from '@/lib/scene';
import type { Box } from '@/lib/staging';
import type { PartInfo, Stage } from '@/scene/stage';
import type { Asset, Content, Target } from '@/scene/types';

const ICONS = { model: Boxes, environment: Sun, texture: Image };
const boxOf = (stage: Stage, target?: Target): Box => { const { min, max } = stage.bounds(target); return { min: min.toArray(), max: max.toArray() }; };
const isThing = ({ type }: { type: string }) => type !== 'group' && type !== 'hotspot' && !isLight(type as 'spot');

/** What stands in the scene, and the parts of its models by name. */
function look(stage: Stage, content: Content): Subject | null {
  if (!content.nodes.some(isThing)) return null;
  const parts: Subject['parts'] = new Map();
  for (const { id, type } of content.nodes) {
    if (type !== 'model') continue;
    const add = ({ key, name, mesh, children }: PartInfo) => {
      const target = `${id}/${key}`;
      if (mesh && !parts.has(name)) parts.set(name, { target, box: boxOf(stage, target) });
      children.forEach(add);
    };
    stage.parts(id).forEach(add);
  }
  return { box: boxOf(stage), parts };
}

export function AiDialog({ open, onOpenChange, onTitle }: { open: boolean; onOpenChange: (open: boolean) => void; onTitle: (title: string) => void }) {
  const { content, change, select, stage, assets, addAsset, place, bring, busy: importing } = useEditor();
  const [wish, setWish] = useState('');
  const [chosen, setChosen] = useState<Asset | null>(null);
  const [busy, setBusy] = useState(false);
  /** The last staging. As long as nothing else was changed, the next wish refines it instead of adding to it. */
  const last = useRef<{ before: Content; after: Content; subject: Subject | null; plan: Plan } | null>(null);
  const latest = useRef({ content, stage });
  latest.current = { content, stage };
  const refining = last.current?.after === content;
  const things = content.nodes.some(isThing);

  // A file that was just imported is the one that is meant.
  const known = useRef(assets);
  useEffect(() => {
    const added = open && importing ? assets.find((asset) => !known.current.includes(asset)) : undefined;
    known.current = assets;
    if (added) setChosen(added);
  }, [assets, open, importing]);

  async function browse() {
    const image = await pickImage(t('Choose a picture'));
    if (!image) return;
    try {
      const asset = await request<Asset>('POST', `/assets/${image.id}`);
      addAsset(asset);
      setChosen(asset);
    } catch (error) { toast.error(message(error)); }
  }

  /** Puts the file into the scene. Returns whether that worked. */
  async function bringIn(asset: Asset): Promise<boolean> {
    let id: string | null = null;
    // An imported model is already there.
    if (latest.current.content.nodes.some((node) => node.type === 'model' && node.asset === asset.id)) return true;
    if (asset.kind === 'model') {
      id = await place(asset);
      if (!id) return false;
    } else if (asset.kind === 'environment') {
      change((now) => ({ ...now, environment: { ...now.environment, preset: 'file', file: asset.id, background: 'environment' } }), 'environment');
    } else {
      const picture = new window.Image();
      picture.src = asset.url;
      await picture.decode();
      const ratio = picture.naturalWidth / picture.naturalHeight;
      const [width, depth] = ratio > 1 ? [2, 2 / ratio] : [2 * ratio, 2];
      const material = newMaterial({ name: asset.name, color: '#ffffff', map: asset.id, roughness: 0.6, doubleSided: true });
      const node = newNode('plane', { name: asset.name, position: [0, +(depth / 2).toFixed(4), 0], rotation: [90, 0, 0], material: material.id, shape: { width: +width.toFixed(4), depth: +depth.toFixed(4) } });
      id = node.id;
      change((now) => ({ ...now, materials: [...now.materials, material], nodes: [...now.nodes, node] }), node.id);
    }
    // The scene is drawn after React has passed the content on.
    for (let frame = 0; frame < 120 && id && !latest.current.stage?.find(id); frame++) await new Promise((resolve) => { requestAnimationFrame(resolve); });
    await latest.current.stage?.ready();
    return true;
  }

  async function run() {
    setBusy(true);
    try {
      const former = refining ? last.current : null;
      let before = former?.before, subject = former?.subject ?? null;
      if (chosen) {
        if (former) change(() => former.before, 'ai back');
        if (!await bringIn(chosen)) { setBusy(false); return; }
        setChosen(null);
      }
      if (chosen || !before) {
        before = latest.current.content;
        if (!latest.current.stage) throw new Error(t('Something went wrong.'));
        subject = look(latest.current.stage, before);
      }
      const main = before.nodes.find(({ type }) => type === 'model') ?? before.nodes.find(isThing);
      const plan = await request<Plan>('POST', '/ai/scene', {
        wish, previous: chosen ? null : former?.plan,
        subject: subject && main ? { name: main.name, kind: main.type === 'plane' && main.rotation[0] === 90 ? 'upright picture' : main.type, size: subject.box.max.map((high, axis) => high - subject!.box.min[axis]!), parts: [...subject.parts.keys()] } : null,
      });
      const after = compose(plan, withoutLights(before), subject);
      last.current = { before, after, subject, plan };
      change(() => after, `ai ${Date.now()}`);
      select(null);
      onTitle(plan.title);
      latest.current.stage?.fly(after.camera, 1.2);
      setWish('');
      onOpenChange(false);
      toast.success(t('The scene is ready. Open the AI again to refine it, or undo it.'));
    } catch (error) {
      toast.error(message(error));
    }
    setBusy(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(refining ? 'Refine the scene with AI' : 'Create the scene with AI')}</DialogTitle>
          <DialogDescription>{t(refining ? 'Say what should be different. Everything else stays.' : 'Choose a file and describe what you have in mind. The AI sets light, colours, camera and motion. Without a file it builds from simple shapes.')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Field label={t('File')} hint={chosen ? undefined : things ? t('Without a choice the AI works with what is in the scene.') : undefined}>
            {chosen && (
              <div className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 truncate font-medium">{chosen.name}</span><IconButton icon={X} label={t('Remove')} disabled={busy} onClick={() => setChosen(null)} /></div>
            )}
            {!chosen && assets.length > 0 && (
              <div className="max-h-44 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-border)] p-1">
                {[...assets].sort((a, b) => Object.keys(ICONS).indexOf(a.kind) - Object.keys(ICONS).indexOf(b.kind)).map((asset) => {
                  const Icon = ICONS[asset.kind];
                  // The picture belongs to the button: it is what people click.
                  return (
                    <ListItem key={asset.id} onSelect={() => setChosen(asset)}>
                      <span className="flex items-center gap-1.5">
                        {asset.kind === 'texture' ? <img src={asset.url} alt="" loading="lazy" className="size-6 shrink-0 rounded-sm object-cover" /> : <Icon className="mx-1 size-3.5 shrink-0 text-[var(--color-fg-muted)]" aria-hidden />}
                        <span className="truncate">{asset.name}</span>
                      </span>
                    </ListItem>
                  );
                })}
              </div>
            )}
            {!chosen && (
              <div className="grid grid-cols-2 gap-2">
                <FileButton label={t('Import files')} busy={importing} onFiles={bring} />
                <Button variant="outline" size="sm" onClick={() => void browse()}><ImagePlus />{t('Media library')}</Button>
              </div>
            )}
          </Field>
          <Field label={t('What should it look like?')} htmlFor="ai-wish">
            <Textarea id="ai-wish" rows={4} maxLength={1500} value={wish} disabled={busy} onChange={(event) => setWish(event.target.value)} placeholder={t(refining ? 'Warmer light, and the camera closer' : 'Elegant and dramatic, on a round pedestal, turning slowly')} />
          </Field>
          <p role="status" className="text-[13px] text-[var(--color-fg-muted)]">{t(busy ? 'The AI is planning the scene. This can take a minute.' : 'Your description, and the names and size of the objects, go to the AI provider of your WordPress. Files do not.')}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>{t('Cancel')}</Button>
          <Button loading={busy} disabled={!stage || importing || (!wish.trim() && !chosen && (!things || refining))} onClick={() => void run()}><Sparkles />{t(refining ? 'Refine' : 'Create')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
