---
type: Research
title: "The rest of the field: agent formats, TypeScript content tools, conventions, the W3C standards and the RDF libraries"
description: "The candidates beyond OKF, Vault-LD and DOT-LD scored on the four things the standard must give, with what OKF 0.3 changes for our bundles, which published property fits each kind of link, and which RDF libraries run under bun; seven researchers, each checked by two sceptics, on 2026-12-03."
from: explorations/knowledge-format
---

# The rest of the field

The first run verified three formats ([report 02](02-okf-vault-ld-and-dot-ld.md)) and left the rest unread. A
second run put one researcher on each of seven topics and two sceptics on each report, one reading the sources
again and one checking every version and date against the registry or the GitHub API. Of 138 verdicts, 117 stood
as written, 20 were corrected and one could not be checked; none was refuted. The corrections are folded in below.
Where a tool was run, it says so.

## The answer in one table

"Wrong kind" is the test that separates them: a link whose target exists and is the wrong type of document.

| Candidate | Version, date | A shape per type | Typed links | Wrong kind refused | Term identifiers | Query from TypeScript |
| --- | --- | --- | --- | --- | --- | --- |
| lat.md (Vercel Labs) | 0.13.14, 2026-12-02 | no | partly | no | partly | partly |
| IWE | 0.37.0, 2026-12-01 | partly | no | no | partly | no (Rust binary) |
| Mosaix | 1.3.0, 2026-11-04 | partly | partly | no | partly | no |
| okf-schema | 0.19.0, 2026-11-26 | yes | partly | no | partly | no (Python) |
| okflint | 0.5.1, 2026-10-23 | yes | no | no | no | no |
| Astro content collections | 7.4.14, 2026-12-01 | partly | partly | partly | no | no |
| Velite | 0.4.0, 2026-06-17 | partly | no | no | no | partly |
| Content Collections | 0.15.5, 2026-12-02 | partly | no | no | no | partly |
| Fumadocs collections | 15.6.5, 2026-12-02 | partly | no | no | no | no |
| MADR | 4.0.0, 2024-09-17 | no | partly | no | n/a | no |
| log4brains | 1.1.0, 2024-12-17 | no | partly | no | n/a | partly |
| Backstage catalog | 1.57.4, 2026-11-27 | yes | yes | partly | partly | partly (needs its backend) |
| Dendron schemas | last commit 2025-06-01 | no | no | no | partly | no |
| Obsidian properties, Bases, Breadcrumbs | 2026-11-20 | no | partly | no | no | partly |
| MyST Markdown | 1.15.0, 2026-12-01 | no | no | no | partly | no |
| Sphinx glossary | 9.2.0, 2026-10-21 | no | partly | partly | partly | no |
| LinkML | 1.12.1, 2026-10-13 | yes | yes | partly | yes | no (Python) |
| SHACL over generated RDF | Recommendation 2017; 1.2 draft 2026-11-26 | yes | yes | yes | n/a | by library |
| Effect Schema, decoded in our own command | effect 4.2.0 | yes | yes | yes | yes | yes |

Nothing adoptable gives all four. Two rows do: SHACL over RDF we would generate, and our own Effect Schemas read
by our own command. Both are things we build, not things we install.

## Agent-knowledge formats

**lat.md** checks that wiki links, Markdown links and `// @lat:` comments in code resolve, and nothing else: no
document types, no link kinds, and a section's identifier is its heading text, so it breaks on a rename. Its
checker (`@lat.md/core` 0.1.6, TypeScript, MIT) was run in-process under bun and returned structured errors. The
one idea in it that we lack is the checked link from code back to a document.

**IWE** validates frontmatter with JSON Schema and queries frontmatter and graph walks in a YAML language, but a
schema binds to a path, not to a `type`, a link has no kind, a document is its path, and all of it runs only in a
Rust binary (the npm package starts the binary).

**Mosaix** gives a note a ULID `id` that survives a rename and is resolved before the path. Its typed relations
join named entities, not documents; its taxonomy is a flat list of tags with no identifier each; it asks for
unique titles across the vault (we have 47 `SPEC.md`); its checker is Python; it has one author and no user we
could find. The identifier is the one idea worth taking.

**okf-schema** is the nearest thing to our decisions: one JSON Schema per registered `type`, an unregistered type
failing in strict mode, and an annotation that marks a field as a link, its target checked for existence when
asked. It has no rule for the target's kind, and it is Python.

## What OKF 0.3 changes for our three bundles

1. Conformance loosens: a file with no frontmatter or no `type` no longer breaks a bundle (validators "SHOULD
   warn"). Refusing one becomes our rule, stricter than OKF.
2. A `status` outside the format's three now reads as "not stable", and a reader filtering to current knowledge
   drops the file. Every `active` goal would be dropped by a generic OKF reader.
3. A path field without a leading `/` now resolves from its file's folder. Our body links are all relative, so
   nothing changes; we have no `superseded_by`.
4. Extension keys are blessed: "Future OKF versions will not define keys that start with `x-`", and a producer
   names its own `x-<producer>-<name>`. A typed link field of ours would be conformant under that name, and no OKF
   reader would see it as an edge.
5. No 0.3 validator exists to vendor, and `Okf.check.ts` reads the literal words "OKF v0.2 conformant".

So staying on OKF means: our check is our own in any case, our typed fields would carry an `x-` prefix to stay
safe, and what OKF adds is that other tools can open the folder.

## TypeScript content tools

All four check a collection's fields with a schema, none reads a `type` or refuses an unknown one, and none has
term identifiers or a query. Astro's `reference()` is the only typed link: it refuses a reference to the wrong
collection, and since August 2026 logs a missing one without failing, but it works only inside an Astro site.
Content Collections and Fumadocs accept any Standard Schema, and Effect 4.2.0 has `Schema.toStandardSchemaV1`
(read from the installed source), so they could take our schemas, at the cost of a build pipeline and of Effect's
own account of what failed. Reading the frontmatter and decoding it with the schema in our own command is the
smaller thing and loses nothing.

## Established conventions

**The decision-record tools check nothing.** MADR's fields are optional and supersession is free text in `status`;
adr-tools and log4brains link a superseded record by editing the old file, which is what one fact to a file is
meant to avoid.

**Backstage is the clearest prior art for typed links.** Each relation field lists the kinds it accepts
(`spec.owner` takes a Group or a User) and has a named inverse (`ownedBy`, `ownerOf`), and a reference is
`kind:namespace/name`. It allows a dangling relation and its identifier breaks on a rename.

**LinkML** proves the pattern of one model generating everything (JSON Schema, SHACL, a JSON-LD context, OWL), with
an IRI per term. Its source is YAML and its validator Python; a third-party JavaScript binding exists and was not
tried.

## The W3C standards, as targets to generate

| Standard | Status | What it gives |
| --- | --- | --- |
| YAML-LD 1.0 | Working Draft, 2026-11-29; no JavaScript processor exists | A way to read YAML as JSON-LD; nothing about shape |
| JSON-LD 1.1 | Recommendation, 2020 (1.2 chartered for 2027) | A context that gives a field an IRI and says its value is a link |
| SHACL | Recommendation, 2017 (1.2 Core draft, 2026-11-26) | The only one that reports a missing field, an unknown type and a wrong-kind target |
| SKOS | Recommendation, 2009 | An identifier, labels, a definition and a broader concept for a term |

A published property exists for four of the six kinds of link we need, and two we would name ourselves:

| Our link | Published property |
| --- | --- |
| supersedes | `dcterms:replaces` (its definition says "superseded") |
| from, graduated from | `prov:wasDerivedFrom` |
| cites | `dcterms:references` |
| defines a term | `rdfs:isDefinedBy`, with `skos:definition` for the words |
| decides | none: ours to name |
| checked by | none: ours to name |

The ERP vocabulary's namespace is `https://example.org/inventory-import/ontology/`, a placeholder that can never
resolve. A persistent one (`w3id.org`) is free, public by name, and a commitment; nothing needs it while the
identifiers are generated.

## The RDF libraries, run under bun

| Library | Version | Under bun 1.4.5 | Already ours |
| --- | --- | --- | --- |
| N3.js | 2.13.12 | runs | yes, in `@inventory/ontology` (the parser) |
| Oxigraph (WASM, SPARQL 1.1) | 0.5.13 | runs | yes, for that package's tests |
| rdf-validate-shacl | 0.7.0 | runs; 33 packages | no |
| shacl-engine | 1.1.3 | Core runs; 387 packages, through Comunica | no (chosen by erp-ontology decision 26, not yet added) |
| Comunica | 5.5.1 | fails on import | no |
| jsonld.js | 9.0.0 | runs | no |

Both SHACL validators, run on a small graph, reported a missing field, an unknown type, a link to nothing and a
link to the wrong kind. Deterministic Turtle is already ours: the ontology package has its own writer, since no
library gives stable bytes.

Two things follow. If SHACL is wanted, `rdf-validate-shacl` is the lighter choice under bun, which reopens the
ERP packet's decision 26. And for the shape and link checks alone, SHACL is a second writing of what decoding with
the Effect Schema already refuses.

## What is worth taking, and from where

- From Vault-LD: frontmatter fields as the edges, one context generated outside the files, a term as a file.
- From Mosaix: an identifier in the file that is not the path and survives a rename and a move.
- From Backstage: each link field declares the kinds of document it accepts and the name of its inverse.
- From lat.md: a citation in code that the check resolves.
- From okf-schema: one schema per `type`, and an unknown type is a failure.
- From OKF 0.3: the envelope other tools open, and the `x-` prefix that keeps our fields safe in it.
- From the standards: `dcterms:replaces`, `prov:wasDerivedFrom`, `dcterms:references` and SKOS, as what our own
  fields mean when a graph is generated.

## Added by the Gemini lane, read by one reader only

The Antigravity lane (Gemini 4 Neon) came back after the two research runs above. What it found that they had not,
each read from the project's own repository or documentation by that lane alone; no second reader checked it, but
the two claims about this repository were checked here.

- **Google's own catalog types its links, on the server.** Knowledge Catalog (the product OKF came from) has Entry
  Link Types, generally available since 2026-11-30: a link type names the entry types allowed at its source and
  its target. Its command line (`@google-cloud/kcmd`, 0.2.5) writes an OKF 0.2 folder and keeps the links in a
  separate `_links.yaml`; the Markdown stays untyped. It needs a Google Cloud project. With Backstage, this is the
  second prior art for "a link field declares the kinds it may point at".
- **OpenKnowledge (Inkeep, 0.89.20)** checks frontmatter against JSON Schema by glob and finds dead links, and by
  design every rule is advisory in its editor; links have no kind; licence GPL-3.0-or-later. It could read JSON
  Schema we generate; it cannot be the law.
- **"GraphMD"** is two small dormant repositories of that name, neither usable.
- **remark plugins.** `remark-validate-links` (13.1.0) checks relative links and heading anchors against the files
  of the repository; the frontmatter validators (`remark-lint-frontmatter-schema` and two smaller ones) take JSON
  Schema only. None types a link or takes a Standard Schema.
- **Frontmatter libraries on Effect Schema.** `@foldkit/markdown` (0.15.1, Effect 4) is tied to its own UI stack;
  `effect-mdx` is Effect 3 and a year stale. None is a reason to stop writing the check ourselves.
- **Checked here:** the installed `effect` 4.2.0 exports `Schema.toStandardJSONSchemaV1` beside
  `Schema.toStandardSchemaV1` (`node_modules/effect/dist/Schema.d.ts`), so one document schema can also print the
  JSON Schema an editor reads for completion in frontmatter. `@beep/repo-cli` already depends on `yaml` 2.9.1,
  `ts-morph` and `oxc-parser`; a real YAML parse costs no new package.

## Not verified

- OpenKnowledge and GraphMD beyond what the first lanes said; neither offers a check.
- Whether Astro's logged missing reference fails a build.
- Whether `rdf-validate-shacl` ignores or rejects a shape that uses SHACL-SPARQL; it does not support it.
- The third-party LinkML binding for JavaScript, and any MADR linter in the ADR tools list.
- Whether okf-schema or okflint follow OKF 0.3.
