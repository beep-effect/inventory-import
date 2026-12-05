---
type: Decision
title: "A machine credential is the organization's or a person's"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The organization owns it"
  - "The person owns it"
  - "Both kinds"
recommended: "The organization owns it"
answer: "Both kinds"
decides: goals/better-auth-plugins#17
---

# A machine credential is the organization's or a person's

**Question.** API keys and agent credentials act without a person at the keyboard. Who owns one, and as whom does it act?

**Answer.** I chose Both kinds. The agent recommended organization-owned credentials only.

**Rationale.** An admin issues a named key or agent for the organization and picks its ceiling, viewer or editor. It acts as its own named actor, keeps working when that admin leaves, and any admin revokes it. A member may also issue a personal key that acts as themselves within their own role; Activity names the person, and removing the person from the organization ends the key at once. Neither kind reaches another organization.

**Reversal.** A later decision can retire one kind after revoking its credentials.
