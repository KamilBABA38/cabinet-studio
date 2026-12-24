# 3. The Cabinet Designer app is the product

Date: 2026-12-23. Status: accepted.

## Decision

The owner built a complete Cabinet Designer (one HTML file) in another session and wants exactly that
app here. It was moved in unchanged as `apps/designer` and is what `pnpm dev` and `pnpm build` run.
The earlier first slice stays in `apps/studio` as the reference for the typed packages.

## How it was moved

- The code was split by section (`core.js`, `view3d.js`, `linecraft.js`, `styles.css`), formatted,
  and cleared of unused variables. Logic was not rewritten.
- Libraries come from npm at the exact versions the original loaded from a CDN. three.js (0.170.0) and
  three-gpu-pathtracer (0.0.23) are pinned together: later versions of the path tracer lack the
  renderer the app uses, and the app patches its shader source. Do not update them casually.
- Both versions were opened with the same saved projects. The plan, library, elevations, price list,
  catalog, printed quote, CSV files, project file and 3D pictures were identical.

## Consequences

- The designer uses inches as floating point numbers and plain JavaScript, unlike `packages/`. Move a
  rule into a package when it needs real change, with tests that pin today's behaviour first.
- Photo textures, props, sky and the denoiser's weights still load from the internet.
- Partner prices and projects live in `apps/designer/private/`. A build contains them. Projects are
  outside Git; the prices are in it since [decision 4](0004-tauri-desktop-app.md) was changed.
- Saved data keeps its `kd.` localStorage keys and version 4 project format.
