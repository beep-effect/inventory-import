---
type: Decision
title: Submit managed forms through their existing field codecs
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options: ["Approve the tested wording", "Keep the earlier wording"]
recommended: "Approve the tested wording"
answer: "Approve the tested wording"
---

Keep the approved trait name, subject, applicability and purpose. Register the following wording.

> Submit managed forms through their existing field codecs. In a native form submit handler, pass the form element
> to one schema-backed reader for the active step. That reader must return the complete action payload with secrets
> already redacted. Reading a field with FormData.get in the handler, assembling the payload across callbacks,
> or wrapping a raw secret in the submit handler violates this rule.

The owner reported that two fresh runs each detected all four known breaches and flagged none of the five
migrated or managed controls. The earlier wording missed the repository's detection threshold.
