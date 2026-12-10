---
type: Goal
title: Decode native browser form submissions at the boundary
description: Migrate manual browser form reads, derive a deterministic law from the observed sites and teach agents to choose the right form boundary.
from: explorations/ideal-architecture
status: active
---

# Decode native browser form submissions at the boundary

## Objective

Benjamin requested this packet on 2026-12-09 while reviewing the handoff code entry. A submit handler should receive its action's typed payload from the form element in one read. The [plan and initial inventory](PLAN.md) track the repository-wide migration.

## Non-goals

Outbound multipart construction, server request parsing and changes to sign-in policy are outside this goal.

## Constraints

Apply [the forms standard](../../docs/standards/forms.md) first. For a managed form, use the owning form definition and field codecs. For an independent native action, accept the typed HTMLFormElement, snapshot its successful controls once and decode with S.fromFormData and the owning field schema. A typed DOM callback already establishes the element type. Use S.instanceOf(HTMLFormElement) when an unknown-input schema needs that guard. Keep DOM globals safe on server import. Expose a read operation without inventing a reverse conversion into a live form.

Preserve callback payloads, redaction, reset timing, native validation, failure feedback and multi-step routing. Inspect the actual input names before reusing a wire schema. Never record submitted secrets in diagnostics or evidence. Check duplicates explicitly. FormData.get takes the first entry while a repeated scalar name fails the stock string-field decoder. Preserve supported behavior or record and resolve a proposed behavior change.

## Acceptance

- [ ] A reproducible tracked-source census records each occurrence, owning action, identifying signal, disposition and behavioral proof. Repeat it on the final revision and reconcile additions.
- [ ] Each migrated action has parity evidence from its normal submit path, covering success, refusal and reset behavior. Exercise both email-code stages, the reset-password callback, missing and file-valued fields, and repeated names. Verify server import of the shared code.
- [ ] The normal repository check rejects confirmed manual DOM-form reads with file, line and a replacement example. Tests cover direct and aliased reads, multi-field and dynamic-key reads, and quiet controls for outbound multipart, shadowed constructors, managed forms and the canonical adapter.
- [ ] The new advisory trait teaches the judgment of which form abstraction and payload schema own a submission. Register the approved wording and decision through the [traits standard](../../docs/standards/traits.md). Verify guidance on a suitable native action and a managed editor.
- [ ] Focused behavior and law tests, the final census, changed-file checks and publication results are recorded in goal history. After closure merges, `bun run beep goals done form-element-decoding` prints `goals/form-element-decoding: complete`.

## Decisions

Benjamin's packet request and the [form layer decision](../../explorations/ideal-architecture/decisions/2026-11-29-forms-tanstack-form-replaces-react-hook-form-a4-in-part.md) establish the scope. [Schema-first development](../../docs/standards/schema-first.md) governs field representations.
