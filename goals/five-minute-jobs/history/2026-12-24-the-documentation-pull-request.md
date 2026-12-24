---
type: History
title: "The documentation pull request: what it built"
description: "The seven documentation laws in one process, every package's generated tests in one task, a site model of public modules only, and what its review found."
---

# The documentation pull request

- **The laws.** The seven documentation laws read every package's model in one process, after the one TypeScript pass, in
  place of a task for each package.
- **The generated tests** of every package are written by one task, `@inventory/patches#generated:write`, whose hash names
  no package's sources.
- **The site's model** reads the 2,533 files that packages export, of 4,245.
- **The CLI's first set of tests** holds the examples of its own doc blocks and did not wait for the task that writes them,
  so a run could collect none of them. It waits now. An example that fails there was not run before.
- **The weights are derived,** 160 for the documentation laws and 155 for the site, from the parts timed in step 1. The
  next forced run answers for them, and for the memory of the site's model. No partition was added, so a forced merge
  group stays at 40 jobs.

Three readers reviewed it and three others tried to refute what they found. Two defects held and are fixed: a test of the
plan kept a ceiling the new weights no longer fit under, and `docs/map.md` had no row for the new law. The claim that a
package's own `docs:model` script reads an old model was refuted: outside turbo the command reads the sources again.
