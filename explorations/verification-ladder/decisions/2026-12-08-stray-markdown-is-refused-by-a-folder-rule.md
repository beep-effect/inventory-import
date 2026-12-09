---
type: Decision
title: "Stray Markdown is refused by a folder rule"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Folder rule in the check"
  - "Hook on agent writes only"
  - "Ablation first, rule later"
recommended: "Folder rule in the check"
answer: "Folder rule in the check"
---

# Stray Markdown is refused by a folder rule

I chose; the agent recommended the same.

## Question

Agents write Markdown nobody asked for: a summary, notes, a plan beside the code. `bun run check` holds Markdown
only under `docs/`, `goals/`, `explorations/` and `decisions/`, so a file anywhere else is committed without a
word. What refuses it?

## Answer

A law refuses any committed Markdown file outside the typed document folders, the agent kit and a package's README.
The edit hook refuses the write when it happens. An exception is mine to give.

## Rationale

The rule is decided by where a file is, so a check can decide it and no judgment is spent. A hook alone covers one
harness and no commit. Waiting for an eval of the agents' instructions leaves the files arriving meanwhile, and the
eval would not answer where a file may be.

The law is code, so it is a goal and enters under
[one in, one out](../../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md).
The packet's census first lists every Markdown file the rule would refuse today, so the folders named in the law
are the ones in use.

## How to reverse

Remove the law and the hook's refusal. The files it kept out are not affected.
