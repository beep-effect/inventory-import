---
type: Decision
title: "the catalog's uuid ids are version 4"
date: 2026-11-29
state: answered
---

`Uuid` in `@inventory/catalog-contract` checked `S.isUUID()`, which accepts versions 1 to 8 and the nil and max UUIDs.
Every import, item, confirm, suggestion and take-back id is made by `SecureRandom.uuidV4`, every UUID written in the
tests is version 4, and no migration stores one. I chose; the agent recommended the same.

- Which version do the catalog's ids accept? Options: "v4 only (Recommended)"; "Move to v7" (time-ordered ids,
  better index locality, but they show when a record was made and need a v4-or-v7 check for the rows already
  stored); "Leave it as is". Answer: `S.isUUID(4)`, and the take-back id uses `Uuid` instead of its own check.

Reverse: widen the check again; moving to v7 later needs a check that accepts both versions while v4 rows remain.
