/**
 * An import as the screens read it: its view, its result row by row, its history of confirms and take-backs, what
 * a take-back would do, the open and the past imports, and the changed values the activity view lists. Every number
 * here is read back from what is stored.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { Instant } from "@inventory/kernel/Text"
import { absentAsNone, nullAsNone } from "@inventory/kernel/Wire"

import { ItemFields } from "../Item/Item.read.ts"
import { Suggestion } from "../Suggestion/Suggestion.read.ts"
import { personName } from "../internal/Described.ts"
import { AnsweredBy } from "../values/AnsweredBy.value.ts"
import { ConfirmId } from "../values/ConfirmId.id.ts"
import { Field } from "../values/Field.value.ts"
import { ImportId } from "../values/ImportId.id.ts"
import { RowId } from "../values/RowId.id.ts"
import { Change } from "./Change.read.ts"
import { SavedDecisions } from "./Decision.payload.ts"
import { ColumnMatch, MappingChoice, UnusedColumn } from "./Mapping.read.ts"
import { RowOutcome } from "./values/RowOutcome.value.ts"
import { TakenBackKind } from "./values/TakenBackKind.value.ts"

// A count of rows: never negative.
const RowCount = S.Natural

/**
 * The five counts of a result, each the rows that have its outcome: what `ImportResult` must say, and how its
 * generator says it.
 *
 * @example resultCounts([]) // { created: 0, updated: 0, already: 0, notImported: 0, takenBack: 0 }
 */
export const resultCounts = (rows: ReadonlyArray<RowOutcome>) => ({
  created: A.filter(rows, RowOutcome.isAnyOf(["created"])).length,
  updated: A.filter(rows, RowOutcome.isAnyOf(["updated"])).length,
  already: A.filter(rows, RowOutcome.isAnyOf(["already"])).length,
  notImported: A.filter(rows, RowOutcome.isAnyOf(["notImported"])).length,
  takenBack: A.filter(rows, RowOutcome.isAnyOf(["takenBack"])).length
})

const resultFields = {
  importedBy: personName("Who confirmed the import"),
  importedAt: Instant.pipe(S.annotateKey({ description: "When it was confirmed" })),
  rows: S.Array(RowOutcome).annotateKey({
    description: "Every row of the file with what happened to it; the five counts add up to these"
  })
}

const fixedRows = RowCount.annotateKey({ description: "Rows written with at least one value a form-only rule changed" })

// The wire's form of a result: every count sent, so a reader of the document need not count.
class ImportResultWire extends S.Opaque<ImportResultWire, { readonly brand: unique symbol }>()(
  S.Struct({
    importedBy: resultFields.importedBy,
    importedAt: resultFields.importedAt,
    created: RowCount.annotateKey({ description: "Rows whose item this import created and still has", examples: [11] }),
    updated: RowCount.annotateKey({
      description: "Rows that replaced a stored item with the same SKU, because the person chose to",
      examples: [1]
    }),
    already: RowCount.annotateKey({
      description: "Rows whose SKU the organization already had: nothing was written for them",
      examples: [154]
    }),
    notImported: RowCount.annotateKey({
      description: "Rows left out, by a person or because nobody had settled them",
      examples: [45]
    }),
    takenBack: RowCount.annotateKey({
      description:
        "Rows whose item this import created and a take-back removed, or whose replace of a stored item a take-back undid",
      examples: [0]
    }),
    fixed: S.Struct({
      rows: fixedRows,
      cells: RowCount.annotateKey({
        description: "Values a form-only rule changed, in all: never fewer than the rows they are in"
      })
    }).annotateKey({
      description:
        'What the form-only rules changed without the person, counted from the changed values the confirms stored (`how` "applied by a rule")'
    }),
    rows: resultFields.rows
  })
) {}
// A result as plain values, not the wire class: what `ImportResult` decodes to, so a store builds one as it is.
type ImportResultShape = S.Struct.Type<typeof ImportResultWire.fields>

const isWire: (input: unknown) => input is ImportResultShape = S.is(ImportResultWire)

/** True when the counts are the rows of their outcomes, and the values a rule changed fill at least their rows. */
const addsUp = (result: ImportResultShape): boolean => {
  const counted = resultCounts(result.rows)
  return (
    result.created === counted.created &&
    result.updated === counted.updated &&
    result.already === counted.already &&
    result.notImported === counted.notImported &&
    result.takenBack === counted.takenBack &&
    result.fixed.rows <= result.fixed.cells
  )
}

// What a generated result is drawn from: the rows, and how many more changed values there are than rows that hold
// them. The counts are then counted, so every result generated adds up.
class ImportResultSource extends S.Opaque<ImportResultSource, { readonly brand: unique symbol }>()(
  S.Struct({
    importedBy: resultFields.importedBy,
    importedAt: resultFields.importedAt,
    fixedRows,
    moreCells: RowCount,
    rows: resultFields.rows
  })
) {}

const CountedResult = S.declare((input: unknown): input is ImportResultShape => isWire(input) && addsUp(input), {
  identifier: "CountedResult",
  description: "A result whose five counts are the rows of their outcomes",
  expected: "a result whose counts are the rows of each outcome, and whose fixed cells are at least its fixed rows",
  toCodecArbitrary: () =>
    S.link<ImportResultShape>()(
      ImportResultSource,
      SchemaTransformation.transform({
        decode: (source) => ({
          importedBy: source.importedBy,
          importedAt: source.importedAt,
          ...resultCounts(source.rows),
          fixed: { rows: source.fixedRows, cells: source.fixedRows + source.moreCells },
          rows: source.rows
        }),
        encode: (result) =>
          ImportResultSource.make({
            importedBy: result.importedBy,
            importedAt: result.importedAt,
            fixedRows: result.fixed.rows,
            moreCells: result.fixed.cells - result.fixed.rows,
            rows: result.rows
          })
      })
    )
})

/**
 * What a confirmed import did, row by row, counted from the stored rows. Kept with the import, so it survives a
 * reload. The five counts are the Result screen's numbers, so they must be the rows of each outcome and add up to the
 * rows of the file (the import rules: "the outcomes add up"); a result that says otherwise is refused, never shown.
 */
export const ImportResult = ImportResultWire.pipe(S.decodeTo(CountedResult)).annotate({
  identifier: "ImportResult",
  description: "What the confirms of an import did with each row of its file"
})
/** The decoded value of `ImportResult`: what a confirmed import did, row by row, counted from the stored rows. */
export type ImportResult = typeof ImportResult.Type
/** `ImportResult` on the wire. */
export declare namespace ImportResult {
  export interface Encoded {
    readonly importedBy: string
    readonly importedAt: string
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
    readonly takenBack: number
    readonly fixed: { readonly rows: number; readonly cells: number }
    readonly rows: ReadonlyArray<RowOutcome.Encoded>
  }
}

/**
 * One thing that happened to a confirmed import, for its history: a confirm, with what it did, or the take-back of
 * one, with how many of its items it removed, how many items it had replaced it put back as they were, and how many
 * it kept because they had changed since. Every number is
 * read from what the confirm and the take-back stored.
 */
export const ImportEvent = S.TaggedUnion({
  Confirmed: {
    batchId: ConfirmId.annotateKey({ description: "The confirm's id: what a take-back names in `confirms`" }),
    by: personName("Who confirmed"),
    at: Instant.pipe(S.annotateKey({ description: "When" })),
    created: S.Int.annotateKey({ description: "Items this confirm created" }),
    updated: S.Int.annotateKey({ description: "Stored items this confirm replaced, as the person chose" }),
    already: S.Int.annotateKey({ description: "Rows it found already there" }),
    notImported: S.Int.annotateKey({ description: "Rows it left out" })
  },
  TakenBack: {
    batchId: ConfirmId.annotateKey({
      description: "The first confirm the take-back reversed; one take-back of several confirms is one event"
    }),
    by: personName("Who took it back"),
    at: Instant.pipe(S.annotateKey({ description: "When" })),
    removed: S.Int.annotateKey({
      description: "Every item the take-back removed, across all the confirms it reversed"
    }),
    restored: S.Int.annotateKey({
      description:
        "Every stored item those confirms had replaced that the take-back put back to its values from before the replace"
    }),
    kept: S.Int.annotateKey({
      description:
        "Every item it kept because someone had changed it since (one it created, or one it replaced), across all the confirms it reversed"
    })
  }
}).annotate({ identifier: "ImportEvent", description: "A confirm of an import, or the take-back of one" })
/** The decoded value of `ImportEvent`: one thing that happened to a confirmed import, for its history. */
export type ImportEvent = typeof ImportEvent.Type
/** `ImportEvent` on the wire. */
export declare namespace ImportEvent {
  /** A confirm, with what it did. */
  export type Confirmed = Extract<ImportEvent, { readonly _tag: "Confirmed" }>
  /** A take-back of one or more confirms. */
  export type TakenBack = Extract<ImportEvent, { readonly _tag: "TakenBack" }>
  export type Encoded = Confirmed.Encoded | TakenBack.Encoded
  export namespace Confirmed {
    export interface Encoded {
      readonly _tag: "Confirmed"
      readonly batchId: string
      readonly by: string
      readonly at: string
      readonly created: number
      readonly updated: number
      readonly already: number
      readonly notImported: number
    }
  }
  export namespace TakenBack {
    export interface Encoded {
      readonly _tag: "TakenBack"
      readonly batchId: string
      readonly by: string
      readonly at: string
      readonly removed: number
      readonly restored: number
      readonly kept: number
    }
  }
}

/** How many rows of one match's take-backs are named by row; the rest are counted. */
export const takenBackRowsNamed = 200

/**
 * Decisions a match took back from what was stored, of one kind on one re-matched field (Benjamin, 2026-11-20, group
 * 3: "the screen names it as taken back"). Every screen of the import names them from its picture, the matcher's
 * included, until the person dismisses them: a decision already saved is the usual case, and the match rewrites it
 * where nobody's save or confirm would say so. `rows` names up to `takenBackRowsNamed` of them; `count` is all.
 * `saved` says, for each row named, which stored decision the part was taken from (the revision it was saved at): a
 * row that waited over a decision is written across this match only when the decision the match took from is one the
 * sender named, never a colleague's made since that happens to read the same.
 */
export class MatchTakeBack extends S.Opaque<MatchTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
      description: "The draft's revision the match wrote: a screen holding an earlier one has not been told"
    }),
    by: personName("Who matched the column"),
    field: Field.annotateKey({ description: "The field that reads another column, or none, since this match" }),
    matched: Field.pipe(
      absentAsNone({
        description:
          "The field the person matched by hand: another than `field` when that one lost its column to it. Left out on an entry stored before this was kept"
      })
    ),
    reads: S.Boolean.pipe(
      absentAsNone({
        description:
          "Whether `field` reads a column since this match; false when it was cleared, or lost its only one. Left out on an entry stored before this was kept"
      })
    ),
    kind: TakenBackKind.annotateKey({
      description: "What was taken back: accepts, Replaces or Keep-stored, keeps of one of two, undone fixes"
    }),
    count: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({ description: "How many rows had one taken back" }),
    rows: S.Array(RowId)
      .check(S.isMaxLength(takenBackRowsNamed))
      .annotateKey({ description: "The first rows, in the file's order; `count` says how many there are in all" }),
    saved: S.Record(RowId, S.Int.check(S.isGreaterThanOrEqualTo(0)))
      .check(S.isMaxProperties(takenBackRowsNamed))
      .pipe(
        absentAsNone({
          description:
            "For each row in `rows`, the draft's revision the stored decision the match took the part from was saved at: which decision it was, since a match never changes it and every save of another decision does. Left out on an entry stored before this was kept: such an entry cannot say whose decision it took from"
        })
      )
  }).annotate({
    identifier: "MatchTakeBack",
    description: "Decisions of one kind a match of one field took back from what was stored, with the rows"
  })
) {}
/** `MatchTakeBack` on the wire. */
export declare namespace MatchTakeBack {
  export interface Encoded {
    readonly revision: number
    readonly by: string
    readonly field: Field.Encoded
    readonly matched?: Field.Encoded
    readonly reads?: boolean
    readonly kind: TakenBackKind.Encoded
    readonly count: number
    readonly rows: ReadonlyArray<string>
    readonly saved?: { readonly [rowId: string]: number }
  }
}

/** An item an import created that someone changed afterwards: what it is, who changed it last and when. */
export class ChangedItem extends S.Opaque<ChangedItem, { readonly brand: unique symbol }>()(
  S.Struct({
    sku: S.String.annotateKey({ description: "The item's SKU" }),
    name: S.String.annotateKey({ description: "The item's name, for the list" }),
    changedBy: S.String.pipe(
      nullAsNone({
        description:
          "Who changed it last: the member's name as it was then, for the screen. Not an id; null when that was not stored"
      })
    ),
    changedAt: Instant.pipe(nullAsNone({ description: "When it was last changed; null when that was not stored" }))
  }).annotate({ identifier: "ChangedItem", description: "An item changed after the import that created it" })
) {}
/** `ChangedItem` on the wire. */
export declare namespace ChangedItem {
  export interface Encoded {
    readonly sku: string
    readonly name: string
    readonly changedBy: string | null
    readonly changedAt: string | null
  }
}

/** How many changed items a view lists by name; the rest are counted. */
export const changedItemsShown = 20

/**
 * Whether the import can be taken back, and what that would do, worked out from what is stored. A take-back removes
 * the items of the confirms still in force that nobody has changed since (`removable`) and puts back the stored items
 * they replaced that nobody has changed since (`restorable`); an item someone changed is kept, and named. When every
 * such item has changed, nothing can be taken back, and the screen says so.
 */
export class TakeBackState extends S.Opaque<TakeBackState, { readonly brand: unique symbol }>()(
  S.Struct({
    confirms: S.Array(ConfirmId).annotateKey({
      description: "The confirms still in force: what a take-back of the import would reverse"
    }),
    removable: S.Int.annotateKey({ description: "Items of those confirms still as the import created them" }),
    restorable: S.Int.annotateKey({
      description:
        "Stored items those confirms replaced that are still as the replace left them: a take-back puts back their values from before"
    }),
    changed: S.Array(ChangedItem).annotateKey({
      description: `Items those confirms created or replaced that someone changed since, at most ${changedItemsShown}: a take-back keeps them`
    }),
    changedCount: S.Int.annotateKey({ description: "How many items of those confirms changed since, in all" }),
    kept: S.Array(ChangedItem).annotateKey({
      description: `Items an earlier take-back of this import kept because they had changed, at most ${changedItemsShown}`
    }),
    keptCount: S.Int.annotateKey({ description: "How many items earlier take-backs kept, in all" })
  }).annotate({ identifier: "TakeBackState", description: "What taking the import back would do now" })
) {}
/** `TakeBackState` on the wire. */
export declare namespace TakeBackState {
  export interface Encoded {
    readonly confirms: ReadonlyArray<string>
    readonly removable: number
    readonly restorable: number
    readonly changed: ReadonlyArray<ChangedItem.Encoded>
    readonly changedCount: number
    readonly kept: ReadonlyArray<ChangedItem.Encoded>
    readonly keptCount: number
  }
}

/**
 * One file on its way in, without its rows (those are fetched once from `table`, since they never change). While
 * `status` is `open` nothing has been stored as an item.
 */
export class ImportView extends S.Class<ImportView, { readonly brand: unique symbol }>("ImportView")(
  {
    id: ImportId.annotateKey({ description: "The import's id: the id its upload was given" }),
    fileName: S.String.annotateKey({
      description: "The file's name as it was chosen",
      examples: ["items_messy.csv"]
    }),
    status: S.Literals(["open", "imported", "takenBack"]).annotateKey({
      description: "Under review, confirmed, or confirmed and then taken back"
    }),
    startedBy: personName("Who uploaded the file"),
    createdAt: Instant.pipe(S.annotateKey({ description: "When the upload finished and the import began" })),
    rowCount: S.Int.annotateKey({ description: "Data rows the file was uploaded with", examples: [200] }),
    storedItems: S.Array(ItemFields).annotateKey({
      description:
        "The organization's items that share a SKU with a row of this file: the review skips a row that says the same, and asks about one that says something else"
    }),
    mapping: S.Array(ColumnMatch).annotateKey({ description: "Which file column fills each field, and how" }),
    choices: S.Array(MappingChoice).annotateKey({ description: "The matches people made, as the review takes them" }),
    unusedColumns: S.Array(UnusedColumn).annotateKey({
      description: "File columns no field reads, each with how many rows hold a value in it. They are never stored"
    }),
    createdRows: S.Array(S.Int).annotateKey({
      description: "Rows an earlier confirm of this import turned into items: already there when it is opened again"
    }),
    createdIds: S.Array(RowId).annotateKey({
      description:
        "The items an earlier confirm of this import created, by row id (`row-7`, or `row-8.2` for the second item of row 8): what the review counts as already there",
      examples: [[RowId.make("row-7"), RowId.make("row-8.2")]]
    }),
    decisions: SavedDecisions.annotateKey({ description: "The saved draft: what has been decided about each row" }),
    suggestions: S.Array(Suggestion).annotateKey({
      description:
        "The stored suggestions for this import (`suggest` makes them): pass them to the review as `suggestions`, as the server does at the confirm, so each shows as a proposal on its row. A column suggestion is offered for the person to match",
      default: []
    }),
    revision: S.Int.annotateKey({ description: "Goes up with every saved decision, from any screen", examples: [3] }),
    progress: S.Struct({
      needsAtStart: S.Int.annotateKey({ description: "Rows that needed the person when the file was staged" }),
      needs: S.Int.annotateKey({ description: "Rows that still need the person: decision and cannot together" }),
      decision: S.Int.annotateKey({ description: "Rows that wait for a proposal or a choice: Needs a decision" }),
      cannot: S.Int.annotateKey({ description: "Rows that wait for a typed value: Cannot import" }),
      ready: S.Int.annotateKey({ description: "Rows a confirm would write now" }),
      fixedRows: S.Int.annotateKey({ description: "Rows with a value a form-only rule changed, still in force" }),
      fixedCells: S.Int.annotateKey({ description: "Values a form-only rule changed, still in force" }),
      rows: S.Int.annotateKey({ description: "Record rows in the file: every row but blank and total rows" })
    }).annotateKey({ description: "How far the review is: rows that needed the person at first, and now" }),
    result: ImportResult.pipe(
      nullAsNone({ description: "What the confirms did, once there has been one; null before the first" })
    ),
    history: S.Array(ImportEvent).annotateKey({
      description: "Every confirm and take-back of this import, oldest first"
    }),
    takeBack: TakeBackState,
    takenBack: S.Array(MatchTakeBack).annotateKey({
      description:
        "What each match of this open import took back from the stored decisions, oldest first: what a screen names as taken back. Empty once the import is confirmed",
      default: []
    })
  },
  {
    description:
      "One file on its way in, without its rows (those are fetched once from `table`, since they never change)"
  }
) {}
/** `ImportView` on the wire. */
export declare namespace ImportView {
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly status: "open" | "imported" | "takenBack"
    readonly startedBy: string
    readonly createdAt: string
    readonly rowCount: number
    readonly storedItems: ReadonlyArray<ItemFields.Encoded>
    readonly mapping: ReadonlyArray<ColumnMatch.Encoded>
    readonly choices: ReadonlyArray<MappingChoice.Encoded>
    readonly unusedColumns: ReadonlyArray<UnusedColumn.Encoded>
    readonly createdRows: ReadonlyArray<number>
    readonly createdIds: ReadonlyArray<string>
    readonly decisions: SavedDecisions.Encoded
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
    readonly revision: number
    readonly progress: {
      readonly needsAtStart: number
      readonly needs: number
      readonly decision: number
      readonly cannot: number
      readonly ready: number
      readonly fixedRows: number
      readonly fixedCells: number
      readonly rows: number
    }
    readonly result: ImportResult.Encoded | null
    readonly history: ReadonlyArray<ImportEvent.Encoded>
    readonly takeBack: TakeBackState.Encoded
    readonly takenBack: ReadonlyArray<MatchTakeBack.Encoded>
  }
}

/**
 * What a request for suggestions did: what it stored this time, everything now stored for the import, who answered
 * (a model, or the rules with the reason no model did) and what happened in past-tense lines. Nothing in it has
 * changed a row: each suggestion waits in the review for the person.
 */
export class SuggestOutcome extends S.Opaque<SuggestOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    made: S.Array(Suggestion).annotateKey({
      description: "The suggestions this request stored; empty when it added none"
    }),
    suggestions: S.Array(Suggestion).annotateKey({
      description: "Every suggestion now stored for the import: what `ImportView.suggestions` holds from now on"
    }),
    answeredBy: AnsweredBy,
    lines: S.Array(S.String).annotateKey({
      description: "What happened, in the past tense with real counts, for the person",
      examples: [["Suggested 2 names", "Suggested 2 categories"]]
    })
  }).annotate({
    identifier: "SuggestOutcome",
    description: "What a request for suggestions did: what it stored, who answered and what happened, in lines"
  })
) {}
/** `SuggestOutcome` on the wire. */
export declare namespace SuggestOutcome {
  export interface Encoded {
    readonly made: ReadonlyArray<Suggestion.Encoded>
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
    readonly answeredBy: AnsweredBy.Encoded
    readonly lines: ReadonlyArray<string>
  }
}

/**
 * How many open imports the first screen is sent in full. Each one is sent with its review worked out (the same
 * review the screen runs, over every row of the file), so the list is capped and the rest are only counted.
 */
export const openImportsShown = 5

/** The organization's imports nobody has confirmed yet, so the first screen can offer to continue or remove each. */
export class OpenImports extends S.Opaque<OpenImports, { readonly brand: unique symbol }>()(
  S.Struct({
    views: S.Array(ImportView).annotateKey({
      description: `The open imports, newest first, at most ${openImportsShown}`
    }),
    older: S.Int.annotateKey({
      description: "How many more open imports there are, older than those in views. Zero when every one is shown"
    })
  }).annotate({
    identifier: "OpenImports",
    description:
      "The organization's imports nobody has confirmed yet, so the first screen can offer to continue or remove each"
  })
) {}
/** `OpenImports` on the wire. */
export declare namespace OpenImports {
  export interface Encoded {
    readonly views: ReadonlyArray<ImportView.Encoded>
    readonly older: number
  }
}

/** How many past imports the first screen and the activity view are sent. The rest are counted. */
export const pastImportsShown = 50

/**
 * One import that was confirmed at least once, as a list shows it so the person can open its result again: the file,
 * who confirmed it last and when, and how many of its items are stored now, counted from the items themselves.
 */
export class PastImport extends S.Opaque<PastImport, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId.annotateKey({ description: "The import's id: its result is at `/?import=<id>&step=result`" }),
    fileName: S.String.annotateKey({ description: "The file it came from", examples: ["items_messy.csv"] }),
    rowCount: S.Int.annotateKey({ description: "The rows of the file", examples: [200] }),
    status: S.Literals(["open", "imported", "takenBack"]).annotateKey({
      description:
        "imported: confirmed and in force; takenBack: its last confirm was taken back; open: confirmed once, then opened again to finish the rows it left out"
    }),
    confirmedByName: personName("Who confirmed it last"),
    confirmedAt: Instant.pipe(S.annotateKey({ description: "When it was confirmed last" })),
    items: S.Int.annotateKey({
      description: "How many items in the system came from this import now, counted from the stored items",
      examples: [155]
    }),
    notImported: S.Int.annotateKey({ description: "Rows its last confirm did not import", examples: [45] })
  }).annotate({
    identifier: "PastImport",
    description: "One import that was confirmed at least once, so its result can be opened again"
  })
) {}
/** `PastImport` on the wire. */
export declare namespace PastImport {
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly rowCount: number
    readonly status: "open" | "imported" | "takenBack"
    readonly confirmedByName: string
    readonly confirmedAt: string
    readonly items: number
    readonly notImported: number
  }
}

/** The organization's confirmed imports, newest first, and how many older ones were left out. */
export class PastImports extends S.Opaque<PastImports, { readonly brand: unique symbol }>()(
  S.Struct({
    imports: S.Array(PastImport).annotateKey({
      description: `The confirmed imports, last confirmed first, at most ${pastImportsShown}`
    }),
    older: S.Int.annotateKey({ description: "How many more there are, older than those listed. Zero when all are" })
  }).annotate({ identifier: "PastImports", description: "The organization's confirmed imports, newest first" })
) {}
/** `PastImports` on the wire. */
export declare namespace PastImports {
  export interface Encoded {
    readonly imports: ReadonlyArray<PastImport.Encoded>
    readonly older: number
  }
}

/** One changed value of an imported row as the activity view shows it: the file it came from, when, and who. */
export class ChangeRecord extends S.Opaque<ChangeRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportId.annotateKey({ description: "The import that wrote the value" }),
    fileName: S.String.annotateKey({ description: "That import's file" }),
    rowNumber: S.Int.annotateKey({ description: "The row of the file, as Excel numbers it" }),
    part: S.Int.pipe(
      absentAsNone({
        description:
          "Which of its row's items the value went into (1, 2, ...), when the row holds several; left out for a row that is one item"
      })
    ),
    sku: S.String.annotateKey({ description: "The SKU of the item the value went into" }),
    change: Change.pipe(
      S.annotateKey({ description: "The value that differs from the file, and how it came to stand" })
    ),
    decidedByName: S.String.pipe(
      nullAsNone({ description: "The member who accepted or typed it; null for a value a rule applied" })
    ),
    createdAt: Instant.pipe(S.annotateKey({ description: "When the import wrote it" })),
    takenBack: S.Boolean.annotateKey({
      description:
        "True when the import was taken back and the item this value went into was removed with it, or, for a stored item it replaced, put back as it was"
    })
  }).annotate({ identifier: "ChangeRecord", description: "One value an import wrote that differs from its file" })
) {}
/** `ChangeRecord` on the wire. */
export declare namespace ChangeRecord {
  export interface Encoded {
    readonly importId: string
    readonly fileName: string
    readonly rowNumber: number
    readonly part?: number
    readonly sku: string
    readonly change: Change.Encoded
    readonly decidedByName: string | null
    readonly createdAt: string
    readonly takenBack: boolean
  }
}
