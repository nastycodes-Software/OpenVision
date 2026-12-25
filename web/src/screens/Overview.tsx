import { useState } from 'react';
import { Box, Copy, CopyPlus, Plus, Sparkles, Trash2 } from 'lucide-react';
import { EmptyState, Page } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { IconButton } from '@/components/Editor';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import { message, request, type SavedScene, type SceneSummary } from '@/lib/api';
import { host } from '@/lib/host';
import { t } from '@/lib/i18n';
import { go } from '@/lib/router';
import { TEMPLATES } from '@/lib/templates';
import { useData } from '@/lib/useData';

export const shortcode = (id: number) => `[openvision id="${id}"]`;

export async function copyShortcode(id: number) {
  try {
    await navigator.clipboard.writeText(shortcode(id));
    toast.success(t('Shortcode copied.'));
  } catch {
    // Browsers offer the clipboard only over HTTPS.
    toast.info(t('Copy it by hand: {code}', { code: shortcode(id) }));
  }
}

export function Overview() {
  const { data, setData, waiting } = useData<[SceneSummary[]]>('/scenes');
  const [removing, setRemoving] = useState<SceneSummary | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try { await action(); } catch (error) { toast.error(message(error)); }
    setBusy(false);
  }
  const create = (scene: object, then = '') => run(async () => { go(`#/scenes/${(await request<SavedScene>('POST', '/scenes', scene)).id}${then}`); });
  const remove = (scene: SceneSummary) => run(async () => {
    await request('DELETE', `/scenes/${scene.id}`);
    setData(([scenes]) => [scenes.filter(({ id }) => id !== scene.id)]);
    setRemoving(null);
  });
  const add = <Button onClick={() => setChoosing(true)} disabled={busy}><Plus />{t('New scene')}</Button>;
  const scenes = data?.[0];

  return (
    <Page title={t('Scenes')} description={t('Interactive 3D for your site: products, rooms, whatever you like.')} actions={add}>
      {!scenes ? waiting : scenes.length === 0 ? (
        <EmptyState icon={Box} title={t('Your first scene')} description={t('Start with an example or with your own model, and put the shortcode on a page.')} action={add} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {scenes.map((scene) => (
            <li key={scene.id} className="flex flex-col overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] transition-colors focus-within:border-[var(--color-accent)] hover:border-[var(--color-accent)]">
              <a href={`#/scenes/${scene.id}`}>
                {scene.preview ? <img src={scene.preview} alt="" className="block aspect-video w-full object-cover" /> : <span className="grid aspect-video w-full place-items-center bg-[var(--color-bg-muted)]"><Box className="size-8 text-[var(--color-fg-subtle)]" aria-hidden /></span>}
                <h2 className="truncate px-3 py-2.5 font-sans text-sm font-medium tracking-normal">{scene.title}</h2>
              </a>
              <div className="flex items-center gap-1 border-t border-[var(--color-border-subtle)] px-3 py-1.5">
                <button type="button" onClick={() => void copyShortcode(scene.id)} title={t('Copy shortcode')} className="mr-auto inline-flex h-7 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-muted)] px-2 font-mono text-[11px] hover:text-[var(--color-accent-text)]">{shortcode(scene.id)}<Copy className="size-3" aria-hidden /></button>
                <IconButton icon={CopyPlus} label={t('Duplicate')} disabled={busy} onClick={() => void create({ title: t('{name} (copy)', { name: scene.title }), copy: scene.id })} />
                <IconButton icon={Trash2} label={t('Delete')} onClick={() => setRemoving(scene)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={choosing} onOpenChange={setChoosing}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('New scene')}</DialogTitle><DialogDescription>{t('What do you want to start with? Everything can be changed later.')}</DialogDescription></DialogHeader>
          <DialogBody className="grid gap-2">
            {host.ai && (
              <button type="button" disabled={busy} onClick={() => void create({ title: t('With AI'), content: TEMPLATES[0]!.make() }, '/ai')} className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 text-left transition-colors hover:border-[var(--color-accent)] disabled:opacity-50">
                <span className="flex items-center gap-2 font-medium"><Sparkles className="size-4" aria-hidden />{t('With AI')}</span><span className="text-[13px] text-[var(--color-fg-muted)]">{t('Choose a model or a picture, say what you want, and get a finished scene.')}</span>
              </button>
            )}
            {TEMPLATES.map(({ name, text, make }) => (
              <button key={name} type="button" disabled={busy} onClick={() => void create({ title: t(name), content: make() })} className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 text-left transition-colors hover:border-[var(--color-accent)] disabled:opacity-50">
                <span className="block font-medium">{t(name)}</span><span className="text-[13px] text-[var(--color-fg-muted)]">{t(text)}</span>
              </button>
            ))}
          </DialogBody>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={removing !== null} onOpenChange={(open) => { if (!open) setRemoving(null); }} loading={busy}
        title={t('Delete “{name}”?', { name: removing?.title ?? '' })} description={t('Pages with its shortcode will show nothing in its place, and its product can no longer be ordered. This cannot be undone.')}
        confirmLabel={t('Delete')} onConfirm={() => void remove(removing!)}
      />
    </Page>
  );
}
