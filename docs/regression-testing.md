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
