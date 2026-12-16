---
type: Decision
title: Keep direct module paths and the existing family rules
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Keep direct paths and family rules
  - Generate exact direct paths everywhere, replacing kind patterns
  - Add Effect-style namespace entry points alongside direct paths
recommended: Keep direct paths and family rules
answer: Keep direct paths and family rules
---

## Question

Which import paths should the manifest tools offer?

## Answer

Keep [PS-4 and PS-5](../../../docs/standards/internals.md). Use exact module keys where required and patterns by
kind where approved. Preserve the kit's vendored exceptions. A namespace import can still name a single module.

## Rationale

Benjamin chose the recommendation. One spelling takes a reader to the defining module. Enumerating every file
in a manifest would churn UI and domain manifests on routine additions. Folder barrels add a second route and
conflict with the existing ban. A discovery tool can enumerate concrete paths without changing the runtime API.

## How to reverse

Supersede this choice and the affected architecture rulings, update the import and public-surface laws together,
and prove the consumer migration before changing the generator.
