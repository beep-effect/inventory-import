---
type: Decision
title: "The hook's clean-up merges after its checks on the workstation, not on CI alone"
date: 2026-12-04
state: superseded
chose: benjamin
asked: dialog
options:
  - "Host checks first"
  - "Merge on CI alone"
  - "Merge on CI, other session tests"
recommended: "Host checks first"
answer: "Host checks first"
decides: goals/check-footprint#2
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-hook-clean-up-merges-before-its-host-checks"
---

I chose that the pull request moving the pre-push hook's clones to a lease folder on disk merges only after its
checks on the workstation have run. The agent recommended the same.

CI passed on it, and CI never runs the hook: the lease folder, the sweep at the hook's start, the kill signals and
`bun run beep ci leftovers` had run nowhere but in tests over a fixture. Local checks were off for the session that
built it, so nothing of it had run on the workstation either.

What runs, one at a time, once the baseline is recorded and the session measuring gives the slot: the listing of
`ci leftovers`, which removes nothing; one `ci preflight HEAD` to its PASS line with a browser journey, since the
lease's temporary folder path is about 104 characters and a Unix socket's is at most 108; and the kill tests
(SIGKILL, a closed terminal, Ctrl-C), which stop early. What they show is fixed before the merge. This lifts "no
local checks" for these runs only. `ci leftovers --remove` on the old clones of dead hooks is a separate ask.

Turned down: merging on CI alone, where the first hooked push of any session would find a defect once the hook is
turned back on; and merging on CI with the measuring session running the kill test in its last step, where a defect
would come back as a second pull request.
