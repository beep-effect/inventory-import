---
type: History
title: Check companion directions locally and across the workspace
description: The evidence available to the two callers, their shared diagnostics and the target change fixture.
---

# Check companion directions locally and across the workspace

Both stages of [check changed](../../../packages/tooling/tool/cli/src/commands/Check/CheckChanged.command.ts)
read the current compiler programs for owners of changed modules. The focused set includes changed files,
direct and transitive importers and re-exporters in those programs, and the definitions forwarded by a changed barrel.
A match at either end selects both directions. A target outside the index, a missing input or an
unavailable program defers work to CI. Other owners remain outside this local result.

The workspace [documentation law](../../../packages/tooling/tool/cli/src/commands/Laws/DocLaw.task.ts)
runs the shared check for `bun run beep laws doc-links` and in CI's documentation aggregate.
Use `--list` for individual findings. The [inventory reader](../../../packages/tooling/tool/cli/src/commands/Docs/DocInventory.task.ts)
reads the first-party files again, including modules with no written links. It skips the physical block
audit and leaves the review artifact alone. Existing DOC-9 findings still fail. Missing directions
and repeated destinations are advisory during this step. When a compiler input is unavailable,
the workspace check warns after the strict checks pass. The underlying scan still returns an error
so a future regression gate can distinguish incomplete evidence from zero findings.

The [fixtures](../../../packages/tooling/tool/cli/test/DocCompanionLinks.test.ts) compare the two command
handlers in a temporary Git tree with a stand-in for Turbo and empty cached DOC-9 findings. They also
compare the structured results before and after replacing an unrelated type with a re-export of the
correct companion. Only the target module changes. The reader imports through an unchanged relay. A third case leaves the foreign declaration outside
the local index and checks the full result against its actual destination. A broken test module
exercises the advisory warning after the cached strict findings pass.

Hosted CI verification is pending. The workstation compute restriction rules out local validation.
