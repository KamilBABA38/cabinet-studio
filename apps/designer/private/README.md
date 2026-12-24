# Private data

Confidential. The GitHub repository must stay private, because it contains the prices.

- `linecraft-prices.txt`: LineCraft partner prices (your cost). In Git and in the Windows app.
- `projects.json`: a copy of your saved projects, loaded once in a browser that has none. Git ignores
  it, so keep your own backup.

A production build (`pnpm build`) contains both. The Windows installer (`pnpm package`) contains the
prices, not the projects. Whoever gets one of them can read what is inside.
