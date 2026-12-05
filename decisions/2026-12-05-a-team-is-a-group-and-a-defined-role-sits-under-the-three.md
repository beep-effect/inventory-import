---
type: Decision
title: "A team is a group, and a defined role sits under the three"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Groups; roles under the three"
  - "Teams own records"
  - "Teams only"
recommended: "Groups; roles under the three"
answer: "Groups; roles under the three"
decides: goals/better-auth-plugins#11
---

# A team is a group, and a defined role sits under the three

**Question.** What do teams and admin-defined roles mean in Inventory's first version of them?

**Answer.** I chose Groups; roles under the three. The agent recommended the same.

**Rationale.** A team is a named group of an organization's members that admins manage on People. It changes nothing about who may see or change items and imports. An admin-defined role picks admin, editor or viewer as its base and can only take permissions away from it, so every existing rule and audit line keeps working.

**Reversal.** A later decision can let a team own imports or items, with a model for which records belong to which team.
