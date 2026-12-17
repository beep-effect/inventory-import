---
type: History
title: "Step 3, the question an edit asks"
description: "How a check names one version of one file, what a reply means and which server decisions remain open."
---

# One file in one checkout

[TypeCheckQuestion](../../../packages/tooling/tool/cli/src/commands/Check/TypeCheck.schema.ts) names the
checkout's physical absolute directory, a file relative to that directory and the lowercase SHA-256 of the
file's bytes. The caller supplies the resolved directory. The schema checks the path's spelling only.
Two worktrees can have the same branch history, file name and bytes but different dependencies. The checker
must keep their project state separate by root and resolve the file within that root.

[TypeCheck.ask](../../../packages/tooling/tool/cli/src/commands/Check/TypeCheck.service.ts) pairs one reply
with that question. Clean and Errors apply only to the requested bytes. Errors carries at least one diagnostic
with a one-based line and column (UTF-16 code units), numeric code and message. A mismatch between the bytes
checked and the digest means ContentChanged. The caller must also discard a reply if the file changed while
it waited. Unanswered gives the reason (NotRunning, Busy, UnknownFile or TimedOut). Only Errors can refuse an
edit. The edit record gets no paths or code.

## What checks packages today

The [root scripts](../../../package.json) route check through the CLI's loop tier. Package check scripts invoke
`tsrs -p` with tsconfig.json, tsconfig.test.json or both. The [CLI](../../../packages/tooling/tool/cli/package.json)
uses [tsconfig.test.json](../../../packages/tooling/tool/cli/tsconfig.test.json) for src and test together.
Its [source config](../../../packages/tooling/tool/cli/tsconfig.json) includes src alone. Both extend the
[strict, no-emit NodeNext base](../../../tsconfig.base.json). A single-file answer needs the owning project's
settings and dependencies. The root pins tsrs 7.1.0-beta.tsrs9 and runs `effect-tsgo patch --typescript --oxlint --tsrs`
during prepare. I found no direct tsgo or tsc invocation in the package check scripts.

## Still open

This change defines the schemas and service only. It adds no server, transport, layer or edit hook call.
No checker was started and no measurement taken.

- Which checker can give the same diagnostics as the package check for this file?
- How should one server keep it open and refresh project state across edits and worktrees?
- How much memory should it need with several sessions, and on which machine may we measure it?
- What memory ceiling will Benjamin set from that measurement?
