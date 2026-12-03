---
type: Decision
title: "An item's key in domain.id is the one row value telemetry carries"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same.

- Question: the Item aggregate's id is the organization's id and the SKU (`itemKeyOf`,
  `packages/catalog/domain/src/Item/ItemText.schema.ts`), and the vendored `@alchemy.run/domain` writes it as
  `domain.id` and `domain.stream` on every decide span and log line. That is a value from the person's file in
  telemetry, against "never row content" in `docs/standards/config-and-logs.md`.
- Answer: "Accept, record the exception (Recommended)". Nothing changes in the aggregate. The standard names the one
  exception. A SKU is catalogue data, neither a secret nor personal.
- Rejected: a note upstream asking for redactable base attributes; a surrogate id hashed from organization and SKU
  (it changes how "one item per SKU" is held, and was not sized).
- Reverse: the surrogate id is sized and built as its own goal.
