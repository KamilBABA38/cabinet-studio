import { useEffect, useState } from 'react';
import { CatalogPanel } from './CatalogPanel';
import { DesignPanel } from './DesignPanel';
import { PlanView } from './PlanView';
import { SceneView } from './scene/SceneView';
import { hasUnsavedChanges, useMessages, useStudio } from './store';
import { Toolbar, type View } from './Toolbar';

export function App() {
  const [view, setView] = useState<View>('3d');
  const locale = useStudio((state) => state.locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    window.addEventListener('keydown', handleShortcut);
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => {
      window.removeEventListener('keydown', handleShortcut);
      window.removeEventListener('beforeunload', warnBeforeLeaving);
    };
  }, []);

  return (
    <div className="app">
      <Toolbar view={view} onViewChange={setView} />
      <CatalogPanel />
      <main>
        {view === '3d' ? <SceneView /> : <PlanView />}
        <NoticeBar />
      </main>
      <DesignPanel />
    </div>
  );
}

function NoticeBar() {
  const t = useMessages();
  const notice = useStudio((state) => state.notice);
  return (
    <div className="notice" role="status">
      {notice?.kind === 'wall-full' && t.wallFull(notice.sku)}
      {notice?.kind === 'open-failed' && t.openFailed}
    </div>
  );
}

function handleShortcut(event: KeyboardEvent): void {
  // Text fields keep their own undo and delete behaviour.
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;

  const { run, undo, redo, selectedId } = useStudio.getState();
  const key = event.key.toLowerCase();
  const command = event.ctrlKey || event.metaKey;

  if (command && (key === 'y' || (key === 'z' && event.shiftKey))) redo();
  else if (command && key === 'z') undo();
  else if (key === 'delete' && selectedId) run({ type: 'remove-placement', id: selectedId });
  else return;
  event.preventDefault();
}

function warnBeforeLeaving(event: BeforeUnloadEvent): void {
  if (hasUnsavedChanges()) event.preventDefault();
}
