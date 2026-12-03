---
type: Decision
title: "During an organization switch, writes are held from the moment the switch is sent"
date: 2026-12-03
state: answered
---

**Question (row 37, PR #722):** while an organization switch is under way, writes are held. Are they held from the
press, or from the moment the switch is sent?

**Answer:** from the send. I chose; the agent recommended the same (by dialog with the orchestrator, 2026-12-03).

**Why:** the organization being left still ends its own work first (`beforeOwnSwitch`, an upload's last request), and
that work still goes as its member. Held from the press, the upload's last request would wait for the switch, and the
switch for that request.

**Where:** `packages/access/web/src/Session/Session.atoms.ts` (`OrganizationSwitch`), on `main` since #722.
