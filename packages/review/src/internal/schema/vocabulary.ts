/**
 * The finite sets of words the review's shapes are tagged by: a problem's tone, how a column was matched and sized,
 * who prepared a fix and how sure they are, what a press does, where a row stands and what made it ready.
 * The review package's own: `ReviewRegion.schema.ts` hands each on under its own path.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../identity.ts"

const $I = $ReviewId.create("ReviewRegion")

const RuleFixMode = LiteralKit(["propose", "apply"]).pipe(
  $I.annoteSchema("RuleFixMode", { description: "Whether rule fixes arrive as proposals or in force" })
)

/** Whether rule fixes wait for acceptance or arrive in force. */
export type RuleFixMode = typeof RuleFixMode.Type

/** The review's two ways of presenting rule fixes. */
export const ruleFixModes = RuleFixMode.Enum

/** Amber for a choice only the person can make, red for a value that cannot be imported as it is. */
export const ProblemTone = LiteralKit(["decision", "blocker"]).pipe(
  $I.annoteSchema("ProblemTone", {
    description: "Amber for a choice only the person can make, red for a value that cannot be imported as it is."
  })
)

/** The decoded value of `ProblemTone`. */
export type ProblemTone = typeof ProblemTone.Type
/** The encoded value of `ProblemTone`, written out. */
export declare namespace ProblemTone {
  export type Encoded = "decision" | "blocker"
}

/** The two ways a column of ours stands against the file: found in it, or not. */
export const ColumnMatchState = LiteralKit(["matched", "unmatched"]).pipe(
  $I.annoteSchema("ColumnMatchState", { description: "Whether a column of ours was found in the file" })
)

/** The decoded value of `ColumnMatchState`. */
export type ColumnMatchState = typeof ColumnMatchState.Type
/** The encoded value of `ColumnMatchState`, written out. */
export declare namespace ColumnMatchState {
  export type Encoded = "matched" | "unmatched"
}

/** Who found a matched column: the heading's name, or a model. */
export const ColumnMatchSource = LiteralKit(["name", "model"]).pipe(
  $I.annoteSchema("ColumnMatchSource", { description: "What matched a column: the heading's name, or a model" })
)

/** The decoded value of `ColumnMatchSource`. */
export type ColumnMatchSource = typeof ColumnMatchSource.Type
/** The encoded value of `ColumnMatchSource`, written out. */
export declare namespace ColumnMatchSource {
  export type Encoded = "name" | "model"
}

/**
 * How a column takes its width. `fit`: as wide as its longest value and its header, measured from the loaded rows,
 * and never cut (a code, a unit, a price, a short choice, a proposed old → new value). `fill`: shares the room the
 * `fit` columns leave and ends in an ellipsis, the whole text one hover or tap away (a name, a reason, a description).
 */
export const ColumnSize = LiteralKit(["fit", "fill"]).pipe(
  $I.annoteSchema("ColumnSize", {
    description: "fit: as wide as its longest value, never cut. fill: shares the room left and ends in an ellipsis."
  })
)

/** The decoded value of `ColumnSize`. */
export type ColumnSize = typeof ColumnSize.Type
/** The encoded value of `ColumnSize`, written out. */
export declare namespace ColumnSize {
  export type Encoded = "fit" | "fill"
}

/** Who prepared a fix: a fixed rule or a model. */
export const FixSource = LiteralKit(["rule", "model"]).pipe(
  $I.annoteSchema("FixSource", { description: "Who prepared a fix: a fixed rule or a model." })
)

/** The decoded value of `FixSource`. */
export type FixSource = typeof FixSource.Type
/** The encoded value of `FixSource`, written out. */
export declare namespace FixSource {
  export type Encoded = "rule" | "model"
}

/** A fix's source as the screen says it: `unknown` when the caller did not name one. */
export const MarkSource = LiteralKit([...FixSource.literals, "unknown"]).pipe(
  $I.annoteSchema("MarkSource", {
    description: "A fix's source as the screen says it: `unknown` when the caller did not name one."
  })
)

/** The decoded value of `MarkSource`. */
export type MarkSource = typeof MarkSource.Type
/** The encoded value of `MarkSource`, written out. */
export declare namespace MarkSource {
  export type Encoded = "rule" | "model" | "unknown"
}

/** How sure a fix's source is, in a word, never a percentage. */
export const Confidence = LiteralKit(["high", "medium", "low"]).pipe(
  $I.annoteSchema("Confidence", { description: "How sure a fix's source is, in a word, never a percentage." })
)

/** The decoded value of `Confidence`. */
export type Confidence = typeof Confidence.Type
/** The encoded value of `Confidence`, written out. */
export declare namespace Confidence {
  export type Encoded = "high" | "medium" | "low"
}

/** The six things one press can do to one row. */
export const PatchKind = LiteralKit(["accept", "edit", "leaveOut", "keep", "putBack", "revert"]).pipe(
  $I.annoteSchema("PatchKind", { description: "What one press can do to one row" })
)

/** The decoded value of `PatchKind`. */
export type PatchKind = typeof PatchKind.Type
/** The encoded value of `PatchKind`, written out. */
export declare namespace PatchKind {
  export type Encoded = "accept" | "edit" | "leaveOut" | "keep" | "putBack" | "revert"
}

/** A press is handed on as one row's decision, or as one act on a group of rows. */
export const ActType = LiteralKit(["row", "group"]).pipe(
  $I.annoteSchema("ActType", { description: "Whether a press is handed on as one row's decision or as a group's" })
)

/** The decoded value of `ActType`. */
export type ActType = typeof ActType.Type
/** The encoded value of `ActType`, written out. */
export declare namespace ActType {
  export type Encoded = "row" | "group"
}

/** `cannot`: the row's problem is of a kind nothing on this screen can settle (`ProblemKind.fixable: false`). */
export const RowStatus = LiteralKit(["needs", "cannot", "ready", "out", "stored"]).pipe(
  $I.annoteSchema("RowStatus", {
    description: "Where a row stands: it needs the person, cannot be fixed here, is ready, left out or already stored."
  })
)

/** The decoded value of `RowStatus`. */
export type RowStatus = typeof RowStatus.Type
/** The encoded value of `RowStatus`, written out. */
export declare namespace RowStatus {
  export type Encoded = "needs" | "cannot" | "ready" | "out" | "stored"
}

/**
 * How a value in force came to be there: the person typed or picked it, the person accepted a fix, or a rule put a
 * fix in force by itself.
 */
export const AppliedHowKind = LiteralKit(["typed", "accepted", "ruled"]).pipe(
  $I.annoteSchema("AppliedHowKind", {
    description: "How a value in force came there: typed by the person, a fix they accepted, or a rule's own fix"
  })
)

/** The decoded value of `AppliedHowKind`. */
export type AppliedHowKind = typeof AppliedHowKind.Type
/** The encoded value of `AppliedHowKind`, written out. */
export declare namespace AppliedHowKind {
  export type Encoded = "typed" | "accepted" | "ruled"
}

/**
 * How a group of fixes is named in its heading and on its button: by the one value its rows end in, by the caller's
 * label for the change, or, when its rows end in different values and no label was given, by no value at all.
 */
export const GroupHeadingKind = LiteralKit(["value", "labelled", "mixed"]).pipe(
  $I.annoteSchema("GroupHeadingKind", {
    description:
      "A group named by its one value, by the caller's label, or by none when its rows end in different values"
  })
)

/** The decoded value of `GroupHeadingKind`. */
export type GroupHeadingKind = typeof GroupHeadingKind.Type
/** The encoded value of `GroupHeadingKind`, written out. */
export declare namespace GroupHeadingKind {
  export type Encoded = "value" | "labelled" | "mixed"
}

/**
 * What the caller says of a row before the person decides anything: nothing is wrong, it has a problem, the caller's
 * rule left it out, or its record is already stored.
 */
export const RowStandingKind = LiteralKit(["open", "problem", "leftOut", "stored"]).pipe(
  $I.annoteSchema("RowStandingKind", {
    description: "A row as the caller hands it in: nothing wrong, a problem, left out by its rule, or already stored"
  })
)

/** The decoded value of `RowStandingKind`. */
export type RowStandingKind = typeof RowStandingKind.Type
/** The encoded value of `RowStandingKind`, written out. */
export declare namespace RowStandingKind {
  export type Encoded = "open" | "problem" | "leftOut" | "stored"
}

/**
 * What would settle a problem: a fix to accept, a pick between equal choices, a value to type, or nothing on this
 * screen (the person leaves the row out).
 */
export const AnswerKind = LiteralKit(["fix", "pick", "type", "none"]).pipe(
  $I.annoteSchema("AnswerKind", {
    description: "What settles a problem: a fix to accept, a pick between choices, a value to type, or none"
  })
)

/** The decoded value of `AnswerKind`. */
export type AnswerKind = typeof AnswerKind.Type
/** The encoded value of `AnswerKind`, written out. */
export declare namespace AnswerKind {
  export type Encoded = "fix" | "pick" | "type" | "none"
}

/** The two ways a cell differs from the file: a change that waits, or one in force. */
export const CellMarkState = LiteralKit(["proposed", "applied"]).pipe(
  $I.annoteSchema("CellMarkState", { description: "A change that waits for the person, or one in force" })
)

/** The decoded value of `CellMarkState`. */
export type CellMarkState = typeof CellMarkState.Type
/** The encoded value of `CellMarkState`, written out. */
export declare namespace CellMarkState {
  export type Encoded = "proposed" | "applied"
}

/** Why a ready row is ready, when something happened to it: the rules fixed it, or the person decided. */
export const Decided = LiteralKit(["auto", "accepted", "kept", "edited"]).pipe(
  $I.annoteSchema("Decided", { description: "What made a ready row ready: the rules, or the person's own answer" })
)

/** The decoded value of `Decided`. */
export type Decided = typeof Decided.Type
/** The encoded value of `Decided`, written out. */
export declare namespace Decided {
  export type Encoded = "auto" | "accepted" | "kept" | "edited"
}

/** The four lines a table or a phone queue is made of. */
export const EntryType = LiteralKit(["kind", "group", "rest", "row"]).pipe(
  $I.annoteSchema("EntryType", { description: "A kind's heading, a group of fixes, the end of the groups, or a row" })
)

/** The decoded value of `EntryType`. */
export type EntryType = typeof EntryType.Type
/** The encoded value of `EntryType`, written out. */
export declare namespace EntryType {
  export type Encoded = "kind" | "group" | "rest" | "row"
}

/** The views of the rows a person can pick: each status, the rows the rules fixed, and all of them. */
export const FilterId = LiteralKit([...RowStatus.literals, "auto", "all"]).pipe(
  $I.annoteSchema("FilterId", { description: "A view of the rows: a status, the rows the rules fixed, or all" })
)

/** The decoded value of `FilterId`. */
export type FilterId = typeof FilterId.Type
/** The encoded value of `FilterId`, written out. */
export declare namespace FilterId {
  export type Encoded = "needs" | "cannot" | "ready" | "out" | "stored" | "auto" | "all"
}

/** Where an imported value came from: a fix's source, or the person. */
export const ChangeSource = LiteralKit([...MarkSource.literals, "person"]).pipe(
  $I.annoteSchema("ChangeSource", { description: "Where an imported value came from: a fix's source, or the person" })
)

/** The decoded value of `ChangeSource`. */
export type ChangeSource = typeof ChangeSource.Type
/** The encoded value of `ChangeSource`, written out. */
export declare namespace ChangeSource {
  export type Encoded = "rule" | "model" | "unknown" | "person"
}

/** Who put a changed value in force: the person, or a rule by itself. */
export const ChangeDecider = LiteralKit(["person", "rule"]).pipe(
  $I.annoteSchema("ChangeDecider", { description: "Who put a changed value in force: the person, or a rule" })
)

/** The decoded value of `ChangeDecider`. */
export type ChangeDecider = typeof ChangeDecider.Type
/** The encoded value of `ChangeDecider`, written out. */
export declare namespace ChangeDecider {
  export type Encoded = "person" | "rule"
}

/** How a changed value came into force. */
export const ChangeHow = LiteralKit(["accepted a proposal", "typed or chose a value", "applied by a rule"]).pipe(
  $I.annoteSchema("ChangeHow", { description: "How a changed value came into force" })
)

/** The decoded value of `ChangeHow`. */
export type ChangeHow = typeof ChangeHow.Type
/** The encoded value of `ChangeHow`, written out. */
export declare namespace ChangeHow {
  export type Encoded = "accepted a proposal" | "typed or chose a value" | "applied by a rule"
}

/** Who is behind a row that is not imported. */
export const HeldBy = LiteralKit(["person", "nobody", "stored"]).pipe(
  $I.annoteSchema("HeldBy", {
    description:
      "person: they left the row out. nobody: it still needs them or cannot be fixed here. stored: already in the " +
      "system."
  })
)

/** The decoded value of `HeldBy`. */
export type HeldBy = typeof HeldBy.Type
/** The encoded value of `HeldBy`, written out. */
export declare namespace HeldBy {
  export type Encoded = "person" | "nobody" | "stored"
}

const $Parts = $ReviewId.create("parts")

/** The review's layout: a table when the page has 1101px, a shorter table on a tablet, one decision at a time on a phone. */
export const Layout = LiteralKit(["wide", "medium", "narrow"]).pipe(
  $Parts.annoteSchema("Layout", { description: "The review layout for the available page width" })
)

/** Which review layout the available width selects. */
export type Layout = typeof Layout.Type
/** The encoded value of `Layout`, written out. */
export declare namespace Layout {
  export type Encoded = "wide" | "medium" | "narrow"
}

/** Where the work list stands beside the table: a rail down its side on a desk, chips above it on a tablet. */
export const ListMode = LiteralKit(["rail", "chips"]).pipe(
  $Parts.annoteSchema("ListMode", { description: "The work list as a rail beside the table, or as chips above it" })
)

/** Where the work list stands beside the table. */
export type ListMode = typeof ListMode.Type
/** The encoded value of `ListMode`, written out. */
export declare namespace ListMode {
  export type Encoded = "rail" | "chips"
}
