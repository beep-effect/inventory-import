---
type: Decision
title: "A log line carries a Cause or a declared tagged error, its keys come from the registry, and laws check both"
date: 2026-12-03
state: answered
reversal: "Delete the three laws and keep the standard's text."
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same. This reverses one part of
[the shapes a tool can see become laws](2026-11-29-laws-for-the-mechanical.md): that decision kept "what to log" a
standard and rejected laws for log keys. Its other parts stand, and span names and metrics stay standards.

- Question: whether `bun run check` gains laws on what a log line may carry. `Redacted` protects only the values typed
  as `Redacted`. The census of 2026-12-03 counted 40 `Effect.log*` calls outside tooling that pass a whole failure or
  an unknown object after the message (the `storage.ts` files, `BetterAuth.service.ts`, `Models.service.ts` at 7
  sites, the browser's Upload, Draft and HeldDownload lines), which the json logger prints field by field with
  every nested cause, and 8 log keys outside the registry.
- Answer: "Add the laws (Recommended)". Three laws: what follows a log message is a `Cause` or a declared tagged
  error, never a plain object or an unknown; an `Effect.annotateLogs` key comes from the registry; `Redacted.value`
  is not called inside a template literal, `String()`, a log or a span. The 40 sites and the 8 keys are fixed
  before the laws are turned on.
- Rejected: only the laws about `Redacted` (the next whole-object log waits for a reviewer); no law.
- Why it differs from 2026-11-29: that count was about 220 spans to touch; this one is 40 log sites and 8 keys.
- Where: `packages/tooling/tool/cli/src/commands/Laws/`, `docs/laws.md`, `docs/standards/config-and-logs.md`.
