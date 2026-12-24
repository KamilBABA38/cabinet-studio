/* The owner's private files, for the browser version. Vite copies them into the page when it builds,
   so a browser build contains them. The desktop app uses private-data.desktop.js instead.
   Both files live in ../private and may be missing. Git has the prices, never the projects. */
const prices = import.meta.glob('../private/linecraft-prices.txt', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const projects = import.meta.glob('../private/projects.json', { import: 'default', eager: true });

export const pricesText = String(Object.values(prices)[0] ?? '').trim();
export const savedData = Object.values(projects)[0];
