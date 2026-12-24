/* The owner's private files, for the desktop app. The partner prices are built into the app; a price
   file in the app's data folder counts instead of them. Projects come only from that folder, which the
   app reads at every start (apps/desktop/src-tauri/src/main.rs), so the installer never contains them.
   vite.config.js puts this file in place of private-data.js. */
const builtIn = import.meta.glob('../private/linecraft-prices.txt', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const files = globalThis.CABINET_STUDIO_FILES ?? {};
const clean = (text) =>
  (text ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .trim();

export const pricesText = clean(files.prices) || clean(Object.values(builtIn)[0]);
export const projectsText = clean(files.projects);
