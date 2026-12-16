---
type: Decision
title: "MemberRows reads the organization's events only, with the ids they lacked added"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
options:
  - "Organization's, ids added"
  - "Organization's and Member's"
recommended: "Organization's, ids added"
answer: "Organization's, ids added"
---

Asked as move 6's third slice (`MemberRows` writing the member rows) was designed.

**Question:** `MemberRows` writes the member row, its line and the organization's anchor
([2026-12-15](2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor.md)). The library orders a key's inputs
only within one source: a projection keyed by the organization that reads both `Organization` and `Member` gets their
events in any order, as catalog's `DraftRows` already says. Neither source can write alone today: `OrganizationFounded`
lacks the founder's member id and account, `JoinCounted` lacks the account joined, and `Member`'s events lack who acted
and the role removed. Which events does `MemberRows` read?

**Answer:** I chose the organization's events only, with the ids they lacked added; the agent recommended the same.
`MemberRows` reads `OrganizationFounded`, `JoinCounted`, `RoleChangeCounted` and `LeaveCounted`, keyed by the
organization, so each organization's events arrive in the order they were recorded.

- `JoinCounted` gains the account joined (`userId`).
- `OrganizationFounded` gains the founder (`founder`, a member id) and the founder's account (`account`). Its `by` stays
  the operator's account.
- Events still hold ids only ([the People list is a query](2026-12-15-the-people-list-is-a-query.md)). `Member` and
  `MemberAccount` events are unchanged, and `MemberRows` does not read them.
- Nothing is stored under the two events on any hosted stage yet, so they change shape with no rule for stored events
  ([decision 35](../DECISIONS.md)). The `AddMember` and `FoundOrganization` decisions each gain a rule that the event
  names the ids, their proofs run again, and each new field gets a mutant.

**Why:**
- Each write is plain SQL on events that arrive in order: no store of facts waiting for the other half of an act.
- Rejected, the organization's and the member's events: no event changes, but the store would keep every event as a
  fact until both halves of an act are in, a second table and about twice the SQL, and a founder's row would wait for
  the anchor's event.
