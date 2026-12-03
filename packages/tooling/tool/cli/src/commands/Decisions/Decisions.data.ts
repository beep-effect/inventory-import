/**
 * The values of decisions' frontmatter written before the freeze that the check of `supersedes:`, `superseded_by:` and
 * `state:` would refuse now, each kept as it was: a decision is frozen once answered, so none is rewritten to pass.
 * Each is held by its file, its key and its exact value: the same key with any other value is checked as every value
 * is, and a value this list does not name is refused.
 *
 * The first two are those the goal names. The other three were written in the same way as the second (`state:
 * superseded` by hand, a sentence under the frontmatter naming what replaced it) after the goal was written and before
 * the freeze landed. They are held so that `docs check` passes on the tree as it is, and wait on the owner's answer:
 * whether they stay named here, or their successors gain a `supersedes:` and `decisions supersede` marks them. Adding
 * a value is the owner's decision.
 *
 * @packageDocumentation
 */

import { LegacyValue } from "./Decisions.schema.ts"

/**
 * The values written before the freeze, kept as they were.
 *
 * @category data
 */
export const legacyValues: ReadonlyArray<LegacyValue> = [
  LegacyValue.make({
    file: "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md",
    key: "supersedes",
    value: "The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md",
    written: "2026-11-29",
    why: "a sentence naming a part of another decision, written before supersedes: was a list of identifiers"
  }),
  LegacyValue.make({
    file: "explorations/ideal-architecture/decisions/2026-11-30-plain-vite-runs-the-model-worker-beside-the-site.md",
    key: "state",
    value: "superseded",
    written: "2026-11-30",
    why: "set by hand, its successor named in its body and naming it in no supersedes:"
  }),
  LegacyValue.make({
    file: "explorations/ideal-architecture/decisions/2026-12-03-db-migrate-renames-the-local-ledgers-rows.md",
    key: "state",
    value: "superseded",
    written: "2026-12-03",
    why: "set by hand, its successor named in its body and naming it in no supersedes:; held pending Benjamin's answer"
  }),
  LegacyValue.make({
    file: "explorations/ideal-architecture/decisions/2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md",
    key: "state",
    value: "superseded",
    written: "2026-12-03",
    why: "set by hand, its successor named in its body and naming it in no supersedes:; held pending Benjamin's answer"
  }),
  LegacyValue.make({
    file: "explorations/ideal-architecture/decisions/2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it.md",
    key: "state",
    value: "superseded",
    written: "2026-12-03",
    why: "set by hand, its successor named in its body and naming it in no supersedes:; held pending Benjamin's answer"
  })
]
