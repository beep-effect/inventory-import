/**
 * The values of decisions' frontmatter written before the freeze that the check of `supersedes:` would refuse now,
 * each kept as it was: a decision is frozen once answered, so none is rewritten to pass. Each is held by its file, its
 * key and its exact value: the same key with any other value is checked as every value is, and a value this list does
 * not name is refused.
 *
 * **Details**
 *
 * One is left: a sentence under `supersedes:`, written before `supersedes:` was a list of identifiers. A decision that
 * says `state: superseded` is never named here: its successor's `supersedes:` names it and `decisions supersede` marks
 * it, as every superseded decision is. Adding a value is the owner's decision.
 *
 * @packageDocumentation
 */

import { LegacyValue } from "./Decisions.schema.ts"

/**
 * The values written before the freeze, kept as they were.
 *
 * @category constants
 */
export const legacyValues: ReadonlyArray<LegacyValue> = [
  LegacyValue.make({
    file: "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md",
    key: "supersedes",
    value: "The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md",
    written: "2026-11-29",
    why: "a sentence naming a part of another decision, written before supersedes: was a list of identifiers"
  })
]
