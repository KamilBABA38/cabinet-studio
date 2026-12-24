/* Brings the user's own projects into a browser that has never opened the app.
   ../private/projects.json is a copy of the app's saved data ({ "kd.projects": "...", ... }) and is
   not in Git. Existing data is never touched. Must run before core.js reads localStorage. */
import { savedData } from './private-data.js';

if (savedData && localStorage.getItem('kd.projects') === null) {
  for (const [key, value] of Object.entries(savedData)) localStorage.setItem(key, value);
}
