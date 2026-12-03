---
type: Decision
title: "the fourteen migrations are re-housed byte for byte into drizzle-kit's folders"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Production holds migrations 0001 to 0008 and staging 0001
to 0014, recorded by Alchemy in `__alchemy_migrations` by the hash of each file. drizzle-kit v1 keeps one folder a
migration (`<14 digits>_<name>/migration.sql` and `snapshot.json`), and Alchemy reads a folder as one layout or the
other. He was asked by dialog, with the recommended option first, and chose it.

- Question: how do the 14 existing files become drizzle-kit history?
- Answer: "Re-house byte for byte (Recommended)". Each file moves unchanged into its own timestamped folder, in the
  old order and before any new migration, in one commit. A baseline `snapshot.json` sits in the last one. Alchemy
  keeps every applied row because the hash is unchanged; nothing runs again and no stored row is touched. A test
  proves it before merge. What a local plain-Vite database needs is
  [its own decision](2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md).
- Rationale: nothing applied is rewritten, and one folder holds the history. Rejected: "keep flat files, copy new
  ones in" (two folders to keep in agreement) and "squash to one baseline" (every deployed database destroyed,
  production's data included).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: move each `migration.sql` back to its flat name; the hashes still match.
