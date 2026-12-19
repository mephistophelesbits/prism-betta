# Prism · A living aquarium

[Open the aquarium](https://lumi.kianfong.com/) · [Explore Twin mode](https://lumi.kianfong.com/)

A real-time virtual halfmoon betta with a flexible body, flowing fins, and a simulated wake. The fish alternates between swimming, hovering, resting, looking for food and surfacing for air. Swimming effort, hunger, fatigue and a short memory of feeding locations influence those decisions.

[![Lumi, a red and blue halfmoon betta, swimming in the Prism aquarium](docs/lumi-aquarium.jpg)](https://lumi.kianfong.com/)

## Run locally

Serve the static files from the repository root with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Visit [localhost:8000](http://localhost:8000/). The aquarium needs no build step or external assets. Standard water simulation runs on the CPU. The higher water quality settings require a browser and device with WebGPU support.

## Explore

- Tap the water to draw the fish toward a point or use **Feed** to drop pellets.
- **Size** adjusts the fish from 60% to 135%. The browser saves the setting locally when storage is available.
- **Twin** shows the simulated needs and current behavior. Select an organ to magnify it.
- **X-ray** shows the rig, forces and wake. Pause, advance one frame, inspect a point or save a JSON snapshot from **Data**.
- Press **X** for X-ray and **G** for performance settings.

The organ overlay is schematic. The physiology uses estimated parameters on a compressed timescale. The model has no measurements from an individual animal. The swimmer and water models approximate fluid–structure interactions for real-time rendering.

## Source

The app in `dist/` and the checks in `tests/` match Prism release 15.

| File in dist | Purpose |
| --- | --- |
| model.js | Fish geometry, pose, shaders and fallback rendering |
| swim.js | Motion, forces, muscle activation and fin deformation |
| wake.js and compute.js | CPU and WebGPU water simulation |
| aquarium.js | Behavioral state, scene and interaction |
| xray.js | Anatomy, simulation data and frame inspection |
| lab.js | Performance settings and benchmarks |

## Checks

Run the dependency-free checks from the repository root with a current Node.js runtime.

```sh
node tests/swimming.cjs
node tests/tail.cjs
node tests/wake.cjs
```

The optional rasterization test in `tests/volume.cjs` uses `@napi-rs/canvas`. The optional GPU test in `tests/compute.cjs` uses the `webgpu` package on a Vulkan host.

## Licence

MIT. See [LICENSE](LICENSE).
