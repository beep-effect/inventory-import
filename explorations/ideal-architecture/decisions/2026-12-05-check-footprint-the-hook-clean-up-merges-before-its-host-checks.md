---
type: Decision
title: "The hook's clean-up merges on CI, and its checks on the workstation follow at once"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Merge now, check after"
  - "Keep host checks first"
  - "Host checks now, then merge"
recommended: "Merge now, check after"
answer: "Merge now, check after"
decides: goals/check-footprint#2
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-hook-clean-up-merges-after-its-host-checks"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-hooks-steps-keep-the-hosts-tmpdir-until-the-short-folder#what the host checks show is fixed in a pull request of its own, for the break found before the merge"
---

I chose that the pull request moving the pre-push hook's clones to a lease folder on disk merges now, on CI, and
that its checks on the workstation run as soon as the baseline's runs end. The agent recommended the same.

I had chosen the other order hours earlier. Since then the held pull requests of the goal were all waiting, and the
step that changes turbo's and bun's caches cannot start before this one is in `main`: holding it for its host checks
cost that step two to three hours. Sessions push with `--no-verify` meanwhile, and I chose the same night that a
draft green on CI is made ready without the local preflight, so few runs of the new hook code, if any, come before
those checks.

What still runs on the workstation, one at a time, and what it shows is fixed in a pull request of its own: the
listing of `bun run beep ci leftovers`, which removes nothing; one real preflight to its PASS line with the browser
journeys, since the lease's temporary folder path is about 104 characters and a Unix socket's is at most 108; and
the kill tests (SIGKILL, a closed terminal, Ctrl-C, a cache on a tmpfs, `nohup`). The step stays at `doing` until
they pass. `ci leftovers --remove` on the old clones of dead hooks is still a separate ask.

Turned down: keeping the host checks first, and running them while the baseline's push cases were still measuring,
which would have put a preflight's load into those numbers.
