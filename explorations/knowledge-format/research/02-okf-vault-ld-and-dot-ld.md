---
type: Research
title: "Open Knowledge Format, Vault-LD and DOT-LD read from their specifications"
description: "What OKF 0.3, Vault-LD 0.5.0 and DOT-LD 1.0 each ask of a file and what their tools check, held against the four things the standard must give; twenty-five claims checked three times each against the specifications, the registries and the GitHub API on 2026-12-03."
from: explorations/knowledge-format
---

# Open Knowledge Format, Vault-LD and DOT-LD

Three formats, each read from its own specification and repository on 2026-12-03. A deep-research run took 110
claims from 22 sources and put the 25 that a decision would rest on to three sceptics each: all 25 stood, none was
refuted. I read the Vault-LD and OKF specifications again myself for the points marked "read twice". No tool of any
of the three was run. What the run did not reach (the other formats, and the TypeScript tooling) is
[report 03](03-the-rest-of-the-field.md).

## The short answer

None of the three gives the four things the standard must give
([decision](../decisions/2026-12-03-the-four-things-the-standard-must-give.md)). Two of the four are given by no
format read here: refusing a link whose target is of the wrong kind, and a question over the graph answered
in-process from TypeScript.

| Must give | OKF 0.3 | Vault-LD 0.5.0 | DOT-LD 1.0 |
| --- | --- | --- | --- |
| A shape per type | No, and a reader is forbidden to refuse | No: class and property notes, nothing checks an instance against them | No: a type is a shape and a colour |
| Typed links | No: deferred to a later version | Yes, in frontmatter only | A free-text label |
| A missing target refused | No: "Consumers MUST accept broken links" | A tool must flag it | Optional warning |
| A wrong-kind target refused | No | No | No |
| Terms with identifiers | No: a concept is its file path | Yes: an IRI per note, a SKOS concept is a note | A bare name |
| Questions over the graph | No: a stated non-goal | By export to Turtle, for an engine elsewhere | No |
| Tools | Python validator | Two Python scripts | A parser inside a VS Code extension |

## Open Knowledge Format

**It has moved and is at 0.3.** The specification now lives at
[open-knowledge-format/open-knowledge-format](https://github.com/open-knowledge-format/open-knowledge-format)
(created 2026-10-07; last change to `SPEC.md` 2026-11-18; 457 stars; no tag or release). The Google Cloud
repository this repository's skill was vendored from is deprecated by notice and frozen at 0.2. Our three bundles
declare 0.2 and our validator is the 0.2 one. Read twice.

**It asks for one thing, and 0.3 asks for less.** `type` is the only required key and its values are free
strings: "OKF does not register type values centrally. Consumers MUST accept unknown types" (§4.1). In 0.2 every
Markdown file needed a `type`; in 0.3 a file without one "is not a concept" and does not count against the bundle
(§3.2, §11). A reader must not reject an unknown key, an unknown type or a missing optional field (§11.2). Read
twice.

**A link has no kind and may be broken.** "A link asserts an untyped, directed relationship" (§2); what kind it is,
is said by the words near it. "Consumers MUST accept broken links" (§6.1). Typed relationships are deferred to a
later version: until then a producer uses links, path fields and extension keys (§12.2). The one relation 0.3
adds is `superseded_by`, a path on a deprecated concept (§5.4). Read twice.

**A document is its path.** The concept's identifier is its path in the bundle without `.md` (§2), so it changes
when the file moves; the format's answer to a move is to leave a stub at the old path that points at the new one.
A fixed taxonomy of types and any way to query are stated non-goals (§1). The words glossary, RDF, JSON-LD and
SPARQL do not occur in the specification.

**Stricter layers exist, outside the format.** `okflint` 0.5.1 (2026-10-23, one author, Python, Beta) lets a type
declare required and optional fields and allowed values in a YAML manifest, and fails on a missing one. It does not
check a field's kind (text, date) or a link's target type, and it targets 0.2. `okf-schema` 0.17.0 (2026-10-30,
Python) checks frontmatter against JSON Schema files, per the Grok lane; not verified here.

**What follows for us.** A check that refuses an unknown type or a broken link is stricter than OKF allows a reader
to be. That is permitted to a producer checking its own files: the rule binds whoever reads someone else's bundle.
So "OKF, strictly" is a local profile of our own, and any OKF reader still accepts our files. Staying on OKF costs
nothing and gives none of the four.

## Vault-LD

**What it is.** Version 0.5.0 of 2026-07-14, Apache-2.0, by The Knowledge Graph Guys; the repository was created on
2026-06-18 and has 255 stars. Each note's YAML frontmatter is read as YAML-LD through one shared `context.jsonld`
kept outside the notes, and becomes that note's triples. The Markdown body is prose and is never in the graph
(§5.3). The vault and a Turtle file are two faces of one graph, and either may be the source of truth. Read twice.

**Typed links, in frontmatter, as wiki links.** An edge is a frontmatter field whose value is a wiki link:
`requiresIngredient: "[[Chickpeas]]"`. The field's name, mapped by the context, is the kind of the link. A link to
a note that is missing, or that has no type, is dangling, and "a tool MUST flag it" (§4.4.1). Read twice. Two
costs here: a `[[wiki link]]` in frontmatter is not a link on GitHub or in WebStorm, and every relation now in a
body sentence would have to be written a second time in frontmatter to count.

**No shape per type.** A class and its properties are themselves notes (`owl:Class`, `owl:ObjectProperty` with a
`domain` and a `range`), but the ten conformance rules (§6) say nothing of which fields an instance must carry, and
nothing checks that a link's target is of the property's range. SHACL occurs twice in the specification, both
times as an example of something kept elsewhere; SPARQL does not occur.

**Identity is the file name.** A note's IRI is the governing `@base` plus the file name without `.md`: "never from
the folder path" (§4.5). A move keeps the identifier; a rename changes it unless the note declares an `id`, which
must be a full absolute IRI. Read twice. This repository has 794 file names for 937 documents
([report 01](01-the-documents-as-they-are.md)): the 47 `SPEC.md`, 47 `PLAN.md`, 14 `README.md` and 10 `BRIEF.md`
would collide, and each would need an `id` written in.

**A glossary term is a note.** A SKOS concept scheme and each concept are notes under `Vocabularies/<Scheme>/`,
with `broader` and `topConceptOf` in frontmatter; the folder says nothing about the hierarchy (§5.2).

**The tools are Python.** `scripts/vault_to_rdf.py` and `scripts/rdf_to_vault.py`, on `rdflib` and `PyYAML`. There
is no TypeScript library, no linter of its own and no query engine. The `main` branch has had no change since
2026-07-15; unreleased work sits in open pull requests and a branch of 2026-10-29. The specification contradicts
itself in two places (whether a note may carry its own `@context`; whether an instance's IRI comes from its path,
as the README still says), and its "lossless" round trip does not hold blank nodes or language-tagged text, by its
own ingest notes.

**It lifts an OKF bundle without touching a file.** Appendix B: add one `context.jsonld` at the root that reads
OKF's `type` as `@type` and gives the bundle a default vocabulary, and the untouched bundle "is already valid
linked data at coarse grain". Only frontmatter is lifted: body links stay
navigation. Read twice. No lift was run on a real bundle, and the appendix's "conforming" does not square with
§6, which asks that a type be a wiki link or a CURIE.

**What follows for us.** Vault-LD is a convention for where linked data sits in a Markdown file, with a young
specification and no tool we could use under the decision that a type is an Effect Schema and no Python is added
([decision](../decisions/2026-12-03-a-document-type-is-an-effect-schema.md)). What it offers to borrow is the
arrangement: frontmatter fields as the edges, one shared context generated outside the files, an identifier that
is not the path, and a term as a file. The shape check, the wrong-kind check and the query would all be ours.

## DOT-LD

Version 1.0 of March 2026, an AWS sample (27 stars, MIT-0, no release) by Adam Rendek, Ora Lassila and Adesoji
Adeshina. It is three things written in a document's body: a `::config` block, `[[Entity]]` mentions and
`::rel Source -> Target [label] ::` lines. It uses no frontmatter, no context and no identifiers; a type carries a
shape, a colour and a size; a label is free text; "undefined entities are still valid references" (4.4). The
specification says it does not cover translation to RDF or OWL, and no converter is shipped. Its only parser lives
inside a VS Code extension and makes a new node of any name it has not seen, so a misspelt target becomes a new
entity.

It is a way to draw a graph from a document, not a way to hold documents to a shape. It meets none of the four.

## What the other lanes add, not verified by the run

- YAML-LD 1.0 is a W3C Working Draft of 2026-11-29 on the Recommendation track, not a Recommendation (Grok lane,
  citing `w3.org/TR/yaml-ld-10/`); the Muse lane found only the 2023 Community Group report. Which is current is
  settled in report 03.
- Wazoo's Linked Markdown and an Elixir `markdown_ld` profile put JSON-LD in frontmatter the same way, so
  "plain Markdown, linked-data frontmatter, a context outside the file" is where several projects have landed
  (Muse lane).
- A November experiment by Andrea Splendiani, as summarised in a Connected Data post: on a small test, plain
  definitions did most of the work, axioms alone were not enough, and models under 32B used none of the added
  semantics (Grok lane, read on a mirror; the write-ups themselves were not opened).
- No first-hand report was found of a team that moved to OKF or to Vault-LD and had it break (Grok lane).

## Not verified

- No tool was run: not `okflint`, not OKF's validator at 0.3, not Vault-LD's export, ingest or OKF lift.
- What changes for our bundles between OKF 0.2 and 0.3, beyond the `type` rule (report 03).
- Whether a wiki link in frontmatter is shown as a link anywhere we read (GitHub, WebStorm): taken as no, not
  tried.
- Who uses Vault-LD beyond its own example vault.
