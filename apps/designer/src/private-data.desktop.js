/* The owner's private files, for the desktop app. The app reads them from its data folder at every
   start (apps/desktop/src-tauri/src/main.rs), so the installer never contains them. vite.config.js
   puts this file in place of private-data.js. */
const files = globalThis.CABINET_STUDIO_FILES ?? {};
const clean = (text) =>
  (text ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .trim();

export const pricesText = clean(files.prices);
export const projectsText = clean(files.projects);
