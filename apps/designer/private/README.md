# Private data

Git ignores everything here except this file. Keep your own backup.

- `linecraft-prices.txt`: LineCraft partner prices (your cost). Without it the app shows no prices.
- `projects.json`: a copy of your saved projects, loaded once in a browser that has none.

A production build (`pnpm build`) contains this data. Do not publish or send it to anyone. The Windows
installer (`pnpm package`) does not contain it.
