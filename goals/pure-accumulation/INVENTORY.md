---
type: Research
title: Traversal accumulator census
description: Coverage, baseline locators and module assignments for the repository-wide migration.
---

# Traversal accumulator census

At `584960253`, Git listed 3,425 tracked TypeScript and JavaScript files across all directories, including tests, configuration and scratchpad. The syntax scan read 3,204. Ownership exclusions cover generated output, vendored UI components and hooks, the three packages marked by vendor.json and the identity package initially excluded by the traits configuration and third-party skill implementations. Non-JavaScript files cannot use the requested Effect modules directly.

The baseline contains 855 seed/write candidates and 1,692 additional write candidates. Counts are syntax matches before adjudication. The scan unwraps type assertions, checks empty literals, constructors, nested fields and recognized empty factories, then pairs writes by scope and name. The second list exposes indirect writes, including aliases and callback receivers. It deliberately overcounts shadowed names, services with a method named set, and index arithmetic. The reviewers also inspect enclosing traversals, aliases and reducer seeds, which can escape a syntactic pairing. Each file has one editor. The module assignment determines who researches a module, while the operation determines which API to use at each site.

- [Record](inventory/Record.md) — 28 files.
- [Array](inventory/Array.md) — 28 files.
- [Iterable](inventory/Iterable.md) — 27 files.
- [Tuple](inventory/Tuple.md) — 27 files.
- [Struct](inventory/Struct.md) — 26 files.
- [Option](inventory/Option.md) — 25 files.
- [Combiner](inventory/Combiner.md) — 27 files.
- [Filter](inventory/Filter.md) — 27 files.
- [Graph](inventory/Graph.md) — 28 files.
- [HashMap](inventory/HashMap.md) — 28 files.
- [HashSet](inventory/HashSet.md) — 28 files.
- [JsonPatch](inventory/JsonPatch.md) — 29 files.
- [JsonPointer](inventory/JsonPointer.md) — 28 files.
- [Match](inventory/Match.md) — 27 files.
- [Number](inventory/Number.md) — 28 files.
- [PathFilter](inventory/PathFilter.md) — 28 files.
- [Predicate](inventory/Predicate.md) — 28 files.
- [Reducer](inventory/Reducer.md) — 18 files.
- [Take](inventory/Take.md) — 28 files.
- [TextDiff](inventory/TextDiff.md) — 27 files.
- [Trie](inventory/Trie.md) — 28 files.


## Reconciliation beyond the initial seed scan

The identity package and the authored ontology generator also received a source review. The identity test's zero-valued getter counter observes independent reads. The generator has no empty-seeded result writes. The ontology validation program in the skill registry is copied from beep-effect; its upstream-owned Python compatibility runtime is outside this repository's edits.

A second pass looked for writes inside seeded reducers and for empty values passed to helper functions in files outside the initial table. It surfaced the facet spelling test and the shared witness-page builder. The [Trie review](inventory/Trie.md) includes the facet helper and test. The Codex and T3 parsers now supply ordered page and failure collections to WitnessPages. A rollout with an invalid record still contributes both evidence and its unread diagnostic. The remaining escaped values include local storage test doubles, request recorders and test assertions. A loop review also found the translation CLI's RDF store. It now constructs the store once from the two sequentially parsed documents.

During integration, main removed the old KeptRows, TabRows and draft-world test helpers. The merge keeps those upstream removals. The bootstrap scan of the 112 new or modified JavaScript and TypeScript files at `481594816` identified 26 direct candidates and 82 indirect writes. Repeated test requests, recorder arrays, fake storage, provider close handlers and click handlers are independent calls. The auth status, draft/runtime and vendor-sync traversal sites already have module inventories. The [Take integration](inventory/Take.md) closes the four additional builders in review, model inputs and tag analysis.
