---
type: Decision
title: "The merge group writes the shared cache too; pull requests still only read"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The merge group writes too"
  - "Main's push stays the only writer, unforced"
recommended: "The merge group writes too"
answer: "The merge group writes too"
---

# The merge group writes the shared cache

## Question

For the push to `main` to [replay the merge group's results](2026-12-05-the-merge-group-proves-and-main-replays.md),
who writes the shared turbo cache from CI? Today only `main`'s push writes it and pull requests read.

## Answer

Benjamin chose "The merge group writes too"; the agent recommended the same (dialog, 2026-12-05).

A merge group writes its tasks' results to the shared cache. The push to `main` replays them and writes what is
left. Pull requests still never write.

This changes one line of the frozen log `explorations/ideal-architecture/DECISIONS.md`, entry "CI speed: who writes
to the cache, where its settings live, main's runs and the largest save" (2026-11-26): "pull requests read, only
main writes" becomes "pull requests read; main and the merge group write". The log is frozen and stays as written;
this file is the record of the change.

## Options

- **The merge group writes too.** A group builds the exact tree that lands. The cache is keyed by a task's inputs,
  so a group that is later dropped leaves only results that are true for those inputs.
- **Main's push stays the only writer, unforced.** No new writer; the push still runs every task the merge changed,
  so the saving is the unchanged tasks only.

Recommended: the first.

## What a goal must settle before it builds this

That a merge group's job holds the cache's write token only on the `merge_group` event, never on a pull request's.

## Reversing it

A new answered decision that supersedes this one takes the write token from the group; the push to `main` then runs
what the cache lacks.
