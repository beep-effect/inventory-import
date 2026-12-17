---
type: History
title: "Move 6: the People screen on the model, the held directory change, and the staging apply"
description: The People page writes through the model, a SCIM directory change is held for an admin, the seed founds and seeds previews, and one staging apply added the Access namespace.
---

# Move 6: the People screen on the model, the held directory change, and the staging apply

- The People page reads and writes through the model (#2049, merged 74c917ae46), the only admin's Remove is disabled
  with its reason (#2062,
  [decision](../../../decisions/2026-12-16-the-only-admins-own-remove-is-disabled-with-its-reason.md)), and its table
  fits a 1440 px window (#2065). Seen on the `pr-2062` and `pr-2065` previews as Dana; removal, Add and Northline were
  not exercised there.
- The held directory change, by
  [a directory change is held for an admin](../../../explorations/alchemy-domain/decisions/2026-12-16-a-directory-change-is-held-for-an-admin.md):
  the SCIM directory no longer writes member rows. A deactivation, reactivation or viewer grant is stored in
  `heldDirectoryChange` beside `directoryLink` and listed to the organization's admins on People, who confirm or
  dismiss it as their own act. `relinkRemoved` and the directory-actor role write are gone. Benjamin's two answers:
  [an admin confirms before founding too](../../../decisions/2026-12-16-an-admin-confirms-a-held-directory-change-before-founding.md)
  (through the stored path until the founding, the model's command after) and
  [only the newest per person](../../../decisions/2026-12-16-people-shows-only-the-newest-held-directory-change-per-person.md).
  That decision said #2049 would build it; #2049 merged without it, so until this lands the directory could give back
  access the record says was removed. Built by a Codex lane; not run locally and not seen on screen.
- The seed: a preview deploy seeds its people (#2061), the seed waits for a new preview's founding route (#2068) and,
  in #2071, for the site before signing in.
- Staging, by
  [one staging apply adds the Access namespace with the worker guard off](../../../explorations/alchemy-domain/decisions/2026-12-16-one-staging-apply-adds-the-access-namespace-with-the-worker-guard-off.md):
  on 2026-12-16, 18:04:13Z to 18:04:29Z at main `8b8f0dd7d5`, `alchemy deploy --stage staging --include ModelWorker
  --retain-protected-resource Database=Cloudflare.D1Database` from the workstation, run at the CI runner's path in a
  private mount namespace (from any other path the plan also updates Database and the Neon branch, whose migration and
  seed paths are absolute). Plan "1 to update"; `deletedClasses: []`, `newSqliteClasses: [Access.Domain]`. Read back
  from Cloudflare: Usage.Domain `2481ed01`, Catalog.Domain `f76f6fbc`, Usernames.Domain `79f85a40` kept their ids,
  Access.Domain `316e8cac` added. The ordinary guarded deploy then passed (run 49864318971, attempt 2: Access backfill
  created, Website and Documentation updated, "Done: 4 succeeded"). Production was not touched; its v0.8.0 deploy failed
  on a Page Rules token error, not this guard, and production's step carries no Worker guard.
- Left in move 6: the organization's mirror on the PostgreSQL stage, the after-hooks' people lines retired, staging's
  PostgreSQL operator insert and seed step, and production's people turned into facts.
