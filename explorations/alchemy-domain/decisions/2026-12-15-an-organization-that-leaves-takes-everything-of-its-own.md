---
type: Decision
title: "An organization that leaves takes everything of its own"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Everything of that org"
  - "Keep its activity trail"
  - "Not in Move 6"
recommended: "Everything of that org"
answer: "Everything of that org"
governs:
  - packages/access/domain/src/Member/ForgetMember.rewrite.ts#ForgetMember
  - packages/access/domain/src/MemberAccount/ForgetMemberAccount.rewrite.ts#ForgetMemberAccount
  - packages/access/domain/src/Organization/ForgetOrganization.rewrite.ts#ForgetOrganization
  - packages/catalog/domain/src/Group/ForgetGroup.rewrite.ts#ForgetGroup
  - packages/catalog/domain/src/Import/ForgetImport.rewrite.ts#ForgetImport
  - packages/catalog/domain/src/Item/ForgetItem.rewrite.ts#ForgetItem
  - packages/catalog/domain/src/Row/ForgetRow.rewrite.ts#ForgetRow
  - packages/catalog/domain/src/Upload/ForgetUpload.rewrite.ts#ForgetUpload
  - packages/knowledge/domain/src/WorkItem/ForgetWorkItem.rewrite.ts#ForgetWorkItem
  - packages/usage/domain/src/Allowance/ForgetAllowance.rewrite.ts#ForgetAllowance
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-24-keep-operator-account-history#operator activity on sign-in accounts"
---

Asked as move 6 (people) began.

**Question:** When an organization leaves (decision 39, `ops-01`), what does `RemoveOrganization` delete?

**Answer:** I chose everything of that organization; the agent recommended the same. Every model instance and every D1 and
PostgreSQL row of that organization goes, its activity and operator-activity lines included. An account that also
belongs to another organization is kept. The operator types the organization's slug to confirm. Running it on a real
stage stays mine.

**Why:**
- Decision 39 says delete, and a trail of an organization that no longer exists is still its data.
- Rejected, keep its activity trail: a record of what happened would stay, against decision 39.
- Rejected, not in move 6: nothing of a departed organization would be deleted until a later goal.
