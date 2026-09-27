import { useState } from 'react';
import { Boxes, Image, Plus, Sun, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Hint, IconButton, Section } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { FileButton } from '@/components/ScenePanel';
import { ListItem } from '@/components/controls';
import { toast } from '@/components/ui/sonner';
import { message, request } from '@/lib/api';
import { t } from '@/lib/i18n';
import type { Asset } from '@/scene/types';

export const KINDS = [['model', 'Models', Boxes], ['environment', 'Environments', Sun], ['texture', 'Textures', Image]] as const;
export const sizeOf = ({ size }: Asset) => size < 104858 ? `${Math.ceil(size / 1024)} KB` : `${(size / 1048576).toFixed(1)} MB`;

export function RemoveAsset({ asset, onClose, onRemoved }: { asset: Asset | null; onClose: () => void; onRemoved: (id: number) => void }) {
  const [working, setWorking] = useState(false);
  async function remove({ id }: Asset) {
    setWorking(true);
    try {
      await request('DELETE', `/assets/${id}`);
      onRemoved(id);
      onClose();
    } catch (error) {
      toast.error(message(error));
    }
    setWorking(false);
  }
  return (
    <ConfirmDialog
      open={asset !== null} onOpenChange={(open) => { if (!open) onClose(); }} loading={working} title={t('Delete “{name}”?', { name: asset?.name ?? '' })}
      description={asset?.kind === 'texture' ? t('It leaves this list. The picture stays in the media library, and scenes that use it keep it.') : t('The file is deleted from the media library. It will be missing in every scene that uses it.')}
      confirmLabel={t('Delete')} onConfirm={() => void remove(asset!)}
    />
  );
}

/** The files of all scenes. They are in the media library. */
export function AssetsPanel() {
  const { content, assets, bring, busy, place, change, removeAsset } = useEditor();
  const [removing, setRemoving] = useState<Asset | null>(null);
  const use = (asset: Asset) => {
    if (asset.kind === 'model') void place(asset);
    if (asset.kind === 'environment') change((now) => ({ ...now, environment: { ...now.environment, preset: 'file', file: asset.id } }), 'environment');
  };

  return (
    <>
      <div className="space-y-3 border-b border-[var(--color-border)] p-4">
        <FileButton label={t('Import files')} busy={busy} onFiles={bring} />
        <Hint>{t('Models: GLB, glTF, FBX, OBJ, STL, PLY. Light: HDR, EXR. Textures: PNG, JPEG, WebP. Files can also be dropped on the scene. Choose a model together with its textures.')}</Hint>
      </div>
      {KINDS.map(([kind, title, Icon]) => {
        const list = assets.filter((asset) => asset.kind === kind);
        return list.length > 0 && (
          <Section key={kind} title={t(title)}>
            <div className="-mx-2">
              {list.map((asset) => (
                <ListItem
                  key={asset.id} active={content.environment.preset === 'file' && content.environment.file === asset.id} onSelect={() => use(asset)}
                  icon={kind === 'texture' ? <img src={asset.url} alt="" loading="lazy" className="size-6 shrink-0 rounded-sm object-cover" /> : <Icon className="size-3.5 shrink-0 text-[var(--color-fg-muted)]" aria-hidden />}
                  actions={(
                    <>
                      {asset.size > 0 && <span className="font-mono text-[10px] text-[var(--color-fg-muted)]">{sizeOf(asset)}</span>}
                      {kind === 'model' && <IconButton icon={Plus} label={t('Add to the scene')} className="!size-6" onClick={() => use(asset)} />}
                      <IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => setRemoving(asset)} />
                    </>
                  )}
                >{asset.name}</ListItem>
              ))}
            </div>
          </Section>
        );
      })}
      <RemoveAsset asset={removing} onClose={() => setRemoving(null)} onRemoved={removeAsset} />
    </>
  );
}
