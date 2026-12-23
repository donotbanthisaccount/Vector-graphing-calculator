# Regression testing

Run the following from the repository root with Node.js installed. The suite requires no package installation.

```sh
for test in tests/*.cjs; do
  node "$test" || exit 1
done
```

For a focused check during development, run a script directly, such as `node tests/adaptive-graphing.cjs`. Use the full suite before handing off a code change so related math, editor, and rendering behavior gets checked together.

For editor and rendering fixes, reproduce the original steps in the app. Use the reported browser when available and match relevant settings such as graph mode, zoom, and renderer. Record which browsers and settings you verified.

For calculation fixes, check known answers and relevant edge cases. For performance-sensitive changes, compare the same expression, viewport, browser, and renderer before and after the change. Measure the affected operation, such as sampling time or frame time, and report the workload and results.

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

Run `node tests/browser/component-surface.cjs path/to/previous.html` to time a two-variable scalar component with one integral depending on x and a second vector depending on xy. The script measures the first returned pan frame, time until all markers settle after release and zoom, and the longest foreground draw. It also checks that the finished 3D surface and 2D heatmap match synchronous rendering, including marker coordinates and hit testing. Omit the previous HTML to run just the regression checks. The surface tests in `tests/surface-rendering.cjs` check retention of the selected grid, shared edges and interpolation error.

Run `node tests/browser/mixed-volume.cjs path/to/previous.html` to benchmark the component surface and a 3D scalar volume separately and together. It measures the depth mask at 11 orbit angles and five complete warm frames per scene. With a previous build it compares the raw depth and image hashes, including the worker and settled views. It also checks zero-volume and shader failure paths. Run it without other benchmarks competing for the GPU.

For a mixed surface and cloud, run `node tests/browser/mixed-navigation.cjs path/to/previous.html`. This drives an X-constrained pointer drag, release, wheel zoom-out and zoom-in on the two-variable component surface. It times the first **displayed camera change**, completion of the held pan, and the final frame with markers. It compares the default final pixels to the previous build. It also checks that selecting WebGL 2 depth bypasses the CPU mask during motion and on release. Run timing tests one at a time on an otherwise idle device.

Under Graph → Advanced, **3D clouds** controls cloud integration. **3D cloud depth** controls how the WebGL integrator obtains surface and stroke depths. CPU depth remains the default. WebGL 2 depth reuses the visible geometry buffers and preserves the two depth layers for antialiased strokes. The GPU and CPU can disagree on coverage at pixel boundaries. The CPU depth path also handles mixed Canvas geometry, different cloud and geometry framebuffer sizes, or unavailable GPU targets. The arrow halo suite tests both depth modes, CPU cloud integration and Canvas geometry, for 36 comparisons.
