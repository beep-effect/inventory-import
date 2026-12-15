---
type: Decision
title: "the loop is a model-free stale queue and a command run per package on the workstation"
date: 2026-12-03
state: answered
superseded_by:
  - "explorations/account-pool/decisions/2026-12-14-route-automation#verifier and fixer model choices"
---

Raised by research [07](../research/07-the-loop-and-the-laws.md): the package quality loop ran on the workstation
with lenses, a verifier and a fixer, one pull request per package; CI calls no model and holds no model key. He was
asked by dialog, with the recommended option first, and chose it.

- Question: what shape is the documentation loop?
- Answer: "Stale queue + per-package loop command (Recommended)". `bun run beep docs stale` keeps a code hash for
  each export, with no model, and lists the blocks whose code changed since the block did. `bun run beep docs loop
  <package>` runs one documentation lens over that queue, verified on Opus and fixed on Codex or Junie, one pull
  request per package through the merge gate. It runs on the workstation on a schedule; the laws stay the only
  blocking check.
- Rationale: it spends the volume pools, keeps a model out of CI, and one pull request per package costs one CI run.
  Rejected: "A scheduled cloud agent" (a model key in CI or a cloud routine, and the Claude pool); "A reviewer on
  every pull request" (never visits untouched code, and a model call on every pull request).
- Reverse: point a scheduled workflow at the same two commands.
