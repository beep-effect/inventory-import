---
type: Decision
title: "The add's handler mints the member id on the server or refuses one stored in another organization"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Server mints or refuses the id"
  - "The model refuses it"
  - "Key rows by organization and id"
recommended: "Server mints or refuses the id"
answer: "Server mints or refuses the id"
decides: goals/alchemy-domain-uptake#6
---

**Decision:** the model keys a member under its organization, `<organizationId>/<memberId>`, so it lets one member id
join two organizations. The stored `member` row is keyed by the member id alone, so D1 refuses the second, and that
organization's people rows stop. Where is one member id in two organizations closed?

**Answer:** in the add's handler (`POST /people`). It mints the member id on the server for a person it adds, or
refuses an id the request names that is already stored in another organization. A person added under their own stored
id in their own organization, as production's people are
([production's people become facts by the earliest admin founding](../explorations/alchemy-domain/decisions/2026-12-16-productions-people-become-facts-by-the-earliest-admin-founding.md)),
is adopted ([an add adopts a stored row only when unlinked or the same account](2026-12-16-an-add-adopts-a-stored-row-only-when-unlinked-or-the-same-account.md)).
The option as offered said the handler refuses an id "stored anywhere". Asked again by dialog the same day, I chose
"Ids stored in another organization" over "Any stored id", so the production path above keeps working; the agent
recommended the same.
It is built with the hosted slices of move 6 (4 and 5), where the handler first sends `AddMember`: no change to the
model and no migration. Until then nothing sends `AddMember` but tests, and the gap stays written in the slice's
history. The other options were the model refusing it, a new rule across organizations with its own proofs, and
keying the stored rows by organization and id, a migration of `member`'s primary key.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they read. An admin never picks a member id, so a person added once in
each of two organizations gets two ids and both organizations keep moving.
