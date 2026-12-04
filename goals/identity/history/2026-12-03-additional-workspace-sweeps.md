---
type: History
title: Identity checks across the remaining independent workspaces
description: The model, driver and infrastructure sweeps pass their package checks after the composer move.
date: 2026-12-03
---

The access contract, domain and host, the agent record model, ingest driver and tool, and the Better Auth,
D1, DuckDB and OpenRouter drivers ran their package checks. So did taxonomy, browser, CSV, vocabulary,
XLSX, CLI help, locale, observability, infra, kernel, ontology and usage contract.

Vocabulary's pointer and RDF modules now import their own `Vocab.ts` by relative path. The RDF module's
old provenance entry was removed because the reference it covered is gone. The taxonomy `TermKind`
and the rules module's `RulesTermKind` have distinct names. Agent ingest's `QuietWatch` and
`WriterTokens` service keys use their class names, and the locale schema uses `Issue`.

The agent record generation table, default CSV and XLSX codecs, and XLSX raw format cases now declare
their decoded and encoded types. Access web's organization field and the UI grid and table kits received
the same declarations as part of the app and browser sweep. The type declarations describe the existing
wire values.

Each of the 22 workspaces passed its `check`, `lint` and default `test` script. The test runs counted
2,183 passes and three skips across taxonomy, DuckDB and browser. The repository's imports, provenance
and schema-types laws passed. The identity law reported no finding within these workspaces.
