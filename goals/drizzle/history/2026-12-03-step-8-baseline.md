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

A local Studio process on a migrated SQLite fixture listened on 127.0.0.1:4983. Its proxy returned the item table by name. Studio was not seen on screen. Opening the database of a running Alchemy dev instance remains unverified.

The usage table modelCall remains accounted for by name while its scheduled removal is pending.
