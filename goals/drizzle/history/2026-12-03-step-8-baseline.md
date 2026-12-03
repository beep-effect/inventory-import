---
type: History
title: "The migration baseline and local database commands"
description: "How the table-file baseline, the two drift checks, local Studio and row parity were verified."
from: goals/drizzle
---

The SQLite payload API of drizzle-kit 1.0.0-rc.6 generated the snapshot in migration 0014 from the 34 table declarations. No database was introspected. Running the generator with a name then reported no change. All fourteen SQL files are unchanged.

The app CLI generates named and custom migrations. Its read-only check compares the current declarations with the snapshot and with a fresh local D1 built from the folders. Stored check conditions are compared independently of the declaration-only names. The app's Turbo check depends on this command. The root forwards migrate and make-migrations. Studio belongs to the app and accepts only a local dev or Vite target.

The command tests run a copy of the app CLI, its tables and its migrations. They remove nullability from a copied declaration and add a column to the migrated database using a copied migration. Both failures identify the table and difference. The same fixture checks the name requirement, named generation without a new folder, custom generation and missing Studio targets.

Complete row schemas and column parity are tested inside the two hosts. The app cannot import their private row codecs. Catalog's narrower reader projections are complemented with the rest of the stored fields for this comparison. Every union member is checked separately. Access checks all nine encoded rows during the D1 round trip.

The usage table modelCall remains accounted for by name while its scheduled removal is pending.

## Review round one

The two reviewers regenerated the baseline and compared all 556 DDL entries. A nullable text column produced one ALTER TABLE. They reproduced drift the original command accepted in the SQL-only objects, generated columns, host discovery and snapshot ancestry. Custom generation kept its parent's DDL, invalid declarations could end the process successfully, and a rename requested hints the app could not supply. The Studio test shared its port with other processes.

Main brought reader settings in migration 0015. Its snapshot was generated from the updated table declarations with the 0014 snapshot as parent. The only additional entries are user.language, user.timeZone and organization.defaultLanguage. Neither migration's SQL changed.

The command tests on temporary copies now pass for both generated column kinds, search and trigger loss, deferred foreign key loss, an unexpected trigger, a forbidden rebuild pragma, a broken snapshot parent and a nested table in a new host. An invalid duplicate column exits with its name. A named custom rename passes the full check after its SQL is written. The Studio test starts on an available loopback port and sends an init request. The five command tests, four access-host tests and 51 catalog-host parity and property tests passed locally.

## Seen on screen

On the fresh local Alchemy stack at port 5178, Dana Whitfield selected items_messy.csv. The review showed 155 Ready, 24 Needs a decision and 21 Cannot import. After “Import 155, skip 45” and “Import 155 items”, the Result screen read “Not imported 45”, “Imported 155”, “Already there 0” and “All 200”.

Alchemy created a metadata.sqlite alongside the inventory file. After the file selector excluded the runtime metadata, the dev Studio command listened on 127.0.0.1:4983. In Drizzle Studio, selecting item opened DATA with “1 - 50 of 155”. The first row read GHM-1458, Aluminum Rod 1/2in, raw-materials, M. No row was edited in Studio.
