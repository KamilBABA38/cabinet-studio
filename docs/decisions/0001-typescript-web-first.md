# 1. TypeScript, web first, desktop later

Date: 2026-12-23. Status: accepted. For Windows,
[decision 4](0004-tauri-desktop-app.md) uses Tauri instead of Electron.

## Decision

One TypeScript code base with React for the interface and three.js for 3D. It runs in the browser now
and will be packaged for Windows with Electron when offline use or local files require it.

## Why

- One language and one set of tools for rules, interface, 3D and tests.
- Sharing designs, 360° views and catalog updates are web features by nature.
- Browser tests exercise the real product automatically.

## Alternatives

- **C# / .NET (WPF):** strong on Windows, but web and Mac would need a second interface.
- **C++ / Qt:** fastest and closest to CAD kernels, but much slower to develop.

## Consequences

- Very large scenes will need instancing and level of detail.
- Photorealistic rendering needs a separate renderer (path tracing in the browser or on a server).
- TypeScript stays on 6.0 until typescript-eslint supports 7. Check when updating dependencies.
