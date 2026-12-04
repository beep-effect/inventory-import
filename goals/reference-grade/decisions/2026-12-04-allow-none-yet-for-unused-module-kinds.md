---
type: Decision
title: "Allow none yet for unused module kinds"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow “none yet” for unused kinds (Recommended)"
  - "Require a working example for every kind before closure"
recommended: "Allow “none yet” for unused kinds (Recommended)"
answer: "Allow “none yet” for unused kinds (Recommended)"
---

I chose to allow the generated map to say `none yet` for a kind with no implementation in this repository.
[The earlier decision](../../../explorations/ideal-architecture/decisions/2026-12-03-each-kind-names-the-one-file-to-copy.md)
still requires a canonical file where the repository has a file of that kind.

The map at `167afaf9487247d5a11a61e90e6c063a6b0c5f3c` has eleven rows with no example.
The repository has files for `.table.ts`, `.relations.ts` and `.mcp.ts`. The remaining eight kinds
have no implementation to copy at that commit: `.sealed.ts`, `.rewrite.ts`, `.compaction.ts`,
`.external.ts`, `.cron.ts`, `.singleton.ts`, `.cli.ts` and `.toolkit.ts`.
