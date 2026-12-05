---
type: Decision
title: "What writes the boundary overrides again after a manifest edit"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The commit hook and bun install"
  - "bun install only"
  - "By hand, when the law refuses"
recommended: "The commit hook and bun install"
answer: "The commit hook and bun install"
decides: goals/architectural-boundaries#4
---

# What writes the boundary overrides again after a manifest edit

## Question

A generated override is correct only for the manifests it was written from. After a rename, a new context or a
changed `beep` block, the editor keeps the old restriction until `bun run beep laws boundaries --write` runs again
([report 03](../research/03-generated-override.md): the language server updated within 175 ms of a written file and
not at all before). The law refuses a stale file, so CI is never wrong; the question is how soon the editor is right
again, and what runs without being asked. It touches the generated files only, never a person's code or data.

## Answer

Benjamin chose "The commit hook and bun install"; the agent recommended the same (dialog, 2026-12-05).
`bun install` ends by running the write mode, and the pre-commit hook runs it when a staged file is a
`package.json` and adds what it wrote to the commit. This is step 4 of the goal.

## Options

- **The commit hook and bun install** (recommended). `bun install`, which a new workspace or a rename needs anyway,
  ends by writing the overrides. The pre-commit hook writes them when a staged file is a `package.json`, and adds
  them to the commit as it adds lint:fix's repairs today. The editor is right after the install or the commit, and a
  pushed branch is never stale.
- **bun install only.** A change to a `beep` block (a context or a layer) needs no install, so the editor and the
  branch stay stale until the law refuses them in `check:changed` or CI.
- **By hand, when the law refuses.** Nothing runs unasked. The author learns from the law's refusal, which names the
  command, a minute into CI at the earliest.

## Rationale

The two hooks cover both ways a manifest changes: an install for a new or renamed workspace, and a commit for an
edited `beep` block. The write takes about half a second plus the CLI's start of about 3 s, and the commit hook
already runs one such repair. The other options are cheaper to build but leave the editor quietly wrong in exactly
the cases report 02 found a handwritten rule wrong.

## How to reverse it

Remove the two calls; the staleness check still refuses a stale file.
