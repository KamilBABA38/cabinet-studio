# 8. Photos are calculated by our own engine on WebGPU

Date: 2026-12-23. Status: accepted.

## Decision

`apps/designer/src/photo/` calculates the realistic photos: a path tracer written for WebGPU, with its
own search tree, lights, film curve and appliances. The earlier engine, the `three-gpu-pathtracer`
package on WebGL, stays only for computers without WebGPU and for a graphics card that failed twice.

## Why

- The owner wants photos that look like a customer's home, as fast as the computer allows. The earlier
  engine spent about 30 seconds only on preparing its shader for the first photo, and calculated every
  part of the picture equally long.
- WebGPU has compute shaders. They prepare in about 2 seconds, let us spend light only where the
  picture is not clean yet, and hand the result to the noise filter without a copy through the
  processor.
- WebView2 and Edge have had WebGPU for years, so the Windows app needs nothing new.

Not chosen: a render service on the internet (cost, and customers' kitchens would leave the PC), and
Blender or another program beside the app (hundreds of megabytes).

## How it works

| File                             | Task                                                                      |
| -------------------------------- | ------------------------------------------------------------------------- |
| `tracer.js`, `shader.js`         | The engine: scene, textures and programs stay ready between photos        |
| `bvh.js`, `pack.js`, `worker.js` | Search tree over all triangles, built beside the page so nothing freezes  |
| `plan.js`                        | Qualities, and how much work one step may be on this graphics card        |
| `lights.js`, `develop.js`        | Lamps, windows, sun; exposure, white balance                              |
| `shader-develop.js`              | Film curve                                                                |
| `scene.js`                       | Reads the three.js scene                                                  |
| `fittings.js`, `extras.js`       | Appliances, sinks, faucets, windows and small objects, for the photo only |

- **Colours stay true.** Exposure and white balance are measured on the light, not on the picture, so a
  dark kitchen stays dark. A door in even light may differ from its swatch only by light and shade.
- **Decoration is only in the picture.** It is made for the photo and never becomes an item, so it cannot
  reach the project, the price list or the 3D view. A browser test checks this.
- **Part of the light is a photographer's trick, not physics.** The view through windows is darkened,
  daylight is less blue and green than outside, and the ceiling gives back a little extra light.
- **A photo stops by itself** when every part is clean enough, or when its time is up. The noise filter
  runs on what is there.
- **Steps are short** (about 30 ms), measured on the card itself, so the computer stays usable.
- **When the graphics card is lost** the photo starts once more with smaller textures, then with the
  earlier engine. Texture pictures are kept in normal memory (`willReadFrequently`), because the
  browser empties the others when that happens, and stone and doors would turn black.

## The user's own picture outside the window

- `outside.js` has the choice (`P.opts.outside` for all windows, `item.out` for one) and the fit; both are
  optional, so `v` stays 5. The picture is kept like the user's countertop photos, as a material of the
  kind `view`, so project files and backups carry it. One that no project uses is deleted at the start.
- The picture stands 60 inches behind the wall. This is nearer than a real garden, on purpose: from an
  angle, a picture further away would show mostly its edge. Beyond its edges it goes on mirrored.
- The windows of a wall that share a picture look at the same one, as at one garden.
- **It does not light the room.** Daylight stays the same with every picture, so cabinet colours stay
  true. In evening light the picture is dark.

## Measured

On 2026-12-23, Windows 11 Pro, Intel Core i7-9700K, 16 GB RAM, NVIDIA RTX 2070 SUPER 8 GB (driver
610.88), Edge 159, nothing else using the graphics card. Seconds from the click on Render, with the 3D view not
opened before (opening it is about 2 seconds of each time). Three runs each; shaders and downloads
were already kept by the browser, except in the run marked *.

| Quality, sample kitchen | Before (0.2.0)        | Now                | Faster |
| ----------------------- | --------------------- | ------------------ | ------ |
| Fast, 1600 x 900        | 67.9* / 52.2 / 52.8   | 6.7 / 6.4 / 6.5    | 8 x    |
| Good, 1920 x 1080       | 103.7 / 103.6 / 105.1 | 10.9 / 10.9 / 10.9 | 10 x   |
| Best, 2560 x 1440       | 479.0 / 484.0 / 487.2 | 32.9 / 33.3 / 33.1 | 15 x   |

| Quality, only now | Two-tone kitchen with island | Bathroom           |
| ----------------- | ---------------------------- | ------------------ |
| Fast              | 7.3 / 7.3 / 7.2              | 4.8 / 4.8 / 4.9    |
| Good              | 12.6 / 12.6 / 12.7           | 7.9 / 7.9 / 8.0    |
| Best              | 39.9 / 40.0 / 39.8           | 23.6 / 23.4 / 23.5 |

- The first clean preview is there after 3 to 6 seconds; before, after 22 to 47.
- A second photo of the same kitchen, for example with evening light, starts in 0.3 seconds, because the
  scene is still on the graphics card.
- The window stands still for at most 2 seconds, while the 3D view is opened (before: 2.5), and not
  at all for a second photo.
- Limits for `good` and `best` were chosen by comparing with a photo of several times as many rays:
  on average less than 1 step of 255 apart.
- Not measured: a weak computer, and graphics built into the processor. There the time limit in `plan.js`
  stops the photo after 25, 75 or 300 seconds, and the noise filter cleans what is there.

## Files from outside

Nothing new is stored in the repository. The photo loads these while it is made, from the two addresses
that the content security policy already allowed:

- Poly Haven, all CC0: the outside view `charolettenbrunn_park` (6.7 MB, instead of
  `suburban_garden`, 6.6 MB), and the models and textures that were already used, less the pears.
- Open Image Denoise weights `rt_hdr_calb_cnrm` (Intel, Apache 2.0) from the `oidn-web` package, 1.8 MB,
  as large as the file used before.

Range, dishwasher, fridge, hood, sinks, faucets, window sashes, mirror, soap and spoons are our own
code and copy no manufacturer's model.
