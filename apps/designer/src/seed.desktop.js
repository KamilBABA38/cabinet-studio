/* Desktop app only: takes over new files from the app's private folder. vite.config.js puts this file
   in place of seed.js. Must run before core.js reads localStorage. */
import { lineCraftItems } from './linecraft.js';
import { pricesText, projectsText } from './private-data.js';
import { takeOverFiles } from './take-over-files.js';

const problems = takeOverFiles(localStorage, { pricesText, projectsText }, lineCraftItems());
if (problems.length) alert(problems.join('\n\n'));
