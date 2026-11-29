/**
 * The data a review region shows. Everything here comes from the caller: the primitive holds no field names, status
 * words or rules of its own. Do not add one product's vocabulary to this file.
 *
 * Each shape is an Effect Schema and its type is read from it. They come in two forms, and the difference is the one
 * thing not to break here:
 *
 * - What a caller hands in or is handed back once (column metadata, a row, a problem, a fix, the words, the import's result,
 *   a draft) is a branded class, built with its own `make` (`ReviewRow.make({...})`; the parts inside may be plain
 *   objects). `make` checks the value and returns a copy.
 *   A column adds its required drawing function beside its schema-backed metadata; functions stay outside the schema.
 * - What the rules work out again on every press (a row's view, its marks, the groups, the table's lines, the counts,
 *   the decisions and their history) is a plain struct schema, written as an object. It must stay one: `make` copies
 *   what it is given, so a view built with it would hold a copy of its row, and the grid, which redraws a row only
 *   when its row is a new object, would redraw every row on every press.
 *
 * The lines and marks are tagged unions: branch with `Entry.match`, `CellMark.match`, `ColumnMatch.match`, test with
 * their `guards`. The component's props and the caller's own forms (`ReviewRegionProps`, `CellEditor`, `RowAction`)
 * hold functions and React nodes, so they stay types.
 *
 * A required field that is a branded class names the class bare (`why: Why`): piping it through `S.annotateKey`
 * rebuilds the struct underneath and the field's type loses the brand.
 *
 * @packageDocumentation
 */
import { CellText, ColumnKey, ReviewDecision, RowKey } from "@inventory/review/ReviewDecision"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import { $ReviewId } from "./internal/identity.ts"

import { TotalCells } from "@inventory/review/ReviewDraft"
import {
  ActType,
  CellMarkState,
  ColumnMatchSource,
  ColumnMatchState,
  ColumnSize,
  Confidence,
  Decided,
  EntryType,
  FixSource,
  HeldBy,
  MarkAuthor,
  MarkSource,
  PatchKind,
  ProblemTone,
  RowStatus,
  ChangeDecider,
  ChangeHow,
  ChangeSource
} from "./internal/schema/vocabulary.ts"

// Handed on under this path from the package's own parts (`internal/schema/`), so every caller reads this one module.
export {
  ActType,
  CellMarkState,
  ChangeDecider,
  ChangeHow,
  ChangeSource,
  ColumnMatchSource,
  ColumnMatchState,
  ColumnSize,
  Confidence,
  Decided,
  EntryType,
  FilterId,
  FixSource,
  HeldBy,
  MarkAuthor,
  MarkSource,
  PatchKind,
  ProblemTone,
  RowStatus
} from "./internal/schema/vocabulary.ts"
export { Activity, ActivitySource, ActivityStep, Fact } from "./internal/schema/activity.ts"
export { ReviewWords } from "./internal/schema/words.ts"
export type { CellEditor, ReviewRegionProps, RowAction, Total } from "./internal/schema/props.ts"

const $I = $ReviewId.create("ReviewRegion")

/** A count of rows: a whole number, never negative. */
const Count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/** The file's text by column id. */
const Cells = S.Record(ColumnKey, S.String)

/** One reason a row can need the person. `label` is the tag in the Problem column: three words or fewer. */
export class ProblemKind extends S.Opaque<ProblemKind, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The kind's id, as a problem and a fix name it" })),
    label: S.String.pipe(S.annotateKey({ description: "The tag in the Problem column: three words or fewer" })),
    tone: ProblemTone.pipe(S.annotateKey({ description: "A decision (amber) or a blocker (red)" })),
    help: S.String.pipe(
      S.annotateKey({
        description:
          'One line under the kind\'s heading: what these rows need ("Each needs a cost before it can be imported.").'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fixable: S.Boolean.pipe(
      S.annotateKey({
        description:
          "`false` when nothing on this screen can settle a row of this kind (the item it names is not in the system " +
          "yet): such rows are counted apart from Needs you, under their own tab, with their reason and no answer to " +
          "press, and they never hold the import back. Every kind says which it is: a kind that left it out was once " +
          "counted as one the person can settle, so a forgotten flag put rows nobody could fix under Needs you."
      })
    )
  }).pipe($I.annoteSchema("ProblemKind", { description: "One reason a row can need the person" }))
) {}

/** A file column offered for a field that found none, with a few of its values. */
export class ColumnCandidate extends S.Opaque<ColumnCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    source: S.String.pipe(S.annotateKey({ description: "The file column's heading" })),
    samples: S.Array(S.String).pipe(S.annotateKey({ description: "A few of that column's values" }))
  }).pipe($I.annoteSchema("ColumnCandidate", { description: "A file column offered for a field that found none" }))
) {}

class MatchedColumn extends S.Opaque<MatchedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.tag("matched"),
    source: S.String.pipe(S.annotateKey({ description: "The file column's heading" })),
    by: ColumnMatchSource.pipe(S.annotateKey({ description: "What matched it: the heading's name, or a model" })),
    samples: S.Array(S.String).pipe(S.annotateKey({ description: "A few of that column's values" }))
  }).pipe($I.annoteSchema("MatchedColumn", { description: "The column was found in the file" }))
) {}

class UnmatchedColumn extends S.Opaque<UnmatchedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.tag("unmatched"),
    candidates: S.Array(ColumnCandidate).pipe(
      S.annotateKey({ description: "The file columns the person may pick from" })
    )
  }).pipe($I.annoteSchema("UnmatchedColumn", { description: "No file column was found for it" }))
) {}

/**
 * How a column of ours was found in the file. `unmatched` blocks the import until the person picks a source. Branch
 * with `ColumnMatch.match`.
 */
export const ColumnMatch = ColumnMatchState.mapMembers(() => Tuple.make(MatchedColumn, UnmatchedColumn)).pipe(
  S.toTaggedUnion("state"),
  $I.annoteSchema("ColumnMatch", { description: "How a column of ours was found in the file" })
)

/** The decoded value of `ColumnMatch`. */
export type ColumnMatch = typeof ColumnMatch.Type

/** One column of the review: what it is called, how it is sized and drawn, and how it was found in the file. */
class ColumnData extends S.Opaque<ColumnData, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ColumnKey.pipe(S.annotateKey({ description: "The column's id: the key of its cell in every row" })),
    label: S.String.pipe(S.annotateKey({ description: "One or two words." })),
    width: S.Finite.pipe(
      S.annotateKey({
        description:
          "The least width in pixels: a `fill` column never shrinks below it (160 when not given); a `fit` column is " +
          "at least this wide even when its values are shorter. The first column stays in view when the table " +
          "scrolls sideways."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    size: ColumnSize.pipe(
      S.annotateKey({ description: "`fit` (the default) or `fill`: see `ColumnSize`." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ColumnSize>("fit")),
      S.withConstructorDefault(Effect.succeed<ColumnSize>("fit"))
    ),
    priority: S.Finite.pipe(
      S.annotateKey({
        description:
          "Which `fit` column gives way first when the room cannot hold them all: the lowest priority moves into the " +
          "row's detail (and, with `under`, under the record's name) before any value is cut. Higher stays longer; " +
          "ties go from the right. `core` counts as 1, anything else as 0, unless a number is given."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    unit: S.String.pipe(
      S.annotateKey({
        description: 'A second, quieter header line under the label: the unit the values are in ("USD", "kg", "days").'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    unitFrom: ColumnKey.pipe(
      S.annotateKey({
        description:
          'The column that holds each row\'s unit, for a quantity whose unit is the row\'s own ("120 EA", "4 KG"): ' +
          "the value is shown with it. Only what is drawn changes."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    byDefault: S.String.pipe(
      S.annotateKey({
        description:
          'What an empty cell of this column becomes when the row is imported ("0" for a quantity, "true" for ' +
          "Active): an empty cell shows it, quieter, marked as the default, so nobody reads an empty cell as a " +
          "missing value."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    align: S.Literal("right").pipe(
      S.annotateKey({ description: "`right` for numbers; left out, the column is set left." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    core: S.Boolean.pipe(
      S.annotateKey({ description: "Kept in the table on a tablet. The first column always is." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    hidden: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Not shown until the person turns it on in the column menu. Its problems still show in the Status column."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    facet: S.Boolean.pipe(
      S.annotateKey({ description: "Offered as a filter by its values (a category, a supplier)." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    search: S.Boolean.pipe(
      S.annotateKey({ description: "Searched along with the name (a SKU, a code)." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    context: S.Boolean.pipe(
      S.annotateKey({
        description: 'Part of the one line of context on a phone card ("SKU HB-M6-16 · On hand 100").'
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    under: S.Boolean.pipe(
      S.annotateKey({
        description: "On a tablet this column's value sits under the name instead of in its own column (a code, a SKU)."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    code: S.Boolean.pipe(
      S.annotateKey({
        description:
          "An identifier a person compares character by character: a SKU, a part number, a barcode, a lot or " +
          "serial, a document number. Set in the monospace face wherever it shows. Never for names, quantities or " +
          "money."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    match: ColumnMatch.pipe(
      S.annotateKey({ description: "How the column was found in the file, when the caller says" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annoteSchema("ReviewColumn", { description: "One column of the review" }))
) {}

/** A column's schema-backed metadata and its required drawing capability. */
export type ReviewColumn = ColumnData & { readonly display: (value: string) => string }

/** Builds column metadata once; functions are capabilities, outside the data schema. */
export const ReviewColumn = {
  make: (
    input: Parameters<typeof ColumnData.make>[0] & { readonly display: (value: string) => string }
  ): ReviewColumn => {
    const { display, ...data } = input
    return { ...ColumnData.make(data), display }
  }
}

/** Shown when the person asks "Why?". `basis` names the rule or the model; 25 words at most with `detail`. */
export class Why extends S.Opaque<Why, { readonly brand: unique symbol }>()(
  S.Struct({
    basis: S.String.pipe(S.annotateKey({ description: "The rule or the model behind the fix" })),
    detail: S.String.pipe(
      S.annotateKey({ description: "A few more words, when the basis needs them" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    alternatives: S.Array(S.String).pipe(
      S.annotateKey({ description: "The other values the person may pick instead of the fix's `to`" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    labels: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "Words for the fix's `to` and then each of `alternatives`, in that order, when the values do not speak " +
          'for themselves ("2024-04-06 (month first)"): what the buttons that take them say.'
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    targets: S.Array(ColumnKey).pipe(
      S.annotateKey({
        description:
          "The column each pick writes, for the fix's `to` and then each of `alternatives`, in that order, when a " +
          'pick is a value of another column ("No discontinued date" on a question asked on Active). Left out when ' +
          "every pick is a value of the fix's own column. A pick written to another column is a typed value: one " +
          "undo step, checked again by `recheck`."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe(
    $I.annoteSchema("Why", {
      description:
        'Shown when the person asks "Why?". `basis` names the rule or the model; 25 words at most with `detail`.'
    })
  )
) {}

/** A change to one cell, prepared by a rule or a model. Applied when lossless, otherwise it waits for an accept. */
export class Fix extends S.Opaque<Fix, { readonly brand: unique symbol }>()(
  S.Struct({
    column: ColumnKey.pipe(S.annotateKey({ description: "The column whose cell it changes" })),
    to: S.String.pipe(S.annotateKey({ description: "The value it would put there" })),
    by: FixSource.pipe(
      S.annotateKey({
        description:
          'Who prepared it, as the caller knows it. The screen says so ("Rule", a sparkle for a model); left out, it ' +
          "calls the change a suggestion and names nobody."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    confidence: S.Option(Confidence).pipe(
      S.annotateKey({
        description:
          "How sure the source is, in a word, never a percentage. A `low` fix, and one with none, is a question: the " +
          "person picks between `to` and `why.alternatives`, and it is never accepted for a group in one press."
      })
    ),
    kind: S.String.pipe(S.annotateKey({ description: "The problem kind this change settles." })),
    group: S.String.pipe(
      S.annotateKey({
        description:
          "Identical changes share a group, and one accept settles the whole group. Never mix reasons in a group."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reason: S.String.pipe(
      S.annotateKey({
        description:
          "What is wrong with the value this fix would change, in one sentence: the row's reason while the fix waits " +
          "for the person (a rule's lossless fix held back as a proposal has no `problem` of its own to carry one)."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    label: S.String.pipe(
      S.annotateKey({
        description:
          "What a group's heading and button call the change when its rows end in different values: one reading of " +
          'a column ("a decimal point" for 1,5 → 1.5 and 2,25 → 2.25). Each row still shows its own old and new value.'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    why: Why
  }).pipe(
    $I.annoteSchema("Fix", {
      description:
        "A change to one cell, prepared by a rule or a model. Applied when lossless, otherwise it waits for an accept."
    })
  )
) {}

/** One value the person may pick on a row with no default (`problem.choices`). */
export class Choice extends S.Opaque<Choice, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String.pipe(S.annotateKey({ description: "The value picking it writes" })),
    label: S.String.pipe(S.annotateKey({ description: 'The button\'s words ("40 L").' })),
    note: S.String.pipe(
      S.annotateKey({ description: 'A few words after it ("as 6 of 7 lines say"): the reason for a suggestion.' }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    suggested: S.Boolean.pipe(
      S.annotateKey({
        description:
          'The caller\'s suggestion, said in words on its button ("(suggested)"), with the reason in `note`. It is ' +
          "never picked for the person, and it looks like every other choice: no choice is the filled button."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annoteSchema("Choice", { description: "One value the person may pick on a row with no default" }))
) {}

/** Why a row needs the person: its kind, its reason in a sentence, and what would settle it. */
export class Problem extends S.Opaque<Problem, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.String.pipe(S.annotateKey({ description: "The id of its problem kind" })),
    tone: ProblemTone.pipe(
      S.annotateKey({
        description:
          "This problem's own tone, when it differs from its kind's: a `blocker` is a value that must be typed " +
          "before the row can be imported, so the row is counted under `words.cannot` and still offers its answers."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reason: S.String.pipe(
      S.annotateKey({
        description:
          'The reason in one sentence, naming the column and the value ("Code is empty."): shown on the row whatever ' +
          "its kind, a fix or none, and in the file of rows not imported. Without it the kind's `help`, then its " +
          "label, stand in."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    column: ColumnKey.pipe(
      S.annotateKey({ description: "The cell the problem is in, when it is in one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ask: S.String.pipe(
      S.annotateKey({
        description: 'What the edit button says when the only honest option is typing ("Type a cost").'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    note: S.String.pipe(
      S.annotateKey({ description: 'A few words beside the value ("also row 31").' }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fix: S.OptionFromOptionalKey(Fix).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "What would settle it. Without one the person edits the value or leaves the row out."
      })
    ),
    rivals: S.Array(RowKey).pipe(
      S.annotateKey({
        description: "Rows that cannot all be imported (copies). Keeping this row leaves those out."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    choices: S.Array(Choice).pipe(
      S.annotateKey({
        description:
          "A pick with no default: the values the person chooses between, as equal buttons, none proposed in the " +
          "cell. Picking one is the person's own value for `column`, so give a `column` and no `fix`."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annoteSchema("Problem", { description: "Why a row needs the person, and what would settle it" }))
) {}

/** One row of the file as the review shows it: its cells, the fixes the rules made, and why it needs the person. */
export class ReviewRow extends S.Opaque<ReviewRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RowKey.pipe(S.annotateKey({ description: "The row's id: what decisions and rivals name it by" })),
    line: S.Int.pipe(
      S.annotateKey({
        description:
          "The line in the file, as the person would count it. Several rows share one when a line holds several " +
          "records."
      })
    ),
    label: S.String.pipe(
      S.annotateKey({
        description:
          "How the region's sentences name this row when its line alone does not tell it from the others on that " +
          'line ("8 · Feb": "Leave row 8 · Feb out", "Keep row 8 · Feb"). Without it they say the line. The Row ' +
          "column keeps the line, so it still matches the file."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    cells: Cells.pipe(
      S.annotateKey({ description: "The file's text by column id, formatted the way it should read." })
    ),
    applied: S.Array(Fix).pipe(
      S.annotateKey({
        description: "Lossless fixes the rules already made. Shown with a check; the person can undo a group of them."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    problem: S.OptionFromOptionalKey(Problem).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Why this row needs the person. A row without one is ready." })
    ),
    stored: S.Boolean.pipe(
      S.annotateKey({
        description:
          "The record is already in the system, so nothing is written for it and there is nothing to decide: it " +
          'shows under All with its tag (`words.stored`, "Already there"), counts apart from Needs you, Ready and ' +
          'Left out, and offers no answer, not even "Leave out". Give it no `problem`.'
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    blocked: S.Boolean.pipe(
      S.annotateKey({
        description:
          "The caller's own word on where a row that needs the person is counted: `true` under `words.cannot` (it " +
          "cannot be imported as written, whatever its first problem), `false` under `words.needs`. Left out, the " +
          "problem's `tone` says."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    leftOut: S.String.pipe(
      S.annotateKey({
        description:
          "The caller's own word that its rule leaves this row out, as the sentence that says why (a copy of a row " +
          "the person kept, naming that row). Nobody decided this row: it counts under `words.out`, shows the " +
          'sentence and offers no "Put back". Give it a `problem` whose `rivals` is the kept row and it offers that ' +
          "row side by side and a new value for the problem's `column`; the problem is not asked and not counted. " +
          "Left out, the region reads the row from its rivals and its decision."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annoteSchema("ReviewRow", { description: "One row of the file as the review shows it" }))
) {}

/**
 * What the person has decided about one row: `ReviewDecision` (`@inventory/review/ReviewDecision`). Only the person
 * writes these; proposals never do.
 */
export type RowDecision = ReviewDecision

/** One thing the person did, as undo holds it: the decisions its rows had before, and where focus returns. */
export const UndoStep = S.Struct({
  label: S.String.pipe(S.annotateKey({ description: "What the step did, in the words its undo button says" })),
  before: S.HashMap(RowKey, S.Option(ReviewDecision)).pipe(
    S.annotateKey({ description: "The decisions these rows had before the step; none for a row that had none." })
  ),
  focus: S.Option(RowKey).pipe(S.annotateKey({ description: "The row to return focus to when the step is undone." }))
}).pipe($I.annoteSchema("UndoStep", { description: "One step of the undo or redo history, as the region holds it" }))

/** The decoded value of `UndoStep`. */
export type UndoStep = typeof UndoStep.Type

/** Everything the person has decided so far, with the history that takes it back and puts it in force again. */
export const ReviewState = S.Struct({
  decisions: S.HashMap(RowKey, ReviewDecision).pipe(S.annotateKey({ description: "Each decided row's decision" })),
  undo: S.Array(UndoStep).pipe(S.annotateKey({ description: "The steps an undo takes back, the latest last" })),
  redo: S.Array(UndoStep).pipe(
    S.annotateKey({
      description:
        "Steps taken back, the latest last: a redo puts the last one in force again. Any new decision empties it. " +
        "Each is shaped like an undo step: `before` holds the decisions its rows had when it was undone."
    })
  )
}).pipe($I.annoteSchema("ReviewState", { description: "The person's decisions and the history behind them" }))

/** The decoded value of `ReviewState`. */
export type ReviewState = typeof ReviewState.Type

// ---------------------------------------------------------------------------------------------------------------
// One press, as it is handed on
// ---------------------------------------------------------------------------------------------------------------

/**
 * The id of one press that changed something: made once, when the person presses, and carried by the act the press
 * hands on. It is the region's own (this package knows nothing of whoever keeps the decisions); a caller that sends
 * the act on names its own step with the same text.
 */
export const Step = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annoteSchema("Step", {
    description: "The id of one press on the review that changed something",
    examples: ["0f8fad5b-d9cb-469f-a165-70867728950e"]
  })
)

/** The decoded value of `Step`. */
export type Step = typeof Step.Type

const patchColumn = ColumnKey.pipe(S.annotateKey({ description: "The column of the fix or of the typed value" }))

/**
 * What one press did to one row, read from the press and never from the row's later state: an `accept` says whether
 * it also put an undone rule fix back in force (`lift`), because the rows a screen draws change with the decisions
 * and would answer that differently later. Branch with `Patch.match`.
 */
export const Patch = PatchKind.toTaggedUnion("kind")({
  accept: {
    column: patchColumn,
    lift: S.Boolean.pipe(S.annotateKey({ description: "True when it also puts an undone rule fix back in force" }))
  },
  edit: { column: patchColumn, value: CellText.pipe(S.annotateKey({ description: "The value the person gave" })) },
  leaveOut: {},
  keep: {},
  putBack: {},
  revert: { column: patchColumn }
}).pipe($I.annoteSchema("Patch", { description: "What one press did to one row" }))

/** The decoded value of `Patch`. */
export type Patch = typeof Patch.Type

/** Some rows of a press on several rows, and the one patch each of them got. */
export class ActPart extends S.Opaque<ActPart, { readonly brand: unique symbol }>()(
  S.Struct({
    patch: Patch.pipe(S.annotateKey({ description: "What the press did to each of these rows" })),
    rows: S.Array(RowKey).pipe(
      S.annotateKey({ description: "The rows that got it, in the order the press wrote them" })
    )
  }).pipe($I.annoteSchema("ActPart", { description: "The rows of one press that got the same patch" }))
) {}

const actStep = Step.pipe(S.annotateKey({ description: "The press this act is: one step, made once" }))
const actLabel = S.String.pipe(S.annotateKey({ description: "What the press did, in the words its undo says" }))

/**
 * One press as it is handed to the caller, by `type`. `row`: one row's whole decision after the press (an accept or a
 * leave-out of one row, a keep, a put-back, a typed value, one fix taken out of force).
 * `group`: one act on several rows, split by the exact patch each row got (a group accepted, set to a value or taken
 * back, and an accept or a leave-out that wrote more than one row). Undo and redo hand on no act. Branch with
 * `Act.match`.
 */
export const Act = ActType.toTaggedUnion("type")({
  row: {
    step: actStep,
    row: RowKey.pipe(S.annotateKey({ description: "The row decided" })),
    decision: ReviewDecision,
    label: actLabel
  },
  group: {
    step: actStep,
    parts: S.Array(ActPart).pipe(S.annotateKey({ description: "The rows split by the exact patch each got" })),
    count: Count.pipe(S.annotateKey({ description: "How many rows the press wrote" })),
    label: actLabel
  }
}).pipe($I.annoteSchema("Act", { description: "One press on the review, as it is handed to the caller" }))

/** The decoded value of `Act`. */
export type Act = typeof Act.Type

/** A group act's patches as one text: its distinct patches, in the order of its parts. */
export const GroupPatches = Patch.pipe(S.Array, S.fromJsonString)

/** A group act's rows as one text: the rows that got each patch, in the order of `GroupPatches`. */
export const GroupRows = RowKey.pipe(S.Array, S.Array, S.fromJsonString)

const ProposedMark = S.Struct({
  state: S.tag("proposed"),
  from: S.String.pipe(S.annotateKey({ description: "The file's value" })),
  to: S.String.pipe(S.annotateKey({ description: "The value proposed" })),
  by: MarkSource.pipe(S.annotateKey({ description: "Who prepared the fix" })),
  fix: Fix
}).pipe($I.annoteSchema("ProposedMark", { description: "A change that waits for the person" }))

const AppliedMark = S.Struct({
  state: S.tag("applied"),
  from: S.String.pipe(S.annotateKey({ description: "The file's value" })),
  to: S.String.pipe(S.annotateKey({ description: "The value in force" })),
  by: MarkAuthor.pipe(S.annotateKey({ description: "Who put it in force" })),
  fix: S.Option(Fix).pipe(S.annotateKey({ description: "The fix this value came from; none when it came from none." })),
  accepted: S.Boolean.pipe(
    S.annotateKey({
      description: "True when the person took the fix; false when a rule applied it by itself."
    })
  )
}).pipe($I.annoteSchema("AppliedMark", { description: "A change in force" }))

/**
 * How one cell differs from the file. `proposed` waits for the person; `applied` is in force. Branch with
 * `CellMark.match`.
 */
export const CellMark = CellMarkState.mapMembers(() => Tuple.make(ProposedMark, AppliedMark)).pipe(
  S.toTaggedUnion("state"),
  $I.annoteSchema("CellMark", { description: "How one cell differs from the file" })
)

/** The decoded value of `CellMark`. */
export type CellMark = typeof CellMark.Type

/** A row as it stands after the person's decisions: the values that would be imported and what is still open. */
export const RowView = S.Struct({
  row: ReviewRow,
  status: RowStatus.pipe(S.annotateKey({ description: "Where the row stands now" })),
  cells: S.suspend(() => TotalCells).pipe(S.annotateKey({ description: "Complete text for every region column" })),
  original: S.suspend(() => TotalCells).pipe(
    S.annotateKey({ description: "Complete original file text for drawing before and after" })
  ),
  written: Cells.pipe(S.annotateKey({ description: "Sparse values handed to the caller and imported unchanged" })),
  problem: S.Option(Problem).pipe(S.annotateKey({ description: "What is still open on the row" })),
  blocked: S.Boolean.pipe(
    S.annotateKey({
      description:
        "The row needs the person and cannot be imported as written: counted and listed under `words.cannot`, " +
        "with its answers (type the value, leave out). Only ever set on a row whose `status` is `needs`."
    })
  ),
  marks: S.Record(ColumnKey, CellMark).pipe(
    S.annotateKey({ description: "How each changed cell differs from the file, by column id" })
  ),
  decided: S.Option(Decided).pipe(
    S.annotateKey({
      description: "Why a ready row is ready, when something happened to it: the rules fixed it, or the person decided."
    })
  ),
  leftOut: S.Option(S.String).pipe(
    S.annotateKey({
      description:
        "Why the row is left out when nobody left it out themselves: another row with its key was kept, and the " +
        "sentence names that row. Nothing is written on such a row, so there is nothing to put back. None for a " +
        "row the person left out, and for every row whose `status` is not `out`."
    })
  ),
  rival: S.Option(Problem).pipe(
    S.annotateKey({
      description:
        "What a row left out for a kept row still offers: the problem it shared with that row, with the kept row " +
        "as its one rival (see the two side by side) and its `column` and `ask` (type another value, which makes " +
        "it its own row again). It is not asked and not counted. None wherever `leftOut` is none."
    })
  )
}).pipe($I.annoteSchema("RowView", { description: "A row as it stands after the person's decisions" }))

/** The decoded value of `RowView`. */
export type RowView = typeof RowView.Type

/** A file's spelling of a value and how many rows have it. */
export const Variant = S.Struct({
  from: S.String.pipe(S.annotateKey({ description: "The value as the file spells it" })),
  count: Count.pipe(S.annotateKey({ description: "How many rows of the group have it" }))
}).pipe($I.annoteSchema("Variant", { description: "A file's spelling of a value and how many rows have it" }))

/** The decoded value of `Variant`. */
export type Variant = typeof Variant.Type

/** Rows waiting on the same change: one accept settles them all. */
export const FixGroup = S.Struct({
  id: S.String.pipe(S.annotateKey({ description: "The group's id" })),
  kind: S.String.pipe(S.annotateKey({ description: "The problem kind its fixes settle" })),
  column: ColumnKey.pipe(S.annotateKey({ description: "The column its fixes change" })),
  to: S.String.pipe(S.annotateKey({ description: "The value its fixes put there" })),
  label: S.String.pipe(
    S.OptionFromOptionalKey,
    S.annotateKey({ description: "The fix's `label`, when its rows end in different values." })
  ),
  mixed: S.Boolean.pipe(
    S.annotateKey({
      description:
        "The rows end in different values and the caller gave no `label` for the change: the heading and its " +
        'button then name no value at all ("Accept for the 2 ticked"), and each row shows its own old and new value.'
    })
  ),
  by: S.Option(FixSource).pipe(S.annotateKey({ description: "Who prepared its fixes" })),
  confidence: S.Option(Confidence).pipe(
    S.annotateKey({ description: "How sure the source is; none when it did not say" })
  ),
  variants: S.Array(Variant).pipe(
    S.annotateKey({ description: "The file's spellings and how many rows have each, most common first." })
  ),
  rowIds: S.Array(RowKey).pipe(S.annotateKey({ description: "The rows waiting on the change" })),
  why: Why
}).pipe($I.annoteSchema("FixGroup", { description: "Rows waiting on the same change: one accept settles them all." }))

/** The decoded value of `FixGroup`. */
export type FixGroup = typeof FixGroup.Type

const KindEntry = S.Struct({
  type: S.tag("kind"),
  kind: ProblemKind,
  rowIds: S.Array(RowKey).pipe(S.annotateKey({ description: "The rows of that kind" })),
  safe: S.Array(RowKey).pipe(
    S.annotateKey({
      description: "Rows whose open proposal is a rule's lossless fix: safe to take together."
    })
  ),
  collapsed: S.Boolean.pipe(S.annotateKey({ description: "Whether the person folded the kind's rows away" }))
}).pipe($I.annoteSchema("KindEntry", { description: "A heading for a problem kind" }))

const GroupEntry = S.Struct({
  type: S.tag("group"),
  group: FixGroup,
  applied: S.Boolean.pipe(S.annotateKey({ description: "True when the group's fixes are in force" }))
}).pipe($I.annoteSchema("GroupEntry", { description: "A group of identical fixes" }))

const RestEntry = S.Struct({
  type: S.tag("rest"),
  count: Count.pipe(S.annotateKey({ description: "How many rows follow, in no group" }))
}).pipe(
  $I.annoteSchema("RestEntry", {
    description: "Where a kind's groups end: the rows after it belong to no group and are settled one at a time."
  })
)

const RowEntry = S.Struct({
  type: S.tag("row"),
  view: RowView
}).pipe($I.annoteSchema("RowEntry", { description: "One row" }))

/**
 * One line of the table or the phone queue: a heading for a problem kind, a group of identical fixes, the end of a
 * kind's groups, or a row. Branch with `Entry.match`, test with `Entry.guards`.
 */
export const Entry = EntryType.mapMembers(() => Tuple.make(KindEntry, GroupEntry, RestEntry, RowEntry)).pipe(
  S.toTaggedUnion("type"),
  $I.annoteSchema("Entry", { description: "One line of the table or the phone queue" })
)

/** The decoded value of `Entry`. */
export type Entry = typeof Entry.Type

/** A decision on a phone: a group or a row, never a heading. */
export const QueueEntry = EntryType.pick(["group", "row"])
  .mapMembers(() => Tuple.make(GroupEntry, RowEntry))
  .pipe(
    S.toTaggedUnion("type"),
    $I.annoteSchema("QueueEntry", { description: "A decision on a phone: a group or a row, never a heading." })
  )

/** The decoded value of `QueueEntry`. */
export type QueueEntry = typeof QueueEntry.Type

/** How many rows stand where. Needs + cannot + ready + out + stored = total. */
export const Counts = S.Struct({
  total: Count.pipe(S.annotateKey({ description: "The rows in the file" })),
  needs: Count.pipe(S.annotateKey({ description: "Rows that need the person" })),
  cannot: Count.pipe(
    S.annotateKey({
      description:
        "Rows nothing on this screen can settle (`ProblemKind.fixable: false`): not imported, never decisions."
    })
  ),
  blocked: Count.pipe(
    S.annotateKey({
      description: "The part of `cannot` an answer on this screen can still settle (`RowView.blocked`)."
    })
  ),
  ready: Count.pipe(S.annotateKey({ description: "Rows that would be imported" })),
  out: Count.pipe(S.annotateKey({ description: "Rows the person left out" })),
  stored: Count.pipe(
    S.annotateKey({
      description:
        "Rows already in the system (`row.stored`): nothing is written for them. Needs + cannot + ready + out + " +
        "stored = total."
    })
  ),
  kinds: S.HashMap(S.String, Count).pipe(
    S.annotateKey({
      description:
        "Undecided rows per problem kind. They add up to `needs`: rows that cannot be fixed here are not decisions."
    })
  ),
  applied: Count.pipe(S.annotateKey({ description: "Rule fixes in force." }))
}).pipe($I.annoteSchema("Counts", { description: "How many rows stand where; the statuses add up to the total" }))

/** The decoded value of `Counts`. */
export type Counts = typeof Counts.Type

/**
 * One changed value of an imported row, with who is behind it: ready to write as an Activity row.
 * `source` is where the new value came from; `decidedBy` is who put it in force. `basis` and `confidence` are the
 * fix's `why.basis` and `confidence`, under the names the agent-decisions standard uses.
 */
export class ImportChange extends S.Opaque<ImportChange, { readonly brand: unique symbol }>()(
  S.Struct({
    column: ColumnKey.pipe(S.annotateKey({ description: "The column whose value changed" })),
    from: S.String.pipe(S.annotateKey({ description: "The file's value" })),
    to: S.String.pipe(S.annotateKey({ description: "The value imported" })),
    source: ChangeSource.pipe(
      S.annotateKey({
        description: "Where the new value came from; `unknown` when the caller did not say who prepared the fix."
      })
    ),
    decidedBy: ChangeDecider.pipe(S.annotateKey({ description: "Who put it in force" })),
    how: ChangeHow.pipe(S.annotateKey({ description: "How it came into force" })),
    basis: S.String.pipe(
      S.annotateKey({ description: "The fix's `why.basis`" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    confidence: S.Option(Confidence).pipe(S.annotateKey({ description: "The fix's `confidence`" }))
  }).pipe(
    $I.annoteSchema("ImportChange", {
      description: "One changed value of an imported row, with who is behind it"
    })
  )
) {}

/** A row to import: its values as they stand, and every value that differs from the file. */
export class ReadyRow extends S.Opaque<ReadyRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RowKey.pipe(S.annotateKey({ description: "The row's id" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line in the file" })),
    cells: Cells.pipe(S.annotateKey({ description: "The values to import, by column id" })),
    changes: S.Array(ImportChange).pipe(S.annotateKey({ description: "Each value that differs from the file" })),
    kept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the person kept this row over another with the same key." })
    )
  }).pipe($I.annoteSchema("ReadyRow", { description: "A row to import" }))
) {}

/** A row that is not imported, with the reason a person can act on. */
export class HeldRow extends S.Opaque<HeldRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RowKey.pipe(S.annotateKey({ description: "The row's id" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line in the file" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why it is not imported, in one sentence" })),
    decidedBy: HeldBy.pipe(
      S.annotateKey({
        description:
          '"person" for a row they left out, "nobody" for one that still needs them or cannot be fixed here, ' +
          '"stored" for one already in the system (`row.stored`).'
      })
    )
  }).pipe($I.annoteSchema("HeldRow", { description: "A row that is not imported, with its reason" }))
) {}

/** What the import button hands the caller: the rows to import and the rows held back, every row in one of them. */
export class ImportResult extends S.Opaque<ImportResult, { readonly brand: unique symbol }>()(
  S.Struct({
    ready: S.Array(ReadyRow).pipe(S.annotateKey({ description: "The rows to import" })),
    held: S.Array(HeldRow).pipe(S.annotateKey({ description: "The rows not imported, each with its reason" }))
  }).pipe($I.annoteSchema("ImportResult", { description: "The rows to import and the rows held back" }))
) {}

/** The person's decisions as plain data: safe to keep in a draft and hand back as `savedDecisions`. */
export const SavedDecisions = S.Record(RowKey, ReviewDecision).pipe(
  $I.annoteSchema("SavedDecisions", { description: "The person's decisions by row id, as plain data" })
)

/** The decoded value of `SavedDecisions`. */
export type SavedDecisions = typeof SavedDecisions.Type

/**
 * One step of the history as JSON-safe data (`toDraft`, `fromDraft`): what survives a refresh, so "Undo last step"
 * still takes back the step before it. `null` stands for "no decision" and "no row".
 */
export class DraftStep extends S.Opaque<DraftStep, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "What the step did, in the words its undo button says" })),
    before: S.Array(S.Tuple([RowKey, S.OptionFromNullOr(ReviewDecision)])).pipe(
      S.annotateKey({
        description: "The decisions these rows had before the step (for a redo step: before it was undone)."
      })
    ),
    focus: S.OptionFromNullOr(RowKey).pipe(
      S.annotateKey({ description: "The row focus returns to when the step is undone or redone." })
    )
  }).pipe($I.annoteSchema("DraftStep", { description: "One step of the history as JSON-safe data" }))
) {}

/** The decisions and the undo history behind them, as JSON-safe data (`toDraft`, `fromDraft`). */
export class ReviewDraft extends S.Opaque<ReviewDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: SavedDecisions.pipe(S.annotateKey({ description: "Each row's decision, by row id" })),
    undo: S.Array(DraftStep).pipe(S.annotateKey({ description: "The steps an undo takes back, the latest last" })),
    redo: S.Array(DraftStep).pipe(
      S.annotateKey({
        description: "Steps taken back and not yet redone. Absent in a draft from before redo existed."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe(
    $I.annoteSchema("ReviewDraft", { description: "The decisions and the undo history behind them, as JSON-safe data" })
  )
) {}
