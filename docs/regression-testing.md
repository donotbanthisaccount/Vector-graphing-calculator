# Regression testing

Run the following from the repository root with Node.js installed. The suite requires no package installation.

```sh
for test in tests/*.cjs; do
  node "$test" || exit 1
done
```

For a focused check during development, run a script directly, such as `node tests/adaptive-graphing.cjs`. Use the full suite before handing off a code change so related math, editor, and rendering behavior gets checked together.

For editor and rendering fixes, reproduce the original steps in the app. Use the reported browser when available and match relevant settings such as graph mode, zoom, and renderer. Record which browsers and settings you verified.

For calculation fixes, check known answers and relevant edge cases. For performance-sensitive changes, compare the same expression, viewport, browser, and renderer before and after the change. Measure the affected operation, such as sampling time or frame time, and report the workload and results. Repeat noisy measurements. Resolve any reproducible performance regression before merging.

Include a downloadable copy of the tested `index.html` in the response. Verify that it runs directly from disk with the network disabled.

## Vector labels and tails

Run `node tests/browser/vector-labels.cjs` in Playwright Chromium. The test opens the HTML offline and checks picking on the shaft, head and tail, notation changes, editable tail positions, automatic Frenet anchors, moving a named point, rotating the view, and restoring a saved workspace. It covers both Canvas and WebGL vectors. The numerical cases in `tests/vector-geometry.cjs` check the displacement and tail independently.

Pass a previous HTML file as the first argument to compare full-detail Canvas draws on an idle machine. The test alternates the two builds at 1200 × 740 and reports median milliseconds per draw over 11 batches of 12 camera positions. One scene pairs a vector with a binormal on a hidden helix. The other shows a three-dimensional vector field.

## Parametric surface grids

Run `node tests/browser/parametric-grid.cjs` in Playwright Chromium. Set `CHROMIUM_PATH` for a system binary. The test checks that the wavy button appears above the upright Cartesian grid to the right of the formula. Both buttons must match the height of Exact, Factor and Decimal on narrow and wide screens. It verifies that surfaces with no saved choice start with the wavy parameter grid and that an explicit Cartesian choice survives edits and reloads. It also checks WebGL and Canvas output, Canvas label visibility and reuse of surface samples and GPU buffers.

Run `node tests/browser/navigation-worker.cjs` to check both grids during rotation. The geometry checks in `tests/surface-rendering.cjs` cover constant-coordinate curves on a clipped vertical surface and adaptive sampling on a helicoid.

For a timing comparison, run `node tests/browser/parametric-grid.cjs path/to/previous.html` on an idle machine. It benchmarks the same two-parameter basis expression at Balanced quality in a 1030 × 550 viewport. It reports median full-frame times including pixel readback over 11 orbits and pans per mode. Use `TRIALS` to increase the count. Compare both renderers with sampling detail, antialiasing and transparency unchanged.

## Typing while rendering

Run `node tests/browser/typing-render.cjs path/to/previous.html` with Playwright Chromium or set `FIREFOX=1` to run Playwright Firefox on a display. Set `CHROMIUM_PATH` for a system Chromium binary. The previous build is optional. With it, the check compares every settled pixel of a 2D integral and a 3D surface. It reports elapsed milliseconds from each simulated keydown to the next animation callback, plus the counts of foreground draws and worker images. Run timing comparisons on an otherwise idle machine.

The edit handler saves the input immediately and submits the latest edit for full-detail rendering after the configured delay (20 ms by default, 0–500 ms). At zero, edits coalesce only until the next animation frame. The test holds an obsolete render, replaces the expression, checks manual input, invalid syntax and a constant dependency, then disables workers to exercise the foreground fallback.

## First camera frame

Run `node tests/browser/orbit-start.cjs path/to/previous.html` in Playwright Chromium. Set `FIREFOX=1` to use Firefox on a display or `CHROMIUM_PATH` for a system Chromium. The earlier HTML is optional. Run timing comparisons on an idle machine.

The test times the first pointer movement through the canvas update on two separate drags of a folded parametric sheet, a helix and an integral-based component surface. It exercises WebGL and Canvas and compares the initial, moving and released RGBA pixels and extrema with the previous build. Timings include worker startup and frame delivery. They exclude the monitor's scanout time.

The checks count worker starts, transfers, geometry uploads and extrema searches. A sheet-only scene can finish a matching release with the full-resolution frame already in flight. Curves still need their adaptive pass at the final angle. The test holds a sheet frame until after pointerup and compares it with a fresh draw.

## Rotation of vector-derived surfaces

Run `node tests/browser/basis-rotation.cjs path/to/previous.html` in Playwright Chromium, or set `FIREFOX=1` for Firefox on a display. Set `CHROMIUM_PATH` to select another Chromium-based browser. The prior HTML is optional. Run one browser at a time.

The test plots `f(x,y)=comp(r(x),r(y))` with a helix written in both basis and angle-bracket notation. It performs two separate orbits, each covering 45 animation callbacks, and records the time until the first camera frame reaches the canvas and the frames presented during each drag. It checks the pixels and marker coordinates before, during and after rotation, including a repeated basis direction entered through the editor. Once a view has settled, neither orbit should resample the curve, surface or extrema. The prior build can take significantly longer because it repeats that work.

## Vector arrows and volume compositing

For every renderer edit run the following in an environment with Playwright and Chromium. Set `CHROMIUM_PATH` if using a system installation of Chromium.

```sh
node tests/browser/arrow-halos.cjs
```

The browser test compares the same camera with and without a blue vector field over a green sine curtain, saddle and sphere in a red scalar volume. It checks that arrows overlap each surface and that adding them does not brighten the green channel by more than ten levels on green-dominant pixels. It covers a held pan and a settled view with WebGL, CPU volume compositing and Canvas geometry. Record whether WebGL ran on hardware or a software implementation. Inspect the reported scene as well when a change could affect arrow shape, colour or occlusion.

Run `node tests/browser/drag-reuse.cjs` with the same browser setup to hold worker replies across two pans. It checks that the old geometry stays visible, newly exposed space remains empty until the worker responds, and full resolution is retained. It also compares box-aligned arrows after a pan with a fresh evaluation and checks reuse during orbit.

Run `node tests/browser/navigation-worker.cjs` with Playwright and Chromium to compare navigation frames against the full-detail renderer. It checks that the first orbit reuses curve segments, surface grids and vector arrows. It also checks repeat views, rapid camera changes and delayed results after release. The arrow halo test includes the background renderer, the foreground drag path and the settled view.

For zoom performance, run `node tests/browser/zoom-cost.cjs` with the browser setup above. It reports median geometry preparation time over 11 warm trials at three zoom factors. The face counts show why the reused mesh can look coarser until the final full-detail draw. The benchmark excludes worker messaging and rasterization.

Run `node tests/browser/settled-quality.cjs` to check final image quality. Supply an earlier standalone HTML file as the first argument to compare against that build. The test hashes every RGBA byte after navigating to the target camera and compares the result with a direct full-detail render at the same camera.

Run `node tests/browser/progressive-navigation.cjs` to exercise the scheduled renderer with X-constrained mouse drags and wheel zooms. The test holds sampling replies in the view worker and checks for a frame with cached geometry while new cells are pending, followed by a complete frame. It includes the same integral in 2D and 3D, a height surface containing an integral, ordinary graphs, a scalar surface, an implicit surface and a 2D contour. A blank strip is only expected when there is uncached work. Fast results and views already covered by cached tiles may appear complete immediately.

The progressive navigation and settled quality checks also cover a scalar component of two spatial curves, including a numerical integral, a variable-base logarithm and a square root. They exercise both a graph in the z=0 plane and a 3D extrusion. Run `node tests/browser/component-cost.cjs path/to/previous.html` to compare the median time to the first X-drag frame and a completed wheel zoom over three runs per build. The benchmark uses the same 1270×640 viewport, camera and graph settings for each build.

Run `node tests/browser/cloud-edit.cjs path/to/previous.html` to remove the extra z after dt in a cloud containing a numerical integral. The test times Backspace through the second animation frame, checks that the editor does no foreground drawing and compares the finished pixels with the previous build. It uses a small canvas to bound CPU integration time. It also checks orbit, pan, release, zoom, replacement of pending work, an invalid neighboring row, a 2D zero slice and a heatmap. It hides a busy cloud with both visibility controls and verifies that the next orbit displays without another edit, with and without a remaining surface. It then interrupts a visible cloud with an orbit, checks for a new camera frame, verifies the ray counter hides after release, and compares the result with an uninterrupted full render. Omit the previous file to run the worker checks alone.

Run `node tests/browser/component-surface.cjs path/to/previous.html` to time a two-variable scalar component with one integral depending on x and a second vector depending on xy. The script measures the first returned pan frame, time until all markers settle after release and zoom, and the longest foreground draw. It also checks that the finished 3D surface and 2D heatmap match synchronous rendering, including marker coordinates and hit testing. Omit the previous HTML to run just the regression checks. The surface tests in `tests/surface-rendering.cjs` check retention of the selected grid, shared edges and interpolation error.

Run `TRIALS=3 node tests/browser/vector-heatmap.cjs path/to/previous.html` to compare a 2D component heatmap with a hidden helix definition at 10% zoom. Use an otherwise idle Chromium instance. With a previous build, the test compares the settled pixels, extrema, camera and legend after loading, dragging on X and wheel zooming. Times in milliseconds cover the first presented frame and the last presented frame of each gesture. Omit the previous file for a smoke test. The tests in `tests/surface-rendering.cjs` compare heatmap samples with direct evaluation and count vector calls for independent and mixed inputs.

Run `WEBGL=1 TRIALS=2 node tests/browser/firefox-navigation.cjs path/to/previous.html` with Playwright Firefox on a display. This exercises the default 3D scene, the empty box and `x` at 1280 × 720. It sends pointer and wheel events for 45 refreshes per gesture. FPS counts refreshes with a fresh drawing or a new worker bitmap, and gap is the longest time in milliseconds without an update. Trial order alternates. The test compares raw canvas pixels after release and also during held drags on the empty graph and `x`. It checks direct drawing in Firefox for ordinary 3D rotation, panning, constrained drags and zooming, plus worker rendering for a sampled surface. Omit `WEBGL` for the default headless Firefox renderer. WebGL can use a software driver, so report the actual device when comparing results.

To reproduce the worker transition, use `git show 5be7be4:index.html > /tmp/before-worker.html` and `git show 0f1f215:index.html > /tmp/with-worker.html`. Both previous files can be supplied to the same command before the current build runs.

Run `TRIALS=3 node tests/browser/integral-navigation.cjs path/to/previous.html` on an idle browser. The test uses a 1078 × 970 graph with a visible integral curve and a two-variable component heatmap. It sends pointer and wheel events over 90 display refreshes each. FPS counts refreshes where a new camera actually reached the graph canvas. The longest gap includes the beginning and end of each gesture. Time to settle is reported separately. Supplying the previous HTML also compares raw settled pixels, camera, markers and legend, including the switch to a 3D surface. The test holds one additional result to check the progress label even on a fast GPU. Omit the previous HTML for a single-build regression check.

An integral or vector component in a 2D field can require the CPU heatmap worker. The worker shows overlap after a small first batch and checks for superseded views between subsequent batches. Prepared arithmetic and reusable quadrature nodes keep the original integration tolerance and sample order. Free variables are bound for each invocation.

The 3D worker reports geometry passes, surface rows for long samplers, outstanding tile or sampling jobs, and checks during lengthy extrema searches. Each count refers to the current stage. Volumes keep their own ray or grid counts. The label appears after a short delay to avoid flashing and hides when the view completes. These are pushed updates, with no progress polling.

Run `node tests/browser/heatmap-reuse.cjs` to check the CPU heatmap fallback in the navigation worker. The test holds a pan after one row, inspects the preview's overlapping area and empty strip, and interrupts it with another pan. It counts field and operand evaluations during panning, zooming, returning to previous views, editing a definition and evicting old views.

CPU heatmaps retain up to six completed field rasters under a shared 32 MiB estimate, plus in-flight work. A change of scene clears that history. Identical sample coordinates can reuse exact field values. Matching rows or columns can also reuse the corresponding vector even if the other axis changes. A new zoom or a fractional pan may require a full set of field samples. The temporary preview reprojects the last completed image while the worker calculates missing values. The final image always uses the current camera's original sample positions and recomputes the color scale for that box. Shader-compatible heatmaps continue using WebGL directly.

Run `node tests/browser/mixed-volume.cjs path/to/previous.html` to benchmark the component surface and a 3D scalar volume separately and together. It measures the depth mask at 11 orbit angles and five complete warm frames per scene. With a previous build it compares the raw depth and image hashes, including the worker and settled views. It also checks zero-volume and shader failure paths. Run it without other benchmarks competing for the GPU.

For a mixed surface and cloud, run `node tests/browser/mixed-navigation.cjs path/to/previous.html`. This drives an X-constrained pointer drag, release, wheel zoom-out and zoom-in on the two-variable component surface. It times the first **displayed camera change**, completion of the held pan, and the final frame with markers. It compares the default final pixels to the previous build. It also checks that selecting WebGL 2 depth bypasses the CPU mask during motion and on release. Run timing tests one at a time on an otherwise idle device.

Under Graph → Advanced, **3D clouds** controls cloud integration. **3D cloud depth** controls how the WebGL integrator obtains surface and stroke depths. CPU depth remains the default. WebGL 2 depth reuses the visible geometry buffers and preserves the two depth layers for antialiased strokes. The GPU and CPU can disagree on coverage at pixel boundaries. The CPU depth path also handles mixed Canvas geometry, different cloud and geometry framebuffer sizes, or unavailable GPU targets. The arrow halo suite tests both depth modes, CPU cloud integration and Canvas geometry, for 36 comparisons.

Run `node tests/browser/cloud-cache.cjs path/to/previous.html` to compare the integral cloud and curve on first draw, rotation, pan, zoom in and out, and a repeated zoom. Set `SIZE=720` for the full CPU ray budget. The previous file is optional. The test also clicks while a mixed scene is rendering and after it finishes, releases a camera partway through quadrature, and checks invalidation on field, time and visibility edits. The separate `tests/cloud-cache.cjs` checks numerical accuracy, fallback, cache limits and invalidation for surface and stroke depth changes.

Run `node tests/browser/view-memory.cjs` to pan and zoom through 24 views of a curve, surface, vector field and cloud. It counts distinct geometry and cached frames in both threads, then clears all expressions and checks that the renderer releases the worker and the caches. The renderer retains one completed camera image and at most one Direct ray buffer. This test visits 24 views. It does not imply a cache capacity of 24.

## 3D cloud quality

Graph → Cloud quality controls how the WebGL volume renderer samples the field. Auto uses a 128³ grid for scalar clouds containing a numerical integral and Direct for the rest. Direct keeps the existing shader or CPU evaluation. A forced grid stores 32-bit samples and uses trilinear filtering. The CPU setting under Advanced overrides the grid selection. The existing ray count, density and threshold controls apply independently.

The worker samples a world-aligned lattice. Panning only changes which cells cover the visible box. When zoom changes the spacing, the worker reuses values where all three coordinates match exactly. An integral with fewer spatial dependencies also reuses its own matching coordinates independently. For example, a Z pan of `z ∫ₓʸ exp(t²) dt` needs new field values but no new XY integrals on the grid. The GPU still traces rays for each camera and the color scale follows the displayed box.

The grid size sets a minimum sampling density. The worker rounds density up by at most 1/32 and includes the neighboring samples needed to interpolate the edges. If the padded axis would exceed the WebGL texture limit, that axis uses the original evenly spaced samples across the box. The sampling pattern can differ from the old camera-relative grid after panning or zooming. Compare a reused view against a cold calculation at the same camera and quality.

Each visible grid holds its last complete CPU values and one GPU texture, each about 8–9 MiB at 128³ or 64–72 MiB at 256³. A pending replacement also needs working memory and a validity mask. The renderer shares space for up to five older completed CPU grids across fields, capped at 80 MiB of typed arrays including integral tables and coordinates. It drops the oldest first and releases a field's history when that grid is invalidated or removed. Direct rendering uses no such history.

Run `node tests/cloud-grid-reuse.cjs` to verify exact values, interrupted work, arbitrary pans, zoom, axis-dependent integrals, eviction and sample spacing. Run `node tests/browser/cloud-quality.cjs` to count actual evaluations and texture uploads for Auto, Direct and both grid sizes. The browser test compares a cold zoom with the image obtained by navigation. It also checks time and expression edits, cancellation, multiple clouds and unavailable float filtering.

Run `node tests/browser/cloud-grid-cost.cjs path/to/previous-grid-build.html` with an earlier grid-enabled build. It alternates the two builds and reports median milliseconds to the first camera response and the completed worker frame, plus field evaluations, integral evaluations and retained history bytes. The scene uses the same integral and vector curve on a 380 × 350 canvas with 36 GPU samples per ray. Omit the path to run the current version alone. Set `SIZE=256` to test the higher quality, `TRIALS=1` for a single run, or `SNAPSHOTS` to an existing directory to save the first run's images.

Run `VG_CLOUD_GRID=128 node tests/browser/arrow-halos.cjs` or substitute `256` to force a grid for the shader-ready field in the WebGL depth tests. With no override the standard command runs all 36 comparisons. The cloud edit and cloud cache tests explicitly use Direct to retain coverage of the interruptible CPU ray pass.
