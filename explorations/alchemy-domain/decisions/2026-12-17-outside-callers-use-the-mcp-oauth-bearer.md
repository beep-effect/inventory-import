---
type: Decision
title: "Callers outside the browser prove who they are with the OAuth bearer /mcp checks"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#9
options:
  - "Reuse /mcp's OAuth bearer"
  - "A separate operator API key"
  - "Hold the outside surfaces"
recommended: "Reuse /mcp's OAuth bearer"
answer: "Reuse /mcp's OAuth bearer"
---

Asked as move 9 began, for ops-04 (the operator's command line), ops-05 (its HTTP document) and ops-07 (the MCP tools).

**Question:** each of the three serves a caller outside the browser. The app's Api knows only the browser's session
cookie, and the read-only `/mcp` already checks an OAuth bearer token against its consent row and the member directory.
What credential do these callers send?

**Answer:** I chose to reuse the OAuth bearer `/mcp` checks; the agent recommended the same. One proven path covers the
three surfaces. A removed member's token is refused on the next call, as `/mcp` does today, and nothing changes for
members in the browser.
