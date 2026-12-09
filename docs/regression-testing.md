# Regression testing

Run relevant checks from the repository root with Node.js installed. The tests require no package installation. For a graphing fix, start with the affected graphing or surface-rendering script. Include editor interaction tests if the change also affects input or controls.

Use the full suite for changes that span multiple areas or have uncertain impact.

```sh
for test in tests/*.cjs; do
  node "$test" || exit 1
done
```

For a focused check, run a script directly, such as `node tests/adaptive-graphing.cjs`.

When the bug depends on browser interaction or visual rendering, reproduce the affected behavior in the app. Use the reported browser when available and match relevant settings such as graph mode, zoom, and renderer. Record which browsers and settings you verified.

For calculation fixes, check known answers and relevant edge cases. For performance-sensitive changes, compare the same expression, viewport, browser, and renderer before and after the change. Measure the affected operation, such as sampling time or frame time, and report the workload and results.
