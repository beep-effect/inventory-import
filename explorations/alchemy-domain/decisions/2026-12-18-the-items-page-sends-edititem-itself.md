---
type: Decision
title: "The Items page sends EditItem itself, with an id made once when Save is pressed"
date: 2026-12-18
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Screen sends EditItem"
  - "Keep the server bridge"
recommended: "Screen sends EditItem"
answer: "Screen sends EditItem"
---

Asked as move 4's scope was read again, for catalog-31, host-24, web-31 and tests-29.

**Question:** on main, the Items page saves through `PUT /items/:id`, and the server turns that into the model's
`EditItem`, which only the server's API carries (`CatalogServer.api.ts`; `CatalogApis.api.test.ts` asserts the
members' API has no `EditItem`). Should the screen send `EditItem` itself?

**Answer:** I chose the screen sending `EditItem`; the agent recommended the same. `EditItem` joins the members' API.
The editor makes its command id once at the press, keeps it with the save, and sends it again after a lost answer, so
a retry never edits twice. `PUT /items/:id` and the server's edit bridge leave, as decision 31 and web-31 planned.

**Why:** a save that is safe to press again after a dropped connection is what the person gains from the move. The
bridge kept it only as far as the revision check reaches, and would have stayed for good.
