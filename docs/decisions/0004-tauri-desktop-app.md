# 4. The Windows app is built with Tauri

Date: 2026-12-23. Status: accepted. Replaces the part of [decision 1](0001-typescript-web-first.md)
that planned Electron.

## Decision

`apps/desktop` puts the designer's page in a Windows program with Tauri 2. The page is drawn by
WebView2, the Edge engine that is already part of Windows 10 and 11. `pnpm package` makes one
installer that needs no admin rights.

## Why

- The installer is about one megabyte. Electron would add its own copy of Chromium, more than 100 MB, and
  each of its security fixes would need a new release from us. Windows updates WebView2 itself.
- It is the engine the app was made and tested in, so WebGL, WebGPU, printing and downloads behave as
  in the browser.

## Measured

On 2026-12-23, version 0.1.0, Windows 11 Pro, Intel Core i7-9700K, 16 GB RAM, NVIDIA RTX 2070 SUPER, SSD,
WebView2 159. This PC is stronger than a usual office PC; weaker ones were not measured.

| What                                                    | Result                |
| ------------------------------------------------------- | --------------------- |
| Installer                                               | 0.98 MB               |
| Installed                                               | 2.7 MB                |
| Start until the plan is visible, 5 starts, no restart   | 0.54 to 0.58 s        |
| Memory with the plan open, all 7 processes (private)    | 96 MB                 |
| Memory with the 3D view open, all 7 processes (private) | 242 MB                |
| Processor use when idle, share of the whole PC          | 0.4% plan, 0% 3D view |

## How it stays safe

- **The page has no native commands.** The program reads the two private files at start and hands
  their text to the page. There is no list of allowed commands, because it is empty.
- **The content security policy** in `tauri.conf.json` allows only the app itself, `dl.polyhaven.org`
  for photos and one folder of `cdn.jsdelivr.net` for the denoiser. `e2e/desktop.spec.ts` runs the page
  under the same policy.
- **Projects cannot get in.** `vite build --mode desktop` replaces the two modules that read
  `apps/designer/private/` and stops if any file from there except the price list is loaded. After that,
  `src/check-private-data.js` searches the page and the finished program for every project on this PC,
  and `pnpm package` deletes the installer if it finds one. Tauri's compression is off so that
  the program can be searched; the installer compresses it anyway.

## Partner prices

Changed on 2026-12-23: the owner wants the LineCraft partner prices in every copy of the app, so
`linecraft-prices.txt` is in Git and in the installer. Whoever has the repository or the installer can
read them, and Git keeps old versions, so the repository must stay private. The release job stops if it
is not.

## Do not change

Saved projects belong to the identifier `com.cabinetstudio.desktop` and the address
`https://tauri.localhost`. Changing `identifier` or `useHttpsScheme` makes the app start empty.

## Consequences

- Building needs Rust and the Microsoft C++ build tools. Using the app does not.
- A PC without WebView2 needs the internet during installation.
- The installer is not signed, so Windows shows a SmartScreen warning. There are no automatic updates.
