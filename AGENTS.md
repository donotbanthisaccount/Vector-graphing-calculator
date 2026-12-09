# Repository instructions

Check for regressions in calculation correctness, expression editing, graph rendering, and performance. Before handing off a code change, run the checks that cover the changed behavior and affected callers. Run the full suite when a change spans multiple areas or its impact is uncertain. For performance-sensitive changes, benchmark the affected workflow against the previous revision under the same conditions and report the results. For bug fixes, reproduce the reported behavior and add or update a regression check when the existing suite would miss it. Use a focused browser check for behavior that depends on browser interaction or rendering.

Follow [the regression testing guide](docs/regression-testing.md) for the commands. Report what passed and identify any checks you could not run.
