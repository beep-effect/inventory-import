---
type: History
title: "The table assistant reads items"
description: "Move 9, ops-06 and the read-only case of web-42."
---

# The table assistant reads items

The site checks availability and takes [one allowance per request](../../../explorations/alchemy-domain/decisions/2026-12-17-an-assistant-request-takes-one-call-however-many-tool-steps.md).
The model Worker offers only ItemFacets and ItemsPage through the member API. Its middleware authenticates each
read and applies the [viewer cap](../../../explorations/alchemy-domain/decisions/2026-12-17-the-assistants-tools-read-at-the-agents-viewer-cap.md).
Two rounds allow a lookup and a follow-up. The last generation has no tools. The site still checks the whole
answer against the supplied columns and writes the assistant's activity line.

[The read-only decision](../../../explorations/alchemy-domain/decisions/2026-12-14-moves-8-to-10-brief-recommendations-adopted.md)
selects the first option of web-42. Only proposals would need a command id, so the browser request, stored
conversation and Undo stay unchanged. The MCP transport remains separate work for ops-07.
