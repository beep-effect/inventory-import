---
type: Decision
title: "A read-only MCP client is the first external caller"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
decides: explorations/better-auth
options:
  - "Read-only MCP client"
  - "Inventory CLI"
  - "Unattended integration"
recommended: "Read-only MCP client"
answer: "Read-only MCP client"
---

# A read-only MCP client is the first external caller

**Question.** Which external client should prove the issuer after provider foundations?

**Answer.** I chose Read-only MCP client. The agent recommended the same.

**Rationale.** A registered MCP client lists items in one consenting member’s organization. Revoking its grant or removing the member ends access. The CLI would start with device approval, and an unattended integration needs machine ownership and attribution. Both are later journeys.

**Reversal.** Choose another first client before issuing production grants, and update its audience, consent and test requirements.
