---
status: open
started: 2026-11-29
template: probe
libraries: 
---

# pattern-keys

Does each tool of the repository resolve an export key written as a pattern, one for each kind of file
(`"./*.event": "./src/*.event.ts"`), where the catalog's model and contract write one key for each file today?

Asked by decision 25b of [explorations/module-taxonomy](../../../explorations/module-taxonomy/DECISIONS.md); it is
step 17 of [module-kinds-everywhere](../../../goals/module-kinds-everywhere/PLAN.md). What it found is
[research 03](../../../explorations/module-taxonomy/research/03-a-pattern-export-key-in-six-tools.md).

## What is here

- `PatternKeys.ts`: the plan as data. Each hand-written key read for its file's kind (as `kind-registry` reads an
  import through `exports`), one pattern key for each kind a file outside the package's `src` reads, each import's
  new name, and the files a pattern opens or closes that the hand-written keys did not.
- `read.ts`: reads a checkout for the plan. `show.ts` prints it for this checkout and writes nothing.
- `apply.ts`: writes the plan onto a copy of the repository, and refuses the checkout it is in.
- `PatternKeys.test.ts`: the plan on a small manifest, and on the two packages as they are: every import resolves,
  renamed, through a pattern key to the file its hand-written key named.

## How the trial was run

An experiment may hold no `package.json`, and every tool finds a package through the root's install, so the copy
the tools read was a second worktree of the whole repository with the plan applied to it:

```sh
git worktree add --detach ../pattern-keys-trial HEAD
(cd ../pattern-keys-trial && bun install --frozen-lockfile)
bun scratchpad/experiments/pattern-keys/apply.ts ../pattern-keys-trial
```

The commands run there, and what each printed, are in the report. The worktree was removed afterwards.
