# Cabinet Studio

Kitchen, bath and cabinet design software (working name). Türkçe kılavuz:
[docs/tr/baslangic.md](docs/tr/baslangic.md).

## Start

Needs Node.js 26 and pnpm 12.

```powershell
pnpm install
pnpm dev
```

Then open http://localhost:5173.

## Check

```powershell
pnpm check
pnpm e2e
```

## Layout

| Path               | Contents                                                               |
| ------------------ | ---------------------------------------------------------------------- |
| `apps/designer`    | **The application**: plan, elevations, 3D, photo render, prices, quote |
| `apps/studio`      | Earlier first slice built on the typed packages (`pnpm dev:studio`)    |
| `packages/units`   | Exact lengths and money, fractional inch input/output                  |
| `packages/catalog` | Catalog format, validation and a sample catalog                        |
| `packages/design`  | Design document, commands, undo, layout, file format                   |
| `packages/quote`   | Pricing                                                                |
| `e2e`              | Browser tests                                                          |
| `docs`             | Architecture, roadmap and decisions                                    |

`apps/designer/private/` holds partner prices and saved projects. Git ignores it, so back it up
yourself, and never publish or send a build: it contains those prices.
