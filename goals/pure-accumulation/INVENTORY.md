---
type: Research
title: Traversal accumulator census
description: Coverage, baseline locators and module assignments for the repository-wide migration.
---

# Traversal accumulator census

At `584960253`, Git listed 3,425 tracked TypeScript and JavaScript files across all directories, including tests, configuration and scratchpad. The syntax scan read 3,204. Ownership exclusions cover generated output, vendored UI components and hooks, the four imported Beep foundation packages and third-party skill implementations. Non-JavaScript files cannot use the requested Effect modules directly.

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
