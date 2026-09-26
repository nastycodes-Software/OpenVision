/** What the scene has as a whole. Shown while nothing is selected. */
import { useState } from 'react';
import { Camera, Eye } from 'lucide-react';
import { round } from '@/components/Animations';
import { PaneHead, Segments } from '@/components/Chrome';
import { Hint, Section } from '@/components/Editor';
import { useEditor } from '@/components/EditorContext';
import { bind, Choice, Color, Pick, Range, Toggle, Vector } from '@/components/controls';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';
import { ruleOf } from '@/lib/scene';
import type { Content } from '@/scene/types';

type Group = 'environment' | 'render' | 'camera' | 'ui' | 'layout';

export function SceneSettings() {
  const { content, change, assets, stage } = useEditor();
  const [tab, setTab] = useState<'light' | 'camera' | 'look'>('light');
  const group = <G extends Group>(name: G) => bind<Content[G]>(ruleOf(name), content[name], (patch, key) => change((now) => ({ ...now, [name]: { ...now[name], ...patch } }), `${name} ${key}`));
  const environment = group('environment'), render = group('render'), camera = group('camera'), ui = group('ui'), layout = group('layout');
  const files = assets.filter(({ kind }) => kind === 'environment');

  return (
    <>
      <PaneHead className="pl-2">
        <Segments tabs className="flex-1" label={t('Settings of the scene')} value={tab} onChange={setTab} items={[{ key: 'light', label: t('Light') }, { key: 'camera', label: t('Camera') }, { key: 'look', label: t('Display') }]} />
      </PaneHead>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'light' && (
          <>
            <Section title={t('Environment')}>
              <Pick label={t('Light from all around')} {...environment('preset')} options={[
                ['studio', t('Studio with softboxes')], ['soft', t('Bright and soft')], ['room', t('Room with windows')], ['daylight', t('Blue sky')], ['sunset', t('Low sun')], ['night', t('Night with neon')],
                ...(files.length ? [['file', t('Own file (HDR, EXR)')] as ['file', string]] : []), ['none', t('None')],
              ]} />
              {content.environment.preset === 'file' && <Pick label={t('File')} value={String(content.environment.file)} options={[['0', t('Choose a file')], ...files.map(({ id, name }): [string, string] => [String(id), name])]} onChange={(id) => environment('file').onChange(Number(id))} />}
              <Range label={t('Brightness')} top={3} {...environment('intensity')} />
              <Range label={t('Rotation')} unit="°" {...environment('rotation')} />
              <Choice label={t('Background')} {...environment('background')} options={[['color', t('Colour')], ['transparent', t('None')], ['environment', t('Surroundings')]]} />
              {content.environment.background === 'color' && <Color label={t('Colour')} {...environment('color')} />}
              {content.environment.background === 'environment' && <Range label={t('Blur')} {...environment('blur')} />}
            </Section>
            <Section title={t('Rendering')}>
              <Pick label={t('Tones')} {...render('toneMapping')} options={[['neutral', t('Neutral, true colours')], ['agx', t('Soft, like film')], ['aces', t('High contrast')], ['none', t('Unchanged')]]} />
              <Range label={t('Exposure')} top={2.5} {...render('exposure')} />
            </Section>
            <Section title={t('Shadows')}>
              <Toggle label={t('Shadows')} {...render('shadows')} />
              {content.render.shadows && (
                <>
                  <Pick label={t('Sharpness')} value={String(content.render.shadowSize)} options={[['1024', t('Low, fast')], ['2048', t('Normal')], ['4096', t('High')]]} onChange={(size) => render('shadowSize').onChange(Number(size))} />
                  <Range label={t('Softness')} {...render('shadowSoftness')} />
                  <Toggle label={t('Invisible floor')} hint={t('Catches shadows at height 0.')} {...render('ground')} />
                  {content.render.ground && <Range label={t('Darkness on the floor')} {...render('groundOpacity')} />}
                </>
              )}
            </Section>
            <Section title={t('Effects')}>
              <Toggle label={t('Ambient occlusion')} hint={t('Darkens corners and gaps. Costs speed on phones.')} {...render('ao')} />
              {content.render.ao && <><Range label={t('Strength')} {...render('aoIntensity')} /><Range label={t('Radius')} top={1} unit="m" {...render('aoRadius')} /></>}
              <Range label={t('Bloom')} {...render('bloom')} />
              {content.render.bloom > 0 && <><Range label={t('From brightness')} {...render('bloomThreshold')} /><Range label={t('Spread')} {...render('bloomRadius')} /></>}
              <Toggle label={t('Fog')} {...render('fog')} />
              {content.render.fog && <><Color label={t('Colour')} {...render('fogColor')} /><Range label={t('Begins at')} top={30} step={0.1} unit="m" {...render('fogNear')} /><Range label={t('Hides all at')} top={100} step={0.1} unit="m" {...render('fogFar')} /></>}
            </Section>
          </>
        )}
        {tab === 'camera' && (
          <>
            <Section title={t('The view at the start')}>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={!stage} onClick={() => { const view = round(stage!.view()); change((now) => ({ ...now, camera: { ...now.camera, ...view } }), 'camera view'); }}><Camera />{t('Use the current view')}</Button>
                <Button size="sm" variant="ghost" disabled={!stage} onClick={() => stage!.home(0.6)}><Eye />{t('Show')}</Button>
              </div>
              <Vector label={t('Position')} {...camera('position')} />
              <Vector label={t('Looks at')} {...camera('target')} />
              <Range label={t('Angle of view')} unit="°" {...camera('fov')} />
            </Section>
            <Section title={t('What visitors may do')}>
              <Toggle label={t('Turn')} {...camera('orbit')} />
              <Toggle label={t('Zoom')} hint={t('With Ctrl and the mouse wheel, so the page still scrolls, or with two fingers.')} {...camera('zoom')} />
              <Toggle label={t('Move sideways')} {...camera('pan')} />
              {content.camera.orbit && <><Range label={t('Highest view')} unit="°" {...camera('minPolar')} /><Range label={t('Lowest view')} unit="°" {...camera('maxPolar')} /><Hint>{t('0° is from above, 90° level with the floor.')}</Hint></>}
              {content.camera.zoom && <><Range label={t('Smallest distance')} top={20} step={0.1} unit="m" {...camera('minDistance')} /><Range label={t('Largest distance')} top={50} step={0.1} unit="m" {...camera('maxDistance')} /></>}
            </Section>
            <Section title={t('Turns by itself')}>
              <Toggle label={t('Turns by itself')} {...camera('autoRotate')} />
              {content.camera.autoRotate && <Range label={t('Speed')} top={5} step={0.1} {...camera('autoRotateSpeed')} />}
            </Section>
          </>
        )}
        {tab === 'look' && (
          <>
            <Section title={t('Size')}>
              <Range label={t('Height')} unit="px" {...layout('height')} />
              <Range label={t('Height on phones')} unit="px" {...layout('heightMobile')} />
              <Range label={t('Outer corners')} step={1} unit="px" {...layout('radius')} />
              <Hint>{t('The width is that of the place where the shortcode stands.')}</Hint>
            </Section>
            <Section title={t('Panel of the configurator')}>
              <Choice label={t('Side')} {...layout('side')} options={[['left', t('Left')], ['right', t('Right')]]} />
              <Range label={t('Width')} unit="px" {...layout('panelWidth')} />
            </Section>
            <Section title={t('Colours of panel, buttons and texts')}>
              <div>
                <Color label={t('Background')} {...ui('background')} /><Color label={t('Text')} {...ui('text')} /><Color label={t('Buttons and selection')} {...ui('accent')} /><Color label={t('Text on buttons')} {...ui('accentText')} />
              </div>
              <Range label={t('Corners')} step={1} unit="px" {...ui('radius')} />
              <Range label={t('Text size')} step={1} unit="px" {...ui('fontSize')} />
              <Hint>{t('The font is that of your website.')}</Hint>
            </Section>
          </>
        )}
      </div>
    </>
  );
}
