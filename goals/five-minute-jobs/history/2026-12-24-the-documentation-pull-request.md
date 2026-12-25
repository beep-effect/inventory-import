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

## What a full run on this branch showed

Run 51703312784, on 2026-12-25, forced every task on a throwaway branch that held this pull request's work.

- The documentation laws took 205 seconds, down from 393 on the second pull request.
- The site took 282 seconds. Its model was 173 of them: 113 packages in 113 programs, each resolving Effect's types
  again. 104 of the 120 packages have the same compiler options, so those now share programs, and only their published
  modules are read. A test holds the signatures equal to those of a program for each package.
- The CLI's second set of tests took 290 seconds. `DocStale.test.ts` was 140 of its 556 seconds of test time, as it
  started the CLI for each read of the queue. It calls the task in its own process now, and three reviews still go
  through the CLI.

Run 51706599918 read both changes. The site took 198 seconds, its model 111 of them, but with all 104 packages in one
program the runner had 0.5 GiB of memory left, against 2.9 before. A program now holds at most 26 packages and is
released after the last of them. That step is not measured yet.
