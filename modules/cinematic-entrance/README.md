# STRATA — Cinematic Manufacturing Entrance
## Masterpass V1.1 implementation preview (alpha.1)
Independent visualization concept. No main STRATA project was modified. No Jam OS branding. All geometry and textures are procedural; Polydeck is a reference brand, not a commissioning claim.

### Run the preview
Open `dist/index.html` in Chrome/Edge on a device with WebGL 2 and internet access. Three.js r180 is loaded from a pinned CDN URL. If file URLs are restricted, run `python -m http.server 8080 --directory dist` from the source folder and open http://localhost:8080. The browser must be able to reach jsDelivr. The page contains a clear error state if the dependency cannot load. No substitute rendering engine is provided.

### Build with local Three.js
From this folder, use Node 22+ and Python 3.10+:
```
npm install
npm run build
npm test
python -m http.server 8080 --directory dist
```
The build detects installed Three.js and copies its genuine modules and MIT license to `dist/vendor`, changing the HTML import to the local copy. Serve that dist directory; it is then designed to operate without CDN access. This local-vendor branch was not exercised here because npm registry access was blocked. The supplied deployment ZIP is the CDN-dependent build, not an offline bundle.

### Controls
Enter Presentation emits `strata:enter` and opens an intentionally independent completion screen; Return resets the cycle. Pause / Resume and fullscreen controls; Space toggles pause, Escape resets, D toggles renderer diagnostics, 1/2/3 select mobile/high/ultra quality. `window.STRATA` exposes dispatch, getSnapshot, setQuality, subscribe and dispose. Seek is in 60 Hz tick units, e.g. `STRATA.dispatch({type:'seek',tick:28*60})`. Application scene uses one Three.js animation callback.

### Code map
- `specifications/cell.json`: nominal illustrative dimensions (some presentation geometry authored in the scene code; not a fully schema-driven generator).
- `python/compile_assets.py`: connected perforated panel with bevel and taper, topology checks, surface normals and planar UVs; produces `src/panel-data.js`.
- `src/simulation.ts`: strict TypeScript, clock, lifecycle, stage and product ownership, analytic planar reach solution and trajectory evaluation.
- `src/geometry.js`: reusable bevel/lathe/casting primitives, material and geometry registries, instanced detail.
- `src/factory.js`: environment, molding press, robot, cable buffer, conveyor, panel.
- `src/runtime.js`: genuine Three.js WebGL renderer, procedural environment illumination, shadows, camera, responsive UI and lifecycle.
- `src/index.template.html`: entrance interface and procedural SVG stroke reveal.
- `python/package_web.py`: single-HTML packaging and optional local vendor copy.
- `tests/`, `python/test_assets.py`: numerical and topology verification.
- `docs/VERIFICATION.md`: honest acceptance status.

### Dependencies / provenance
Three.js 0.180.0 (MIT), TypeScript 5.8.3 (Apache-2.0); browser preview loads only Three.js. Build and tests use Python standard library, except optional Chromium audit uses Playwright. No donor project code or third-party model/textures copied. No Polydeck CAD or actual factory data available. No official Polydeck logo file is embedded; text branding is illustrative.

### GitHub Pages deployment (prepared, not yet deployed)
Create a separate repository named `strata-cinematic-entrance`, initialize `main`, then upload the contents of this package to the repository root (including `.github/workflows/pages.yml`). In Settings → Pages, choose GitHub Actions as the publishing source. Run the workflow from Actions if it did not start automatically. It installs the pinned direct dependencies, compiles and tests the source, requires the local Three.js vendor files, and verifies actual WebGL startup in three viewport sizes before deploying `dist`. The smoke test captures screenshots and results as an Actions artifact. A software WebGL CI test is not proof of mobile hardware performance or photorealism. Workflow execution, npm installation, hosted smoke tests, and final Pages URL have not yet been verified. GitHub Pages from private repositories requires an eligible GitHub plan; do not make a repository public without deciding that source exposure is acceptable. The generated website itself may be public. The main STRATA project remains untouched.
