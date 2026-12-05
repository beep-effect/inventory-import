---
type: Decision
title: "A file of no package is counted in the root's own ledgers/<law>.json"
date: 2026-11-29
state: answered
reversal: "Move the root's parts into packages/tooling/tool/cli/ledgers and reword the goal's acceptance."
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts
---

Question: where the ledger counts of files outside any package are kept, the line
[ledgers per package](2026-11-29-ledgers-per-package.md) left open. Today `scripts.json` counts six such files: the
four workflows under `.github/workflows/`, the root `package.json` and `vendor/alchemy/repin.py`.

Answer: the root's own `ledgers/<law>.json`, the root package's part, read like every other package's. "I chose; the
agent recommended the same."

Rationale: each count sits beside the package that owns its file, and `packages/tooling/tool/cli/ledgers` keeps only
the CLI's own files, as the goal's acceptance asks. Rejected: keeping them in the CLI's folder (it would count files
it does not own, and the acceptance would need rewording), and a `.github/ledgers/` for the workflows beside the
root's for the rest (a law's counts read from two places that are no package).
