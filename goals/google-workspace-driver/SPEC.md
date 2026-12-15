---
type: Goal
title: Read Google Docs from one approved Drive folder
description: An offline Effect driver that identifies revisions, tolerates replay and reports when a document leaves scope.
status: active
from: explorations/knowledge-source-drivers
---

# Read Google Docs from one approved Drive folder

## Objective

Implement the [approved brief](../../explorations/knowledge-source-drivers/BRIEF.md) as
`@beep/google-workspace` in `packages/drivers/google-workspace`. A test caller acting for one
delegated user can discover a procedure, recognize a correction and withdraw it when it leaves
the allowlisted folder. The caller can do this with synthetic HTTP responses and no network.

## Non-goals

No real accounts, live OAuth flow, domain-wide delegation, shared drives, recursive discovery,
provider writes, ingestion storage, scheduling, publication or inference. The other eight sources
remain in the [inventory](../../explorations/knowledge-source-drivers/research/01-source-inventory.md).

## Constraints

- Scaffold with `bun run beep create-package google-workspace --family drivers`. Follow the
  [schema standard](../../docs/standards/schema-first.md) before defining the Effect service and Layers.
- Verify the resolved Distilled GCP and core versions together with wire fixtures. Wrap compatible
  operations behind the driver. Record evidence for any missing or incompatible read implemented
  locally. Leave global dependency overrides unchanged.
- Bind opaque checkpoints to the connection and folder. Return observations and continuations.
  The caller acknowledges pages, handles replay and owns any downstream withdrawal.
- Keep coverage limited to direct, untrashed native Docs. Recheck eligibility during hydration.
  Never return stale content on an uncertain read or infer permanent deletion from loss of access.

## Acceptance

Run the package commands from the repository root. All provider tests use an injected transport
that fails on unexpected requests. No test requires a credential or contacts Google.

- [ ] `bun run --filter @beep/google-workspace check` compiles the public service, test Layer
  and selected operations. Record resolved versions and any fallback in goal history.
- [ ] `bun run --filter @beep/google-workspace test` proves start-token capture before a paged
  scan, skips shortcuts, nested files, trash and unrelated changes without body reads, and rejects
  checkpoints from another principal or folder.
- [ ] The same test command reads “Report shortages on Friday” across a tabbed fixture, retains
  identity, link, version evidence, tab locators and available permissions, then observes Thursday.
  Replay yields one logical correction. A concurrent edit or move discards the inconsistent read.
- [ ] The same test command covers a move while still readable, trash, removal, file denial and
  loss of folder access. Previously eligible results become unavailable without disclosing text.
  Unknown permissions never grant access. Transient failures never imply deletion.
- [ ] The same test command proves bounded retry with server delays, failed-page recovery from
  the last acknowledged checkpoint, invalid-token rescan and reconciliation only after success.
  Captured diagnostics contain neither credentials nor document text.
- [ ] `bun run --filter @beep/google-workspace lint` and `bun run check:changed` pass.
  Record results and close through the [goal workflow](../README.md).

## Decisions

The [brief approval](../../explorations/knowledge-source-drivers/decisions/2026-12-15-google-workspace-brief-matches.md)
opens this goal. Its scope follows [existing content](../../explorations/knowledge-source-drivers/decisions/2026-12-15-existing-content.md),
[read coverage](../../explorations/knowledge-source-drivers/decisions/2026-12-15-read-scope.md),
[Google first](../../explorations/knowledge-source-drivers/decisions/2026-12-15-first-source.md),
[SDK ownership](../../explorations/knowledge-source-drivers/decisions/2026-12-15-sdk-boundary.md)
and [folder eligibility](../../explorations/knowledge-source-drivers/decisions/2026-12-15-google-scope.md).
