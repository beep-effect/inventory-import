---
type: Decision
title: "Keep PGlite in a browser driver and import tables in a catalog-local package"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Use a browser-safe PGlite driver and a catalog-local package for import tables and queries. Give those packages narrow permissions, keep SQL out of screens and domain rules, and test the import boundaries."
  - "Keep the PGlite driver and import tables together in one catalog-local package. This reduces initial package work but makes the runtime harder to reuse for the next feature."
  - "Allow Drizzle in the catalog web package’s worker modules only. This avoids a new package but needs file-level controls to prevent database code from reaching screens."
recommended: "Use a browser-safe PGlite driver and a catalog-local package for import tables and queries. Give those packages narrow permissions, keep SQL out of screens and domain rules, and test the import boundaries."
answer: "Use a browser-safe PGlite driver and a catalog-local package for import tables and queries. Give those packages narrow permissions, keep SQL out of screens and domain rules, and test the import boundaries."
decides: explorations/local-first-import
---

# Keep PGlite in a browser driver and import tables in a catalog-local package

## Question

The repository currently bars Drizzle from browser code, and the existing D1 host contains server-only dependencies. Where should the new browser database code live?

## Answer

Benjamin chose a browser-safe PGlite driver and a catalog-local package for import tables and queries. Permit only the runtime entry points those packages need. Keep SQL out of screens and domain rules. The agent recommended the same.

## Rationale

The [existing Drizzle rule](2026-12-03-a-law-keeps-drizzle-out-of-contract-domain-kernel-and-web.md) protects screens and pure code from server dependencies. A driver owns the engine and scoped client. The catalog owns its records and queries. One combined package couples the next feature to import tables. An exception anywhere inside catalog web would place the database and screens behind the same dependency boundary.

This is the target for the [local-first import](../../local-first-import/README.md). Implement it with the package generator, dependency checks and negative fixtures in the same change as the first packages. The worker owns the [single transaction path](../../local-first-import/decisions/2026-12-21-local-writers.md). Browser code must never import a server host, D1 tables, Drizzle Kit or a Node migration loader. Keep today’s [table standard](../../../docs/standards/tables.md) and checks in force until that change. The standard, map and laws must describe the precise permitted paths when they ship.

## Reverse

Replace the package decision, move its callers and migration ownership and prove the browser still excludes all server dependencies. Remove each permission with its last consumer.
