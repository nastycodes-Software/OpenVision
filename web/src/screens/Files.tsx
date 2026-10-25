import { useState, type DragEvent } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import { EmptyState, Page } from '@/components/AppShell';
import { KINDS, RemoveAsset, sizeOf } from '@/components/AssetsPanel';
import { IconButton } from '@/components/Editor';
import { FileButton } from '@/components/ScenePanel';
import { toast } from '@/components/ui/sonner';
import { message } from '@/lib/api';
import { t } from '@/lib/i18n';
import { useData } from '@/lib/useData';
import type { Asset } from '@/scene/types';

/** The files of all scenes in one place. */
export function Files() {
  const { data, setData, waiting } = useData<[Asset[]]>('/assets');
  const [removing, setRemoving] = useState<Asset | null>(null);
  const [busy, setBusy] = useState(false);

  async function bring(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    try {
      const { importFiles } = await import('@/lib/import');
      await importFiles(files, (asset) => setData(([assets]) => [[asset, ...assets]]));
      toast.success(t('Imported.'));
    } catch (error) {
      console.error(error);
      toast.error(message(error));
    }
    setBusy(false);
  }
  const drop = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (event.type === 'drop') void bring([...event.dataTransfer.files]);
  };
  const add = <FileButton primary label={t('Import files')} busy={busy} onFiles={(files) => void bring(files)} />;
  const assets = data?.[0];

  return (
    <div className="min-h-full" onDragOver={drop} onDrop={drop}>
      <Page title={t('Files')} description={t('Models, light and textures for all scenes.')} actions={add}>
        {!assets ? waiting : assets.length === 0 ? (
          <EmptyState icon={FolderOpen} title={t('No files yet')} description={t('Models: GLB, glTF, FBX, OBJ, STL, PLY. Light: HDR, EXR. Textures: PNG, JPEG, WebP. Choose a model together with its textures.')} action={add} />
        ) : KINDS.map(([kind, title, Icon]) => {
          const list = assets.filter((asset) => asset.kind === kind);
          return list.length > 0 && (
            <section key={kind} aria-labelledby={kind}>
              <h2 id={kind} className="mb-2 font-sans text-sm font-medium tracking-normal">{t(title)}</h2>
              <ul className="divide-y divide-[var(--color-border-subtle)] overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]">
                {list.map((asset) => (
                  <li key={asset.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    {kind === 'texture' ? <img src={asset.url} alt="" loading="lazy" className="size-8 shrink-0 rounded-sm object-cover" /> : <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-[var(--color-bg-muted)] text-[var(--color-fg-muted)]"><Icon className="size-4" aria-hidden /></span>}
                    <span className="min-w-0 flex-1 truncate">{asset.name}</span>
                    {asset.size > 0 && <span className="font-mono text-[11px] text-[var(--color-fg-muted)]">{sizeOf(asset)}</span>}
                    <IconButton icon={Trash2} label={`${t('Delete')}: ${asset.name}`} onClick={() => setRemoving(asset)} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <RemoveAsset asset={removing} onClose={() => setRemoving(null)} onRemoved={(id) => setData(([now]) => [now.filter((asset) => asset.id !== id)])} />
      </Page>
    </div>
  );
}
