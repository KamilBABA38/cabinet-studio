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

## Measured

TIMES

## Files from outside

Nothing new is stored in the repository. The photo loads these while it is made, from the two addresses
that the content security policy already allowed:

- Poly Haven, all CC0: the outside view `charolettenbrunn_park` (6.7 MB, instead of
  `suburban_garden`, 6.6 MB), and the models and textures that were already used, less the pears.
- Open Image Denoise weights `rt_hdr_calb_cnrm` (Intel, Apache 2.0) from the `oidn-web` package, 1.8 MB,
  as large as the file used before.

Range, dishwasher, fridge, hood, sinks, faucets, window sashes, mirror, soap and spoons are our own
code and copy no manufacturer's model.
