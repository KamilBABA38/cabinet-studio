import { sampleCatalog, type Product } from '@studio/catalog';
import {
  applyCommand,
  createDocument,
  createHistory,
  findFreeOffset,
  pushHistory,
  redo,
  undo,
  type DesignCommand,
  type DesignDocument,
  type History,
  type Wall,
} from '@studio/design';
import { create } from 'zustand';
import { messages, preferredLocale, type Locale, type Messages } from './messages';

/** The only catalog so far. Loading others is a roadmap item. */
export const catalog = sampleCatalog;

type Notice =
  { readonly kind: 'wall-full'; readonly sku: string } | { readonly kind: 'open-failed' };

interface StudioState {
  readonly history: History<DesignDocument>;
  /** The document as last saved or opened; compared by identity to detect unsaved changes. */
  readonly saved: DesignDocument;
  readonly selectedId: string | undefined;
  readonly notice: Notice | undefined;
  readonly locale: Locale;

  run: (command: DesignCommand) => void;
  addProduct: (product: Product, wall: Wall) => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | undefined) => void;
  load: (document: DesignDocument) => void;
  markSaved: () => void;
  notify: (notice: Notice) => void;
  setLocale: (locale: Locale) => void;
}

const blank = createDocument(catalog, 'Untitled');

export const useStudio = create<StudioState>()((set, get) => {
  /** Replaces the history and drops a selection that no longer exists in it. */
  const show = (history: History<DesignDocument>) => {
    const { selectedId } = get();
    const stillExists = history.present.placements.some(({ id }) => id === selectedId);
    set({ history, selectedId: stillExists ? selectedId : undefined, notice: undefined });
  };

  return {
    history: createHistory(blank),
    saved: blank,
    selectedId: undefined,
    notice: undefined,
    locale: preferredLocale(),

    run: (command) => {
      const { history } = get();
      show(pushHistory(history, applyCommand(history.present, command)));
    },
    addProduct: (product, wall) => {
      const offset = findFreeOffset(get().history.present, catalog, product, wall);
      if (offset === undefined) {
        set({ notice: { kind: 'wall-full', sku: product.sku } });
        return;
      }
      const id = crypto.randomUUID();
      get().run({ type: 'add-placement', placement: { id, sku: product.sku, wall, offset } });
      set({ selectedId: id });
    },
    undo: () => {
      show(undo(get().history));
    },
    redo: () => {
      show(redo(get().history));
    },
    select: (selectedId) => {
      set({ selectedId });
    },
    load: (document) => {
      set({
        history: createHistory(document),
        saved: document,
        selectedId: undefined,
        notice: undefined,
      });
    },
    markSaved: () => {
      set({ saved: get().history.present });
    },
    notify: (notice) => {
      set({ notice });
    },
    setLocale: (locale) => {
      set({ locale });
    },
  };
});

export function useDesign(): DesignDocument {
  return useStudio((state) => state.history.present);
}

export function useMessages(): Messages {
  return useStudio((state) => messages[state.locale]);
}

export function hasUnsavedChanges(): boolean {
  const { history, saved } = useStudio.getState();
  return history.present !== saved;
}

export function newDocument(): DesignDocument {
  return createDocument(catalog, 'Untitled');
}
