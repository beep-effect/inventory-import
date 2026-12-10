---
type: Decision
title: "A synced local folder is allowed as a guarded read cache"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow a guarded cache"
  - "Keep D20 strict"
  - "Best-effort cache"
recommended: "Allow a guarded cache"
answer: "Allow a guarded cache"
supersedes:
  - "explorations/federated-knowledge/decisions/2026-12-09-the-pilot-has-no-offline-queue#that the pilot keeps no local copy to read"
---

# A synced local folder is allowed as a guarded read cache

I chose; the agent recommended the same.

## Question

I want a local folder that agents read with ordinary tools, kept synced close to real time
([capture](../capture/2026-12-09-files-as-the-editing-surface.md)). That folder is a cached read. Under
[D20](2026-12-09-the-pilot-has-no-offline-queue.md) the pilot has no offline queue and no offline reads, and the
architecture relies on nothing being cached so that a withdrawn claim cannot outlive its withdrawal. What happens
to D20?

## Answer

The folder is allowed, under three guards:

- **Withdrawal.** When a withdrawal arrives, the sync service removes the claim from the file and leaves a line
  saying it was withdrawn.
- **Disconnection.** When the machine is disconnected, the folder says it is stale.
- **Writes.** A write made while disconnected fails at once and says so. D20's rule of no offline queue stays.

## Rationale

Reading files with `grep` and `cat` is the cheap half of the idea and needs a local copy. The guards bound the
one harm D20 was protecting against.

## What is still open

How fresh the folder must be (research 21 suggests most updates within 5 seconds), and what happens to a draft
whose claim was withdrawn while it was being written.

## Rejected options

- **Keep D20 strict**: no local folder; agents read only through the CLI.
- **Best-effort cache**: no stale marker, so an agent working disconnected can act on a withdrawn claim.

## How to reverse

A new decision that removes the folder, if a withdrawn claim is shown to have been acted on from a stale copy.
