---
type: History
title: "Step 9: pr open refuses a branch that puts a file back"
description: The revert guard of beep pr open, the case it was built from (pull request 263), and what it was checked on.
from: goals/merge-conflicts
---

# Step 9, 2026-11-29

A follow-up Benjamin approved, built on the branch `merge-conflicts/pr-open-revert-guard`.

**The case.** Promise-ledger step 2 (pull request 263, commit 09f82339) was parented on 4f0fa4f2 but held the
older copies of files that #255 and #256 had changed, the signature of a `git reset --soft` onto a newer main
followed by `git add -A`. Its merge put the goals infra, ci-speed and import-organization, and a few tooling files,
back to their old content. No conflict said so: git saw a branch that changed those files.

**The guard** (`packages/tooling/tool/cli/src/commands/Pr/Reverts.*.ts`), run by `bun run beep pr open` after it
checks the push, and again on every run for a branch that has a pull request:

- For each file the branch modifies since its merge base with `origin/<base>`, it reads the file's blob at the head
  and at the merge base, and the blob before each of the base's last 20 first-parent changes to it: one `git log`
  and one `git cat-file --batch-check` a file.
- A file whose head blob is one of those earlier copies, and not the merge base's, is put back. `pr open` refuses,
  naming each file and the newest change it undoes, and says what to do.
- `--revert` skips it, for a pull request that undoes a change on purpose.

## Checked

- Two tests in `test/Pr.test.ts`, on a real git history: a branch that takes main's change in and then writes the
  file's old copy is refused with the file and the commit, and opens with `--revert`. A branch that changes the same
  file to a copy of its own opens.
- On 09f82339 against 4f0fa4f2 it names 10 files, each with the merge (#255 or #256) it undoes, in 258 ms. The other
  three of the 13 were not modified-in-place copies of an earlier blob, so the guard does not see them.
- On the four open merge-conflicts branches (steps 4, 5, 7 and the conflict-marker law) against `origin/main`, it
  finds nothing.
