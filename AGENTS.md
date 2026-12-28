# Repository instructions

For bug fixes and new features, identify the underlying cause or shared behavior. Check representative related inputs and code paths. Prefer a shared solution when they follow the same rule, and keep the change within scope. Verify the original case and relevant variants. Explain any limits to where the solution applies.

Check for regressions in calculation correctness, expression editing, graph rendering, and performance. Run the full automated regression suite before handing off any code change. For performance-sensitive changes, benchmark the affected workflow against the previous revision under the same conditions and report the results. For bug fixes, reproduce the reported behavior and add or update a regression check when the existing suite would miss it. For editor or rendering fixes, verify the relevant behavior in a browser as well.

Follow [the regression testing guide](docs/regression-testing.md) for the commands. Report what passed and identify any checks you could not run.

After every renderer change, run the browser arrow regression described in docs/regression-testing.md. Check vector shafts and arrowheads over several geometries with a scalar volume present, during navigation and at rest. Verify that arrows remain visible and do not expose halos or cut holes in the fog. Report the renderer paths checked and any unavailable paths.

Preserve rendering quality during interaction and in the final image. Get the user's explicit consent before reducing resolution, sampling detail, numerical accuracy, antialiasing, transparency layers or other visual quality for performance.
