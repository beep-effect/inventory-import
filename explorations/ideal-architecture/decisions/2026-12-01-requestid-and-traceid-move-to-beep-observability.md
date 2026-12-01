---
type: Decision
title: "RequestId and TraceId move to @beep/observability"
date: 2026-12-01
state: answered
---

The audit of [the kernel holds shared language only](2026-12-01-the-kernel-holds-shared-language-only.md), file 2.
`packages/kernel/src/Ids.id.ts` holds four business ids (`OrganizationId`, `MemberId`, `UserId`, `ActivityId`) and
three names that are not of the business: `RequestId`, `TraceId` and the header name `x-reference`
(`referenceHeader`). Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: do the three leave the kernel?
- Answer: "To @beep/observability (Recommended)". The id of a request and the id of a trace are names of telemetry,
  which that package owns. The four business ids stay, one id to a file as a contract has them.
- Consequence: the schema names of `RequestId` and `TraceId` change root. The header and the stored values do not
  change.
- Rejected: the package of SameOrigin (it would need the wider name). All seven stay.
- Reverse: move the three back into the kernel.
