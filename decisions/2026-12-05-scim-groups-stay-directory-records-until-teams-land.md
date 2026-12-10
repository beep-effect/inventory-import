---
type: Decision
title: "SCIM groups stay directory records until teams land"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Directory records until teams land"
  - "Map each group to a team"
  - "Never map them"
  - "Only groups the organization names"
recommended: "Directory records until teams land"
answer: "Directory records until teams land"
decides: goals/better-auth-plugins#14
---

# SCIM groups stay directory records until teams land

**Question.** Should a SCIM group become an Inventory team?

**Answer.** I chose Directory records until teams land. The agent recommended the same.

**Rationale.** Teams are not on main yet. Until they are, a group's create, rename, membership changes and delete stay on the directory's own records, and the viewer group is the only group that changes what someone may do. Whether groups map to teams is asked again once teams are on main.

**Reversal.** A later decision can map every group to a team, or only the groups an organization names.
