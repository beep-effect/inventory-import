---
type: Decision
title: "An organization admin registers an MCP client through the API"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Admin API only"
  - "An admin screen now"
  - "One seeded client each"
recommended: "Admin API only"
answer: "Admin API only"
decides: goals/better-auth-plugins#15
---

# An organization admin registers an MCP client through the API

**Question.** Better Auth does not allow open client registration, so someone has to register the first MCP client: its name, its redirect address and the one scope, reading the items of this organization. How is a client registered in this version?

**Answer.** I chose Admin API only. The agent recommended the same.

**Rationale.** An organization admin registers a client through the API, and the hosted proof does the same. There is no screen yet. A screen can come with Device Authorization or API Keys. Nothing is created that nobody asked for. This follows [a read-only MCP client comes first](2026-12-03-read-only-mcp-first.md).

**Reversal.** A later decision can add an admin screen for clients, or seed one client in each organization.
