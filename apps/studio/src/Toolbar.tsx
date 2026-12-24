import { useRef } from 'react';
import { downloadDesign, readDesign } from './files';
import type { Locale } from './messages';
import { SelectField } from './SelectField';
import { catalog, hasUnsavedChanges, newDocument, useMessages, useStudio } from './store';

export type View = '3d' | 'plan';

const LOCALES: readonly { id: Locale; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'tr', name: 'Türkçe' },
];

interface ToolbarProps {
  readonly view: View;
  readonly onViewChange: (view: View) => void;
}

export function Toolbar({ view, onViewChange }: ToolbarProps) {
  const t = useMessages();
  const { history, locale, load, markSaved, notify, setLocale, undo, redo } = useStudio();
  const fileInput = useRef<HTMLInputElement>(null);

  const mayDiscard = () => !hasUnsavedChanges() || window.confirm(t.discardChanges);

  const openFile = async (file: File) => {
    try {
      load(readDesign(await file.text(), catalog));
    } catch {
      notify({ kind: 'open-failed' });
    }
  };

  return (
    <header className="toolbar">
      <strong>Cabinet Studio</strong>
      <button
        onClick={() => {
          if (mayDiscard()) load(newDocument());
        }}
      >
        {t.newDesign}
      </button>
      <button
        onClick={() => {
          if (mayDiscard()) fileInput.current?.click();
        }}
      >
        {t.open}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Clear it so choosing the same file again still fires a change event.
          event.target.value = '';
          if (file) void openFile(file);
        }}
      />
      <button
        onClick={() => {
          downloadDesign(history.present);
          markSaved();
        }}
      >
        {t.save}
      </button>
      <button onClick={undo} disabled={history.past.length === 0}>
        {t.undo}
      </button>
      <button onClick={redo} disabled={history.future.length === 0}>
        {t.redo}
      </button>
      <div className="segmented" role="group" aria-label={t.view}>
        <button
          aria-pressed={view === '3d'}
          onClick={() => {
            onViewChange('3d');
          }}
        >
          {t.view3d}
        </button>
        <button
          aria-pressed={view === 'plan'}
          onClick={() => {
            onViewChange('plan');
          }}
        >
          {t.viewPlan}
        </button>
      </div>
      <SelectField label={t.language} value={locale} options={LOCALES} onChange={setLocale} />
    </header>
  );
}
