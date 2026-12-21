---
type: History
title: "Move 9 work on main through #2177"
description: "Six merged changes to the operator tools and the checks still to make on the assistant and its callers."
---

# Move 9 work on main through #2177

The row was still marked todo. The first-parent history through `235680fd21` includes the Docker client (#2151),
outside-client law (#2154), operator CLI (#2156), admin document (#2159), analytics (#2160) and preview comment
(#2161). Those merges establish work on ops-08, tests-38, ops-04, ops-05, ops-09 and host-33. They do not by
themselves establish every inventory check.

For ops-06, ops-07 and web-42, check the read tools, MCP route and one request id per press together against the
[viewer cap](../../../explorations/alchemy-domain/decisions/2026-12-17-the-assistants-tools-read-at-the-agents-viewer-cap.md),
[external caller](../../../explorations/alchemy-domain/decisions/2026-12-17-outside-callers-use-the-mcp-oauth-bearer.md)
and [one call per request](../../../explorations/alchemy-domain/decisions/2026-12-17-an-assistant-request-takes-one-call-however-many-tool-steps.md)
decisions. For usage-11, follow the [decision to keep the model check removed](../../../explorations/alchemy-domain/decisions/2026-12-17-the-model-check-stays-removed.md).
Move 10 depends on this row.

The [table assistant reads](2026-12-20-assistant-reads.md) cover ops-06 and the read-only case of web-42.
