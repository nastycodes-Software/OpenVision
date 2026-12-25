import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Blocks, Boxes, Clapperboard, Copy, Focus, FolderOpen, Globe, Grid2x2, Magnet, MousePointerClick, Move3d, Palette, Pencil, Play, Redo2, Rotate3d, Scale3d, Sparkles, Undo2, X } from 'lucide-react';
import { AnimationInspector, AnimationsPanel, Timeline, ViewInspector } from '@/components/Animations';
import { AiDialog } from '@/components/AiDialog';
import { AssetsPanel } from '@/components/AssetsPanel';
import { PaneHead, PaneTitle, Segments } from '@/components/Chrome';
import { ConfiguratorPanel, StepInspector } from '@/components/ConfiguratorPanel';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Editor, IconButton } from '@/components/Editor';
import { EditorContext, type Clock, type Editing, type Selection } from '@/components/EditorContext';
import { FunctionsPanel, InteractionInspector } from '@/components/Functions';
import { MaterialInspector, MaterialsPanel } from '@/components/Materials';
import { NodeInspector } from '@/components/NodeInspector';
import { ScenePanel } from '@/components/ScenePanel';
import { SceneSettings } from '@/components/SceneSettings';
import { toast } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { photograph, Viewport, type Tool } from '@/components/Viewport';
import { message, request, type NewProduct, type SavedScene } from '@/lib/api';
import { host } from '@/lib/host';
import { t } from '@/lib/i18n';
import { duplicateNode, newAnimation, newNode, nodeOf, partOf, removeNode, trackOf, withKey, withNode, withTarget } from '@/lib/scene';
import { useData } from '@/lib/useData';
import { useHistory } from '@/lib/useHistory';
import { sample } from '@/scene/animate';
import { mount, type Mounted } from '@/scene/index';
import type { Stage } from '@/scene/stage';
import type { Asset, SceneData, Selection as Choice, Shop, Vec } from '@/scene/types';
import { copyShortcode, shortcode } from './Overview';

/** `assist` opens the AI at once, for a new scene. */
export function SceneEditor({ id, assist }: { id: number; assist: boolean }) {
  const { data, waiting } = useData<[SavedScene, Asset[]]>(`/scenes/${id}`, '/assets');
  return data ? <Loaded scene={data[0]} library={data[1]} assist={assist} /> : waiting;
}

type Tab = 'scene' | 'assets' | 'materials' | 'animations' | 'functions' | 'configurator';
/** Two lists as one, without doubles. */
const merge = (list: Asset[], more: Asset[]) => [...more.filter(({ id }) => !list.some((asset) => asset.id === id)), ...list];

function Loaded({ scene, library, assist }: { scene: SavedScene; library: Asset[]; assist: boolean }) {
  const { value, set, undo, redo, canUndo, canRedo } = useHistory({ title: scene.title, content: scene.content });
  const { title, content } = value;
  const [saved, setSaved] = useState(value);
  const [saving, setSaving] = useState(false);
  const [shop, setShop] = useState(scene.shop);
  const [assets, setAssets] = useState(() => merge(library, scene.assets));
  const [tab, setTab] = useState<Tab>('scene');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [tool, setTool] = useState<Tool>('translate');
  const [snap, setSnap] = useState(false);
  const [world, setWorld] = useState(true);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<Editing['picking']>(null);
  const [clock, setClock] = useState<Clock | null>(null);
  const [playing, setPlaying] = useState(false);
  const [offer, setOffer] = useState<{ selection: Choice; image: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [assisting, setAssisting] = useState(assist && host.ai);
  // Loading the page again must not open it again.
  useEffect(() => { if (assist) window.history.replaceState(null, '', `#/scenes/${scene.id}`); }, [assist, scene.id]);
  const dirty = value !== saved;
  const onLoaded = useCallback(() => setLoaded((now) => now + 1), []);

  // A scene made from an example has no picture yet, and pages show it while the scene loads.
  useEffect(() => {
    if (!stage || scene.preview) return;
    void stage.ready().then(() => request('PUT', `/scenes/${scene.id}`, { title: scene.title, content: scene.content, preview: photograph(stage, 720, 450) })).catch(console.error);
  }, [stage, scene]);

  const change = useCallback<Editing['change']>((update, key) => set((now) => ({ ...now, content: update(now.content) }), key), [set]);
  const animation = content.animations.find(({ id }) => id === clock?.animation);
  const latest = useRef({ content, clock, selection, animation });
  latest.current = { content, clock, selection, animation };

  // Undo may take away what is selected or played.
  useEffect(() => {
    if (clock && !animation) { setPlaying(false); setClock(null); }
    if (selection) {
      const lists = { node: content.nodes, material: content.materials, animation: content.animations, interaction: content.interactions, step: content.configurator.steps, view: content.views };
      if (!(lists[selection.kind] as Array<{ id: string }>).some(({ id }) => id === nodeOf(selection.id))) setSelection(null);
    }
  }, [content, clock, animation, selection]);

  // The timeline shows the scene at its time, and lets go of it when it closes.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (stage && shown.current && shown.current !== clock?.animation) stage.rewind(shown.current);
    shown.current = clock?.animation ?? null;
  }, [stage, clock?.animation]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0, last = performance.now();
    const step = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      setClock((at) => {
        const { animation: running } = latest.current;
        if (!at || !running) return at;
        return { ...at, time: running.duration ? (at.time + delta * running.speed) % running.duration : 0 };
      });
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const setKey = useCallback<Editing['setKey']>((target, property, next) => {
    const { clock: at, animation: open } = latest.current;
    if (!at || !open) return;
    change((now) => ({ ...now, animations: now.animations.map((one) => one.id === open.id ? withKey(one, target, property, at.time, next) : one) }), `key ${target} ${property} ${at.time.toFixed(2)}`);
  }, [change]);
  const move = useCallback<Editing['move']>((target, property, next) => {
    const { clock: at, animation: open } = latest.current;
    if (at && open?.kind === 'keys' && (at.recording || trackOf(open, target, property))) { setKey(target, property, next); return; }
    change((now) => property === 'intensity'
      ? withNode(now, target, { light: { ...now.nodes.find((node) => node.id === target)!.light, intensity: next[0] } })
      : withTarget(now, target, { [property]: next }), `move ${target} ${property}`);
  }, [change, setKey]);
  const valueOf = useCallback<Editing['valueOf']>((target, property) => {
    const { clock: at, animation: open, content: now } = latest.current;
    const track = at && trackOf(open, target, property);
    const node = now.nodes.find(({ id }) => id === nodeOf(target));
    const part = partOf(target);
    if (track) return sample(track.keys, at.time) ?? [0, 0, 0];
    if (property === 'intensity') return [node?.light.intensity ?? 0, 0, 0];
    const base = part === null ? node : { ...stage?.basePose(target), ...node?.parts[part] };
    return (base?.[property as 'position'] ?? [0, 0, 0]).map((number) => +number.toFixed(4)) as Vec;
  }, [stage]);

  const addAsset = useCallback((asset: Asset) => setAssets((now) => merge(now, [asset])), []);
  const place = useCallback(async (asset: Asset) => {
    try {
      const { measure } = await import('@/lib/import');
      const { clips, resized, ...pose } = await measure(asset);
      const node = newNode('model', { name: asset.name, asset: asset.id, ...pose });
      change((now) => ({
        ...now, nodes: [...now.nodes, node],
        animations: [...now.animations, ...clips.map(({ name, duration }) => newAnimation({ name: name || asset.name, kind: 'clip', node: node.id, clip: name, duration: Math.max(0.05, duration), loop: 'repeat', start: 'auto' }))],
      }), node.id);
      setSelection({ kind: 'node', id: node.id });
      if (resized) toast.info(t('The model was brought to a size of 2 m. Change it under “Scale”.'));
      return node.id;
    } catch (error) {
      console.error(error);
      toast.error(t('“{name}” could not be loaded.', { name: asset.name }));
      return null;
    }
  }, [change]);
  const bring = useCallback((files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    void (async () => {
      try {
        const { importFiles } = await import('@/lib/import');
        const added: Asset[] = [];
        await importFiles(files, (asset) => { addAsset(asset); added.push(asset); });
        for (const asset of added) if (asset.kind === 'model') await place(asset);
        const surroundings = added.find(({ kind }) => kind === 'environment');
        if (surroundings) change((now) => ({ ...now, environment: { ...now.environment, preset: 'file', file: surroundings.id } }), 'environment');
        toast.success(t('Imported.'));
      } catch (error) {
        console.error(error);
        toast.error(message(error));
      }
      setBusy(false);
    })();
  }, [addAsset, change, place]);

  async function save(): Promise<boolean> {
    setSaving(true);
    try {
      const picture = stage ? photograph(stage, 720, 450) : undefined;
      const { shop: now } = await request<SavedScene>('PUT', `/scenes/${scene.id}`, { ...value, preview: picture });
      setSaved(value);
      setShop(now);
      toast.success(t('Saved.'));
      return true;
    } catch (error) {
      toast.error(message(error));
      return false;
    } finally {
      setSaving(false);
    }
  }

  /** Without a selection the product visitors configure, with one a product for exactly that. */
  async function create(product: NewProduct) {
    setCreating(true);
    try {
      if (dirty && !await save()) return;
      const { edit, shop: now } = await request<{ edit: string; shop: Shop }>('POST', `/scenes/${scene.id}/product`, product);
      setShop(now);
      setOffer(null);
      toast.success(t('The product was created.'), { action: { label: t('Open'), onClick: () => window.open(edit, '_blank', 'noopener') } });
    } catch (error) {
      toast.error(message(error));
    } finally {
      setCreating(false);
    }
  }

  const frame = useCallback(() => {
    if (!stage) return;
    const target = latest.current.selection?.kind === 'node' ? latest.current.selection.id : undefined;
    const box = stage.bounds(target);
    const middle = box.min.clone().add(box.max).multiplyScalar(0.5);
    const distance = Math.max(0.3, box.min.distanceTo(box.max)) * 1.3 / Math.tan((stage.camera.fov * Math.PI) / 360) / 2;
    const away = stage.camera.position.clone().sub(stage.controls.target).setLength(distance);
    stage.fly({ target: middle.toArray(), position: middle.clone().add(away).toArray() }, 0.4);
  }, [stage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const field = event.target as HTMLElement;
      // Text fields have keys and an undo of their own.
      const typing = field.matches?.('input:not([type=range],[type=color],[type=checkbox]), textarea, select');
      const ctrl = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (typing || document.querySelector('[role=dialog]')) return;
      const { selection: chosen, content: now } = latest.current;
      const node = chosen?.kind === 'node' && partOf(chosen.id) === null ? chosen.id : null;
      const act = ctrl
        ? key === 'z' ? (event.shiftKey ? redo : undo) : key === 'd' && node ? () => { const copy = duplicateNode(now, node); change(() => copy.content, copy.id); setSelection({ kind: 'node', id: copy.id }); } : null
        : preview ? null
          : key === 'w' ? () => setTool('translate') : key === 'e' ? () => setTool('rotate') : key === 'r' ? () => setTool('scale') : key === 'f' ? frame
            : key === 'escape' ? () => { if (picking) setPicking(null); else setSelection(null); }
              : (key === 'delete' || key === 'backspace') && node ? () => { change((old) => removeNode(old, node), `delete ${node}`); setSelection(null); } : null;
      if (!act) return;
      event.preventDefault();
      act();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, change, frame, picking, preview]);

  const select = useCallback((next: Selection | null) => setSelection(next), []);
  const pick = useCallback<Editing['setPicking']>((answer) => setPicking(() => answer), []);
  const editing: Editing = {
    content, change, selection, select, stage, loaded, assets, addAsset, removeAsset: (id) => setAssets((now) => now.filter((asset) => asset.id !== id)), bring, place, busy,
    shop: shop && !shop.product ? { ...shop, base: content.configurator.basePrice } : shop, picking, setPicking: pick, clock, setClock, valueOf, move, setKey,
  };

  const drop = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (event.type === 'drop') bring([...event.dataTransfer.files]);
  };
  const tabs: Array<[Tab, string, typeof Boxes]> = [
    ['scene', t('Scene'), Boxes], ['assets', t('Files'), FolderOpen], ['materials', t('Materials'), Palette], ['animations', t('Animation'), Clapperboard], ['functions', t('Functions'), MousePointerClick], ['configurator', t('Configurator'), Blocks],
  ];
  const inspector: Record<Selection['kind'], (id: string) => JSX.Element> = {
    node: (id) => <NodeInspector target={id} />, material: (id) => <MaterialInspector id={id} />, animation: (id) => <AnimationInspector id={id} />,
    interaction: (id) => <InteractionInspector id={id} />, step: (id) => <StepInspector id={id} />, view: (id) => <ViewInspector id={id} />,
  };
  const kinds: Record<Selection['kind'], string> = { node: t('Object'), material: t('Material'), animation: t('Animation'), interaction: t('Function'), step: t('Step'), view: t('View') };

  return (
    <EditorContext.Provider value={editing}>
      <Editor
        back={{ href: '#/', label: t('Scenes') }} dirty={dirty} saving={saving} onSave={() => void save()}
        title={<input value={title} onChange={(event) => { const next = event.target.value; set((now) => ({ ...now, title: next }), 'title'); }} aria-label={t('Name of the scene')} className="h-8 w-56 min-w-0 rounded-[var(--radius-md)] border border-transparent bg-transparent px-1.5 font-medium hover:border-[var(--color-border)] focus-visible:border-[var(--color-accent)] focus-visible:ring-1 focus-visible:ring-[var(--color-accent)]" />}
        actions={(
          <>
            <IconButton icon={Undo2} label={t('Undo')} onClick={undo} disabled={!canUndo} />
            <IconButton icon={Redo2} label={t('Redo')} onClick={redo} disabled={!canRedo} />
            <button type="button" onClick={() => void copyShortcode(scene.id)} title={t('Copy shortcode')} className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-muted)] px-2.5 font-mono text-[11px] hover:text-[var(--color-accent-text)] max-md:hidden">{shortcode(scene.id)}<Copy className="size-3" aria-hidden /></button>
          </>
        )}
        view={(
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            {!preview && (
              <>
                <Segments label={t('Tool')} className="w-28 shrink-0" value={tool} onChange={setTool} items={[{ key: 'translate', label: `${t('Move')} (W)`, icon: Move3d }, { key: 'rotate', label: `${t('Rotate')} (E)`, icon: Rotate3d }, { key: 'scale', label: `${t('Scale')} (R)`, icon: Scale3d }]} />
                <IconButton icon={Magnet} label={t('Snap to a grid')} aria-pressed={snap} onClick={() => setSnap(!snap)} />
                <IconButton icon={world ? Globe : Grid2x2} label={world ? t('Axes of the scene') : t('Axes of the object')} onClick={() => setWorld(!world)} />
                <IconButton icon={Focus} label={`${t('Bring into view')} (F)`} onClick={frame} />
              </>
            )}
            <span className="flex-1" />
            {host.ai && !preview && <Button variant="ghost" size="sm" onClick={() => { setPlaying(false); setClock(null); setSelection(null); setAssisting(true); }}><Sparkles />{t('With AI')}</Button>}
            <Button variant="ghost" size="sm" aria-pressed={preview} onClick={() => { setPicking(null); setPlaying(false); setClock(null); setPreview(!preview); }}>{preview ? <Pencil /> : <Play />}{preview ? t('Edit') : t('Preview')}</Button>
          </div>
        )}
        left={(
          <>
            <PaneHead className="px-2"><Segments tabs naming className="flex-1" label={t('Parts of the editor')} value={tab} onChange={setTab} items={tabs.map(([key, label, icon]) => ({ key, label, icon }))} /></PaneHead>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {tab === 'scene' && <ScenePanel />}
              {tab === 'assets' && <AssetsPanel />}
              {tab === 'materials' && <MaterialsPanel />}
              {tab === 'animations' && <AnimationsPanel />}
              {tab === 'functions' && <FunctionsPanel />}
              {tab === 'configurator' && <ConfiguratorPanel creating={creating} onCreate={(publish) => void create({ name: title, publish, image: stage ? photograph(stage, 1200, 1200, 'image/jpeg') : '' })} />}
            </div>
          </>
        )}
        leftLabel={t('Content of the scene')}
        right={selection ? (
          <>
            <PaneHead><PaneTitle>{kinds[selection.kind]}</PaneTitle><IconButton icon={X} label={t('To the settings of the scene')} onClick={() => setSelection(null)} /></PaneHead>
            <div key={`${selection.kind} ${selection.id}`} className="min-h-0 flex-1 overflow-y-auto">{inspector[selection.kind](selection.id)}</div>
          </>
        ) : <SceneSettings />}
        rightLabel={t('Properties')} reveal={selection && `${selection.kind} ${selection.id}`}
      >
        <div className="flex min-w-0 flex-1 flex-col" onDragOver={drop} onDrop={drop}>
          <div className="relative min-h-0 flex-1">
            {preview
              ? <Preview data={{ id: scene.id, title, content, assets, shop: editing.shop, lang: host.lang, base: host.base }} onCreate={(choice, image) => setOffer({ selection: choice, image })} />
              : <Viewport tool={tool} snap={snap} world={world} onStage={setStage} onLoaded={onLoaded} />}
          </div>
          {!preview && clock && <Timeline playing={playing} setPlaying={setPlaying} />}
        </div>
      </Editor>
      {host.ai && <AiDialog open={assisting} onOpenChange={setAssisting} onTitle={(name) => { if (title === t('With AI') && name.trim()) set((now) => ({ ...now, title: name.trim() }), 'title'); }} />}
      <ConfirmDialog
        open={offer !== null} onOpenChange={(open) => { if (!open) setOffer(null); }} loading={creating} variant="default" title={t('Create a product from this configuration?')}
        description={t('WooCommerce gets a draft with the price, the options and a picture of this configuration. Visitors buy it as it is.')} confirmLabel={t('Create the product')}
        onConfirm={() => void create({ name: title, publish: false, ...offer! })}
      />
    </EditorContext.Provider>
  );
}

/** Exactly what visitors get. */
function Preview({ data, onCreate }: { data: SceneData; onCreate: (selection: Choice, image: string) => void }) {
  const element = useRef<HTMLDivElement>(null);
  const latest = useRef(onCreate);
  latest.current = onCreate;
  // The panels stay open beside the preview, so changes must reach it.
  const content = JSON.stringify(data.content);
  useEffect(() => {
    const place = document.createElement('div');
    element.current!.append(place);
    let mounted: Mounted | null = null;
    const timer = window.setTimeout(() => {
      mounted = mount(place, data, { create: { label: t('Create as a product'), run: (selection) => latest.current(selection, mounted?.stage?.snapshot(1200, 1200, 'image/jpeg') ?? '') } });
    }, 50);
    return () => { window.clearTimeout(timer); mounted?.destroy(); place.remove(); };
  }, [content]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="absolute inset-0 overflow-auto bg-white p-6 text-black [color-scheme:light]"><div ref={element} className="mx-auto max-w-6xl" /></div>;
}
