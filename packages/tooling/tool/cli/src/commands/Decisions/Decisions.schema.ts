/**
 * A decision as one file (`decisions/<date>-<slug>.md`), the logs frozen in its favour, and what `docs check`,
 * `decisions list` and `decisions move` say of them (goals/merge-conflicts, step 1).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { DocumentDay, DocumentText, TextOrList, choicesSaid } from "../Docs/FrontmatterValue.schema.ts"
import { GovernsLine } from "../Laws/Comments.schema.ts"

const $I = $RepoCliId.create("commands/Decisions/Decisions.schema")

const fileKey = S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" }))

/**
 * The file name of a log: a packet's decisions, and a goal's field verdicts.
 *
 * @category schemas
 */
export const LogName = LiteralKit(["DECISIONS.md", "VERDICTS.md"]).pipe(
  $I.annoteSchema("LogName", { description: "The file name of a frozen log: decisions or field verdicts" })
)

/** The decoded value of `LogName`. */
export type LogName = typeof LogName.Type

/** The encoded value of `LogName`, written out. */
export declare namespace LogName {
  export type Encoded = "DECISIONS.md" | "VERDICTS.md"
}

/**
 * A packet's folder as a person names it on the command line, its closing slashes dropped:
 * `explorations/merge-conflicts/` reads as `explorations/merge-conflicts`.
 *
 * @category schemas
 */
export const PacketFolder = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform(Str.replace(/\/+$/, "")),
    encode: SchemaGetter.passthrough()
  }),
  $I.annoteSchema("PacketFolder", { description: "A packet's folder, without a closing slash" })
)

/** The decoded value of `PacketFolder`. */
export type PacketFolder = typeof PacketFolder.Type

/** The encoded value of `PacketFolder`, written out. */
export declare namespace PacketFolder {
  export type Encoded = string
}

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
 * The frontmatter of a document of the type `Decision`: what every decision file carries (`title`, `date`, `state`)
 * and what some carry (`reversal`, `supersedes` and `superseded_by`, each a sentence or a list whose pointers another
 * check reads, and `governs`, the list the decision-pointers law reads). It is the
 * `Decision` member of the union of document types, and `Decision` below takes its fields from it.
 *
 * @category schemas
 */
export class DecisionFrontmatter extends S.Opaque<DecisionFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Decision"),
    title: DocumentText.pipe(S.annotateKey({ description: "The decision in one line" })),
    date: DocumentDay.pipe(S.annotateKey({ description: "The day it was asked, written YYYY-MM-DD" })),
    state: DecisionState.pipe(
      S.annotate({ expected: choicesSaid(DecisionState.literals) }),
      S.annotateKey({ description: "Where it stands: open, answered or superseded" })
    ),
    reversal: DocumentText.pipe(
      S.annotateKey({ description: "How it is undone, when the file says so in its frontmatter" }),
      S.OptionFromOptionalKey
    ),
    supersedes: TextOrList.pipe(
      S.annotateKey({ description: "The decisions, or parts of them, it replaces: a list of pointers, or a sentence" }),
      S.OptionFromOptionalKey
    ),
    superseded_by: TextOrList.pipe(
      S.annotateKey({
        description: "The decisions that replace it, or a part of it: a list of pointers, or a sentence"
      }),
      S.OptionFromOptionalKey
    ),
    governs: S.Array(
      GovernsLine.pipe(S.annotateKey({ description: "A file, or a file and a declaration in it" }))
    ).pipe(
      S.annotate({ expected: "a list of files from the repository's root, each maybe with #declaration" }),
      S.annotateKey({ description: "What it governs, which a `decision:` pointer in a comment may name" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annoteSchema("DecisionFrontmatter", { description: "The frontmatter of a decision file" }))
) {}

/** The encoded value of `DecisionFrontmatter`, written out. */
export declare namespace DecisionFrontmatter {
  export interface Encoded {
    readonly type: "Decision"
    readonly title: string
    readonly date: string
    readonly state: DecisionState.Encoded
    readonly reversal?: string
    readonly supersedes?: TextOrList.Encoded
    readonly superseded_by?: TextOrList.Encoded
    readonly governs?: ReadonlyArray<GovernsLine.Encoded>
  }
}

/**
 * What a decision's frontmatter says of it, for `decisions list`: its file, and its title, date and state as
 * `DecisionFrontmatter` reads them.
 *
 * @category schemas
 */
export class Decision extends S.Class<Decision, { readonly brand: unique symbol }>($I`Decision`)(
  {
    file: fileKey,
    title: DecisionFrontmatter.fields.title,
    date: DecisionFrontmatter.fields.date,
    state: DecisionFrontmatter.fields.state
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

/**
 * A file of a `decisions/` folder, from the root: any Markdown file there but its `index.md`, which Open Knowledge
 * Format reserves for the folder's index and which is no decision.
 *
 * @example S.is(DecisionFile)("goals/x/decisions/2026-12-01-a.md") // true
 * @example S.is(DecisionFile)("decisions/index.md") // false
 * @category schemas
 */
export const DecisionFile = S.String.check(
  S.isPattern(/(^|\/)decisions\/(?!index\.md$)[^/]+\.md$/, {
    expected: "a file of a decisions/ folder, not its index.md"
  })
).pipe($I.annoteSchema("DecisionFile", { description: "A decision's file of a `decisions/` folder, from the root" }))

/** The decoded value of `DecisionFile`. */
export type DecisionFile = typeof DecisionFile.Type

/** The encoded value of `DecisionFile`, written out. */
export declare namespace DecisionFile {
  export type Encoded = string
}

/**
 * A decision file's name: `<date>-<slug>.md`.
 *
 * @example S.is(DecisionFileName)("2026-12-01-a-choice.md") // true
 * @example S.is(DecisionFileName)("choice.md") // false
 * @category schemas
 */
export const DecisionFileName = S.String.check(
  S.isPattern(/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.md$/, { expected: "a name of the form <date>-<slug>.md" })
).pipe($I.annoteSchema("DecisionFileName", { description: "A decision file's name: `<date>-<slug>.md`" }))

/** The decoded value of `DecisionFileName`. */
export type DecisionFileName = typeof DecisionFileName.Type

/** The encoded value of `DecisionFileName`, written out. */
export declare namespace DecisionFileName {
  export type Encoded = string
}
