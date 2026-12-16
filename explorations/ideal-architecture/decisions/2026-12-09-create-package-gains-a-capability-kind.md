---
type: Decision
title: "create-package gains a capability kind of foundation package, under packages/foundation/capability"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Add --kind capability"
  - "Fold into existing kinds"
recommended: "Add --kind capability"
answer: "Add --kind capability"
decides: goals/knowledge-substrate-ports
---

# create-package gains a capability kind

## Question

beep-effect keeps file-processing, nlp-processing, mcp-kit, langextract, walker, semantic-web, config-file and xdg
under `packages/foundation/capability`. Here, `bun run beep create-package --family foundation` offers only the
kinds `browser`, `modeling`, `primitive`, `testing` and `typing`, and the
[new-packages standard](../../../docs/standards/new-packages.md) treats a kind the command does not offer as a
design question for Benjamin.

## Answer

"Add --kind capability". `create-package` learns a `capability` foundation kind that makes
`packages/foundation/capability/<name>`, named `@beep/<name>`. A capability package may use Node, unlike a modeling
package, and nothing a Worker reaches may import one that does (narrowed the same day by
[a capability package may run anywhere](2026-12-09-a-capability-package-may-run-anywhere-node-ones-stay-out-of-the-worker.md)). The command change, its parity test and the Layout block in
`docs/architecture.md` are one step of the goal, done before any capability package is made.

- Rejected: "Fold into existing kinds". Pure packages would go under modeling and Node ones under primitive. The
  layout would drift from beep-effect, and the line keeping Node out of the Worker would blur.
- Lands with: [goals/knowledge-substrate-ports](../../../goals/knowledge-substrate-ports/SPEC.md).
