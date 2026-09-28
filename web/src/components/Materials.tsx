import { ImagePlus, Trash2, X } from 'lucide-react';
import { Hint, IconButton, Section } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { Ball, bind, Color, ListItem, Pick, Range, Text, Toggle } from '@/components/controls';
import { toast } from '@/components/ui/sonner';
import { message, request } from '@/lib/api';
import { pickImage } from '@/lib/host';
import { t } from '@/lib/i18n';
import { PRESETS } from '@/lib/materials';
import { newMaterial, removeMaterial, ruleOf } from '@/lib/scene';
import type { Asset, Material } from '@/scene/types';

export function MaterialsPanel() {
  const { content, change, selection, select } = useEditor();
  const add = (values: Partial<Material>) => {
    const material = newMaterial(values);
    change((now) => ({ ...now, materials: [...now.materials, material] }), material.id);
    select({ kind: 'material', id: material.id });
  };
  return (
    <>
      <Section title={t('Materials of this scene')}>
        {content.materials.length === 0 && <Hint>{t('Add a material below, then choose it for an object. Models bring their own, which you can take over there.')}</Hint>}
        <div className="-mx-2">
          {content.materials.map(({ id, name, color, metalness, emissive, emissiveIntensity }) => (
            <ListItem key={id} active={selection?.kind === 'material' && selection.id === id} onSelect={() => select({ kind: 'material', id })} icon={<Ball color={emissiveIntensity > 0.5 ? emissive : color} metal={metalness} glow={emissiveIntensity > 0.5} />} actions={<IconButton icon={Trash2} label={t('Delete')} className="!size-6" onClick={() => { change((now) => removeMaterial(now, id), `delete ${id}`); if (selection?.id === id) select(null); }} />}>
              <span className="pl-1">{name}</span>
            </ListItem>
          ))}
        </div>
      </Section>
      <Section title={t('Add a material')}>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
          {PRESETS.map(([name, values]) => (
            <button key={name} type="button" onClick={() => add({ name: t(name), ...values })} className="flex h-8 min-w-0 items-center gap-2 rounded-[var(--radius-md)] px-1.5 text-left text-xs hover:bg-[var(--color-bg-muted)]">
              <Ball color={values.emissiveIntensity ? values.emissive! : values.color!} metal={values.metalness} glow={!!values.emissiveIntensity} /><span className="truncate">{t(name)}</span>
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

/** A picture from the list of textures, or from the media library. */
export function TextureField({ label, value, onChange }: { label: string; value: number; onChange: (id: number) => void }) {
  const { assets, addAsset } = useEditor();
  const textures = assets.filter(({ kind }) => kind === 'texture');
  const chosen = textures.find(({ id }) => id === value);
  const browse = async () => {
    const image = await pickImage(label);
    if (!image) return;
    try {
      const asset = await request<Asset>('POST', `/assets/${image.id}`);
      addAsset(asset);
      onChange(asset.id);
    } catch (error) {
      toast.error(message(error));
    }
  };
  return (
    <div className="space-y-1.5">
      <span className="block text-[13px]">{label}</span>
      <div className="flex items-center gap-1">
        {chosen && <img src={chosen.url} alt="" className="size-8 shrink-0 rounded-sm object-cover shadow-[0_0_0_1px_var(--color-border)]" />}
        <Pick hidden label={label} value={String(value)} onChange={(id) => onChange(Number(id))} options={[['0', t('None')], ...textures.map(({ id, name }): [string, string] => [String(id), name]), ...(value && !chosen ? [[String(value), t('(deleted)')] as [string, string]] : [])]} />
        <IconButton icon={ImagePlus} label={`${label}: ${t('Media library')}`} onClick={() => void browse()} />
        {value > 0 && <IconButton icon={X} label={`${label}: ${t('Remove')}`} onClick={() => onChange(0)} />}
      </div>
    </div>
  );
}

export function MaterialInspector({ id }: { id: string }) {
  const { content, change } = useEditor();
  const material = content.materials.find((one) => one.id === id);
  if (!material) return null;
  const set = (patch: Partial<Material>, key: string) => change((now) => ({ ...now, materials: now.materials.map((one) => one.id === id ? { ...one, ...patch } : one) }), `${id} ${key}`);
  const f = bind(ruleOf('materials'), material, set);
  return (
    <>
      <Section title={t('Material')}>
        <Text label={t('Name')} {...f('name')} />
        <Color label={t('Colour')} {...f('color')} />
        <Range label={t('Metal')} {...f('metalness')} />
        <Range label={t('Roughness')} {...f('roughness')} />
        <Range label={t('Opacity')} {...f('opacity')} />
        <Toggle label={t('Both sides')} hint={t('For thin surfaces such as leaves and sheets.')} {...f('doubleSided')} />
        <Toggle label={t('Flat facets')} {...f('flat')} />
      </Section>
      <Section title={t('Textures')}>
        <TextureField label={t('Colour')} {...f('map')} />
        <TextureField label={t('Normal map')} {...f('normalMap')} />
        {material.normalMap > 0 && <Range label={t('Depth of the normal map')} top={3} {...f('normalScale')} />}
        <TextureField label={t('Roughness')} value={material.roughnessMap} onChange={(roughnessMap) => set({ roughnessMap, ...(roughnessMap && { roughness: 1 }) }, 'roughnessMap')} />
        <TextureField label={t('Metal')} value={material.metalnessMap} onChange={(metalnessMap) => set({ metalnessMap, ...(metalnessMap && { metalness: 1 }) }, 'metalnessMap')} />
        <TextureField label={t('Ambient occlusion')} {...f('aoMap')} />
        <TextureField label={t('Transparency')} {...f('alphaMap')} />
        <TextureField label={t('Glow')} value={material.emissiveMap} onChange={(emissiveMap) => set({ emissiveMap, ...(emissiveMap && !material.emissiveIntensity && { emissiveIntensity: 1 }) }, 'emissiveMap')} />
        <Range label={t('Repeat')} top={20} step={0.1} {...f('repeat')} />
        <Range label={t('Rotation')} unit="°" {...f('turn')} />
        <Hint>{t('A combined texture (occlusion, roughness, metal in red, green, blue) can be chosen for all three.')}</Hint>
      </Section>
      <Section title={t('Clear coat')}>
        <Range label={t('Strength')} {...f('clearcoat')} />
        <Range label={t('Roughness')} {...f('clearcoatRoughness')} />
      </Section>
      <Section title={t('Glass')}>
        <Range label={t('Light passes through')} {...f('transmission')} />
        {material.transmission > 0 && (
          <>
            <Range label={t('Thickness')} top={3} {...f('thickness')} />
            <Range label={t('Refraction')} {...f('ior')} />
            <Color label={t('Tint inside')} {...f('tint')} />
            <Range label={t('Tint after')} top={5} unit="m" {...f('tintDistance')} />
          </>
        )}
      </Section>
      <Section title={t('Glow')}>
        <Range label={t('Strength')} top={10} step={0.1} {...f('emissiveIntensity')} />
        {material.emissiveIntensity > 0 && <Color label={t('Colour')} {...f('emissive')} />}
        <Hint>{t('With “Bloom” in the settings of the scene, bright surfaces shine beyond their edges.')}</Hint>
      </Section>
      <Section title={t('Fabric and special surfaces')}>
        <Range label={t('Sheen')} {...f('sheen')} />
        {material.sheen > 0 && <><Color label={t('Colour of the sheen')} {...f('sheenColor')} /><Range label={t('Roughness of the sheen')} {...f('sheenRoughness')} /></>}
        <Range label={t('Iridescence')} {...f('iridescence')} />
        <Range label={t('Brushed')} {...f('anisotropy')} />
      </Section>
    </>
  );
}
