---
type: Decision
title: "The hook's steps keep the host's TMPDIR until the short folder lands"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Old TMPDIR now, mend after"
  - "Wait for the full mend"
  - "Merge as it is now"
recommended: "Old TMPDIR now, mend after"
answer: "Old TMPDIR now, mend after"
decides: goals/check-footprint#2
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-hook-clean-up-merges-before-its-host-checks#what the host checks show is fixed in a pull request of its own, for the break found before the merge"
---

I chose that the pull request moving the pre-push hook's clones to a lease folder is changed before it merges, so
that the hook's install and steps keep the temporary folder they had before it, the host's own, and that the short
folder of the hook's own comes after it as its own reviewed pull request. The agent recommended the same.

The first full preflight on the workstation failed under the new hook code before the pull request had merged. The
steps' `TMPDIR` was the lease's `tmp`, 102 characters here; a slow test starts a PostgreSQL on a socket in a folder
under `TMPDIR`, that socket's path came to about 138 bytes, and a Unix socket's path may have 107. So the pull
request as it stood would have failed every push through the hook that selects that step. I had chosen that it merge
on CI with its host checks after, their fixes in a pull request of their own; for this one break, known before the
merge, the fix rides on the pull request itself. The rest of that decision stands.

What this costs: the steps' temporary files stay where they are today, in the host's `TMPDIR`, outside the lease's
clean-up, until the short folder lands. The clones, the draft's baseline and the base ref still move to disk under the
lease, and the sweep, `ci leftovers` and the signals are unchanged. No data of the app is touched.

Turned down: waiting for the short folder to be built and reviewed on this same pull request, which held the step
that changes the caches for hours more; and merging the pull request as it was, a known break on `main`.
