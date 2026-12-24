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

## Desktop app

```powershell
pnpm package
```

This makes `apps/desktop/dist/Cabinet Studio Setup <version>.exe`, an installer for Windows 10 and 11
(64-bit) that needs no admin rights. It contains the partner
prices, so give it only to people who may see them. It stops if a project from
`apps/designer/private/` is in the result. The installer is not signed, so Windows warns about an unknown publisher.

Building needs two free tools:

- [Rust](https://rustup.rs) for `x86_64-pc-windows-msvc`
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the C++
  compiler and a Windows SDK (needs admin rights)

### Releases

Every push to `main` runs the checks on GitHub. If they pass, GitHub builds the installer and publishes
it under Releases with the next number: 0.2.0, 0.2.1, 0.2.2 and so on. If a check fails, nothing is
published. The numbers come from the release tags, so nobody has to edit a file. For a bigger step, such
as 0.3.0, set that version in `apps/desktop/package.json` before the push.

A release stops if the repository is not private.

At start the installed app also looks in `%APPDATA%\com.cabinetstudio.desktop\private` for
`linecraft-prices.txt` and `projects.json`, in the same format as in `apps/designer/private/`. Both are
optional, a price file there counts instead of the built-in prices, and a changed file is taken over
once. It
keeps its own data in `%LOCALAPPDATA%\com.cabinetstudio.desktop`. Turkish guide:
[docs/tr/masaustu.md](docs/tr/masaustu.md).

## Check

```powershell
pnpm check
pnpm e2e
```

## Layout

| Path               | Contents                                                               |
| ------------------ | ---------------------------------------------------------------------- |
| `apps/designer`    | **The application**: plan, elevations, 3D, photo render, prices, quote |
| `apps/desktop`     | Windows app and installer around the designer                          |
| `apps/studio`      | Earlier first slice built on the typed packages (`pnpm dev:studio`)    |
| `packages/units`   | Exact lengths and money, fractional inch input/output                  |
| `packages/catalog` | Catalog format, validation and a sample catalog                        |
| `packages/design`  | Design document, commands, undo, layout, file format                   |
| `packages/quote`   | Pricing                                                                |
| `e2e`              | Browser tests                                                          |
| `docs`             | Architecture, roadmap and decisions                                    |

`apps/designer/private/` holds partner prices and saved projects. The prices are in Git and in the
installer, so this repository must stay private. Git ignores the projects, so back them up yourself, and
never publish or send a `pnpm build` result: it contains both.
