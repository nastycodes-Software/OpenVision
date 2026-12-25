import { Component, StrictMode, useLayoutEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { t } from '@/lib/i18n';
import { answerPending, usePending, useRoute } from '@/lib/router';
import { Files } from '@/screens/Files';
import { Overview } from '@/screens/Overview';
import { SceneEditor } from '@/screens/SceneEditor';
import './index.css';

function App() {
  const route = useRoute();
  const pending = usePending();
  const scene = /^#\/scenes\/(\d+)(\/ai)?$/.exec(route);
  const focus = scene !== null;
  // Before the screen is drawn, so a scene does not start in the smaller window.
  useLayoutEffect(() => window.parent.openvisionFrame?.route(route, focus), [route, focus]);
  return (
    <>
      <AppShell route={route} focus={focus}>
        <Failure key={route}>{scene ? <SceneEditor id={Number(scene[1])} assist={!!scene[2]} /> : route === '#/files' ? <Files /> : <Overview />}</Failure>
      </AppShell>
      <ConfirmDialog open={pending !== null} onOpenChange={(open) => { if (!open) answerPending(false); }} title={t('Leave without saving?')} description={t('Your changes will be lost.')} confirmLabel={t('Leave')} onConfirm={() => answerPending(true)} />
      <Toaster />
    </>
  );
}

class Failure extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <div role="alert" className="grid h-full place-content-center justify-items-center gap-3"><p>{t('Something went wrong.')}</p><Button onClick={() => window.location.reload()}>{t('Try again')}</Button></div>
      : this.props.children;
  }
}

createRoot(document.getElementById('openvision')!).render(<StrictMode><App /></StrictMode>);
