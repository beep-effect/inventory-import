---
type: History
title: The command for migrating document origins
description: The origin rules, their existing data, and the separate Markdown sweep.
---

Only a goal has an origin. It names its exploration in `from` and may name its predecessor in `carriedFrom`. A reference or note may name its subject in `about`. The folder supplies the packet for plans, histories, research reports and captures.

On the step-5 corpus, `bun run beep docs migrate-origins` previewed 351 changes across 410 origin fields. It removes 305 redundant fields, renames 42 subject links and splits four carried goals. The 59 goals already naming explorations keep their values. The 42 subjects lead to 29 explorations and 13 goals. The graph records goal origins and predecessor links as derivations (`prov:wasDerivedFrom`). No published property for the subject field is named in [the vocabulary survey](../../../explorations/knowledge-format/research/03-the-rest-of-the-field.md). All four carried goals belong to ideal-architecture under the [three-goal ruling](../../../explorations/knowledge-format/decisions/2026-12-03-a-carried-goal-names-ideal-architecture.md) and the [fourth-goal ruling](../../../explorations/knowledge-format/decisions/2026-12-03-alchemy-off-the-pin-names-ideal-architecture.md).

This command lands before the [separate sweep](../../../docs/standards/sweeps.md). While this history exists and the sweep history has yet to be written, the check admits only a resolvable old origin already held at the same path, type and value on main. `bun run beep docs migrate-origins --write` writes the sweep history after its last origin edit. Its presence makes the ordinary check strict on every file, including files already committed on main.

The defaults verdicts are the one hash-frozen reference. The [re-pin decision](../../../explorations/knowledge-format/decisions/2026-12-03-re-pin-the-origin-key-of-the-defaults-verdicts.md) permits the exact original bytes while the sweep is pending. Only the hash of the migrated file passes after the sweep.

An isolated copy of the step-5 corpus passed the public documents check before and after the sweep. The generated changes left 63 resolved goal origins, 42 resolved subject links and four resolved predecessor links. A second write changed zero documents. Committing a new History with a legacy origin on the post-sweep main baseline produced a refusal at its origin line. Tests also exercise a malformed document, a dangling document, conflicting subject fields, quoted values, CRLF and the pre- and post-sweep hashes of the defaults verdicts.
