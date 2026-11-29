/**
 * A decision as one file (`decisions/<date>-<slug>.md`), the logs frozen in its favour, and what `docs check`,
 * `decisions list` and `decisions move` say of them (goals/merge-conflicts, step 1).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Decisions/Decisions.schema")

const fileKey = S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" }))

/**
 * Where a decision stands: asked and not answered, answered, or replaced by a later one.
 *
 * @category schemas
 */
export const DecisionState = LiteralKit(["open", "answered", "superseded"]).pipe(
  $I.annoteSchema("DecisionState", { description: "Open, answered, or superseded by a later decision" })
)

/**
 * The decoded value of `DecisionState`.
 *
 * @category models
 */
export type DecisionState = typeof DecisionState.Type

/**
 * `DecisionState` as it is written.
 *
 * @category models
 */
export declare namespace DecisionState {
  export type Encoded = "open" | "answered" | "superseded"
}

/**
 * What a decision's frontmatter says of it.
 *
 * @category schemas
 */
export class Decision extends S.Class<Decision, { readonly brand: unique symbol }>($I`Decision`)(
  {
    file: fileKey,
    title: S.String.pipe(S.annotateKey({ description: "The decision in one line" })),
    date: S.String.pipe(S.annotateKey({ description: "The day it was asked, as YYYY-MM-DD" })),
    state: DecisionState.pipe(S.annotateKey({ description: "Where it stands" }))
  },
  $I.annote("Decision", { description: "One decision file: its title, date and state" })
) {}

/**
 * `Decision` as it is written.
 *
 * @category models
 */
export declare namespace Decision {
  export interface Encoded {
    readonly file: string
    readonly title: string
    readonly date: string
    readonly state: "open" | "answered" | "superseded"
  }
}

/**
 * What `docs check` finds of the decisions: a frozen log changed or gone, a new log, a decision file misnamed or
 * without its frontmatter, or all of it held.
 *
 * @category schemas
 */
export const DecisionsFinding = S.TaggedUnion({
  FrozenChanged: { file: fileKey },
  FrozenMissing: { file: fileKey },
  NewLog: { file: fileKey },
  Misnamed: { file: fileKey },
  Unreadable: {
    file: fileKey,
    field: S.String.pipe(S.annotateKey({ description: "The frontmatter field that is missing or wrong" }))
  },
  Held: {
    frozen: S.Int.pipe(S.annotateKey({ description: "How many frozen logs are as they were frozen" })),
    decisions: S.Int.pipe(S.annotateKey({ description: "How many decision files there are" }))
  }
}).pipe($I.annoteSchema("DecisionsFinding", { description: "What docs check finds of the decisions and the logs" }))

/**
 * The decoded value of `DecisionsFinding`.
 *
 * @category models
 */
export type DecisionsFinding = typeof DecisionsFinding.Type

/**
 * `DecisionsFinding` as it is written.
 *
 * @category models
 */
export declare namespace DecisionsFinding {
  export type Encoded =
    | { readonly _tag: "FrozenChanged"; readonly file: string }
    | { readonly _tag: "FrozenMissing"; readonly file: string }
    | { readonly _tag: "NewLog"; readonly file: string }
    | { readonly _tag: "Misnamed"; readonly file: string }
    | { readonly _tag: "Unreadable"; readonly file: string; readonly field: string }
    | { readonly _tag: "Held"; readonly frozen: number; readonly decisions: number }
}

/**
 * What `decisions move` did with one frozen log: an entry moved to a file, a change it cannot move, or the log put
 * back as its base has it.
 *
 * @category schemas
 */
export const MoveFinding = S.TaggedUnion({
  Moved: {
    from: fileKey,
    to: S.String.pipe(S.annotateKey({ description: "The decision file written, from the repository's root" }))
  },
  Unmovable: {
    file: fileKey,
    text: S.String.pipe(S.annotateKey({ description: "The first changed line that is not a whole added entry" }))
  },
  Restored: { file: fileKey },
  Nothing: {}
}).pipe($I.annoteSchema("MoveFinding", { description: "What decisions move did with one frozen log" }))

/**
 * The decoded value of `MoveFinding`.
 *
 * @category models
 */
export type MoveFinding = typeof MoveFinding.Type

/**
 * `MoveFinding` as it is written.
 *
 * @category models
 */
export declare namespace MoveFinding {
  export type Encoded =
    | { readonly _tag: "Moved"; readonly from: string; readonly to: string }
    | { readonly _tag: "Unmovable"; readonly file: string; readonly text: string }
    | { readonly _tag: "Restored"; readonly file: string }
    | { readonly _tag: "Nothing" }
}

/**
 * Each frozen log by its path from the root, with the SHA-256 of its bytes: what `frozen.json` holds.
 *
 * @category schemas
 */
export const Frozen = S.Record(S.String, S.String).pipe(
  $I.annoteSchema("Frozen", { description: "Each frozen log with the SHA-256 of its bytes" })
)

/**
 * The decoded value of `Frozen`.
 *
 * @category models
 */
export type Frozen = typeof Frozen.Type

/**
 * `Frozen` as it is written.
 *
 * @category models
 */
export declare namespace Frozen {
  export type Encoded = { readonly [file: string]: string }
}
