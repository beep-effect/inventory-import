/**
 * Where `DraftRows` writes what one import's review says: each row's decision as it reads now, the history of every
 * act on a row, the parts a match took back, the import's place, and the facts it reads them from. Read as a
 * namespace named `DraftStore`. It speaks the model's own words: a decision is the contract's `RowDecision`, a change
 * is the import's number for it, and the texts an act carries (a decision's flags, a group's patch and rows, the
 * columns) are kept as the events say them. What the stored tables make of any of it is the adapter's, at its layer.
 * Each write carries the place of the event it came from, so a write handed twice is written once: on D1 a marker row
 * keyed by that place, every other statement conditional on its absence (decision 18).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/Decision.payload"
import { RowDecision } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ItemFields } from "@inventory/catalog-contract/Item/Item.read"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/Suggestion.read"

import { Columns } from "../Import/values/Columns.value.ts"
import { StagedFileName } from "../Import/values/StagedFileName.value.ts"
import { TakenBack } from "../Import/values/TakenBack.value.ts"
import { Change } from "../values/Change.value.ts"
import { Flags } from "../values/Flags.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { Label } from "../values/Label.value.ts"
import { Patch } from "../values/Patch.value.ts"
import { RowKey } from "../values/RowKey.id.ts"
import { Rows } from "../values/Rows.value.ts"
import { Step } from "../values/Step.value.ts"

/**
 * Where an import stands, as its place says: open, imported, taken back, or removed.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftStanding = LiteralKit(["open", "imported", "takenBack", "removed"]).annotate({
  identifier: "DraftStanding",
  description: "Where an import stands at its place: open, imported, taken back, or removed"
})
/**
 * The decoded value of `DraftStanding`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftStanding = typeof DraftStanding.Type
/**
 * The encoded value of `DraftStanding`, written out.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftStanding {
  export type Encoded = "open" | "imported" | "takenBack" | "removed"
}

/**
 * Where an event is in its stream: the stream and the event's number in it. A write is made once for each.
 *
 * @category models
 * @since 0.0.0
 */
export class InputPlace extends S.Opaque<InputPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    stream: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({ description: "The stream of the import or of the act on a group" })
    ),
    seq: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The event's number in that stream, from 1" })
    )
  }).annotate({ description: "Where an event is in its stream: what makes each write happen once" })
) {}
/**
 * The encoded side of `InputPlace`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace InputPlace {
  export interface Encoded {
    readonly stream: string
    readonly seq: number
  }
}

/**
 * **Details**
 *
 * One thing an import's events said that `DraftRows` reads its rows from, told by `_tag`. Each is keyed by what it is
 * of (a matching, a row's act, a group's step, a change), so the same fact kept twice is one fact, and the rows read
 * from a set of facts do not depend on the order they came in:
 *
 * - `Matched`: what filled each field from one matching on; the staging's is matching 0, at change 0.
 * - `Own`: one act on one row (`act`), and the row's own decision after it: the change it holds (0 for none), whose it
 *   is, the matching it was made on, and its flags.
 * - `Group`: one act on a group of rows, by its step: its change, whose it is, the matching, its patch and its rows.
 * - `Undone`: the act on a group of that step was taken back by `change`.
 * - `Counted`: the import counted `change`; `group` when it counted an act on a group, whose rows come on the group.
 * - `Stood`: where the import stood from `change` on.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftFact = S.TaggedUnion({
  Matched: {
    matching: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The import's matching: 0 as staged, one more at each match" })
    ),
    change: Change.pipe(S.annotateKey({ description: "The change that recorded the match; 0 for the staging" })),
    columns: Columns.pipe(S.annotateKey({ description: "Which column fills each field, as the event says it" }))
  },
  Own: {
    row: RowKey.pipe(S.annotateKey({ description: "The row acted on" })),
    act: Change.pipe(S.annotateKey({ description: "The change of the act" })),
    holds: Change.pipe(S.annotateKey({ description: "The change of the decision the row holds after it; 0 for none" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made that decision" })),
    madeOn: S.Int.pipe(S.annotateKey({ description: "The import's matching that decision was made on" })),
    flags: Flags.pipe(S.annotateKey({ description: "That decision, as its flags' text" }))
  },
  Group: {
    step: Step.pipe(S.annotateKey({ description: "The step that names the group" })),
    change: Change.pipe(S.annotateKey({ description: "The change that recorded it" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made it" })),
    madeOn: S.Int.pipe(S.annotateKey({ description: "The import's matching it was made on" })),
    patch: Patch.pipe(S.annotateKey({ description: "What it does to each of its rows, as one text" })),
    rows: Rows.pipe(S.annotateKey({ description: "The rows it names, as one text" }))
  },
  Undone: {
    step: Step.pipe(S.annotateKey({ description: "The step that names the group taken back" })),
    change: Change.pipe(S.annotateKey({ description: "The change that took it back" }))
  },
  Counted: {
    change: Change.pipe(S.annotateKey({ description: "A change the import counted" })),
    group: S.Boolean.pipe(S.annotateKey({ description: "Whether it counted an act on a group, not its undo" }))
  },
  Stood: {
    change: Change.pipe(S.annotateKey({ description: "The change from which the import stood so" })),
    standing: DraftStanding
  }
}).annotate({ description: "One thing an import's events said that its rows are read from" })
/**
 * The decoded value of `DraftFact`. Branch with `DraftFact.match`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftFact = typeof DraftFact.Type
/**
 * The cases of `DraftFact`, each under its tag, and each one's encoded side.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftFact {
  export type Matched = Extract<DraftFact, { readonly _tag: "Matched" }>
  export namespace Matched {
    export interface Encoded {
      readonly _tag: "Matched"
      readonly matching: number
      readonly change: number
      readonly columns: string
    }
  }
  export type Own = Extract<DraftFact, { readonly _tag: "Own" }>
  export namespace Own {
    export interface Encoded {
      readonly _tag: "Own"
      readonly row: string
      readonly act: number
      readonly holds: number
      readonly by: string
      readonly madeOn: number
      readonly flags: string
    }
  }
  export type Group = Extract<DraftFact, { readonly _tag: "Group" }>
  export namespace Group {
    export interface Encoded {
      readonly _tag: "Group"
      readonly step: string
      readonly change: number
      readonly by: string
      readonly madeOn: number
      readonly patch: string
      readonly rows: string
    }
  }
  export type Undone = Extract<DraftFact, { readonly _tag: "Undone" }>
  export namespace Undone {
    export interface Encoded {
      readonly _tag: "Undone"
      readonly step: string
      readonly change: number
    }
  }
  export type Counted = Extract<DraftFact, { readonly _tag: "Counted" }>
  export namespace Counted {
    export interface Encoded {
      readonly _tag: "Counted"
      readonly change: number
      readonly group: boolean
    }
  }
  export type Stood = Extract<DraftFact, { readonly _tag: "Stood" }>
  export namespace Stood {
    export interface Encoded {
      readonly _tag: "Stood"
      readonly change: number
      readonly standing: DraftStanding.Encoded
    }
  }
  export type Encoded = Matched.Encoded | Own.Encoded | Group.Encoded | Undone.Encoded | Counted.Encoded | Stood.Encoded
}

/**
 * **Details**
 *
 * One row's decision as it reads now: its own decision, then each act on a group in force over it, without the parts a
 * match took back (`outOfForce`). `holds` and `by` name the act that last shaped it: the latest group in force laid
 * over the row, else the row's own decision.
 *
 * **Gotchas**
 *
 * `decision` carries no key annotation: annotating it rebuilds the contract's schema, which is a transformation.
 *
 * @category models
 * @since 0.0.0
 */
export class DecisionRow extends S.Opaque<DecisionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowKey.pipe(S.annotateKey({ description: "The row" })),
    decision: RowDecision,
    holds: Change.pipe(S.annotateKey({ description: "The change of the act that last shaped it" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made that act" }))
  }).annotate({ description: "One row's decision as it reads now, and whose act last shaped it" })
) {}
/**
 * The encoded side of `DecisionRow`: the same fields, the decision as its flags.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DecisionRow {
  export interface Encoded {
    readonly row: string
    readonly decision: RowDecisionFlags.Encoded
    readonly holds: number
    readonly by: string
  }
}

/**
 * **Details**
 *
 * One act on one row, as the import counted it: its change and step, the row, what the act was called, the decision
 * the row holds after it with whose it is and its flags, who acted, and the matching. An undo names the decision it
 * put back under its maker (`by`), and the person who pressed it as `actor`.
 *
 * @category models
 * @since 0.0.0
 */
export class HistoryRow extends S.Opaque<HistoryRow, { readonly brand: unique symbol }>()(
  S.Struct({
    change: Change.pipe(S.annotateKey({ description: "The change of the act" })),
    step: Step.pipe(S.annotateKey({ description: "The step it was pressed in" })),
    row: RowKey.pipe(S.annotateKey({ description: "The row acted on" })),
    label: Label.pipe(S.annotateKey({ description: "What the act was called on screen" })),
    holds: Change.pipe(S.annotateKey({ description: "The change of the decision the row holds after it; 0 for none" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made that decision" })),
    actor: S.String.pipe(S.annotateKey({ description: "The member who pressed the act" })),
    flags: Flags.pipe(S.annotateKey({ description: "That decision, as its flags' text" })),
    madeOn: S.Int.pipe(S.annotateKey({ description: "The import's matching that decision was made on" }))
  }).annotate({ description: "One act on one row, as the import counted it" })
) {}
/**
 * The encoded side of `HistoryRow`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace HistoryRow {
  export interface Encoded {
    readonly change: number
    readonly step: string
    readonly row: string
    readonly label: string
    readonly holds: number
    readonly by: string
    readonly actor: string
    readonly flags: string
    readonly madeOn: number
  }
}

/**
 * The import's place: the last change every input of which has been written, and where the import stood there. An act
 * on a group is two events, the import's count and the group's rows, and the place passes its change only once both
 * are written.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftPlace extends S.Opaque<DraftPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    change: Change.pipe(S.annotateKey({ description: "The last change written whole; 0 as staged" })),
    standing: DraftStanding
  }).annotate({ description: "The last change of an import written whole, and where the import stood there" })
) {}
/**
 * The encoded side of `DraftPlace`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftPlace {
  export interface Encoded {
    readonly change: number
    readonly standing: DraftStanding.Encoded
  }
}

/**
 * The line written when the file is staged. The adapter looks up the member's name when writing it.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftUploadActivity extends S.Opaque<DraftUploadActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.annotateKey({ description: "The member who staged the file" }),
    action: S.Literal("Uploaded a file").annotateKey({ description: "The title shown in Activity" }),
    detail: S.String.annotateKey({ description: "The staged file name and row count shown in Activity" })
  }).annotate({ description: "The Activity line for a staged upload" })
) {}

/** `DraftUploadActivity` on the wire. */
export declare namespace DraftUploadActivity {
  export interface Encoded {
    readonly by: string
    readonly action: "Uploaded a file"
    readonly detail: string
  }
}

/**
 * What staging writes with the draft's initial place and its Activity line.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftStart extends S.Opaque<DraftStart, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.annotateKey({ description: "The organization the import was staged in" }),
    fileName: StagedFileName.annotateKey({ description: "The file name recorded at staging" }),
    needsAtStart: S.Natural.annotateKey({ description: "Rows that needed a decision when the file was staged" }),
    activity: DraftUploadActivity
  }).annotate({ description: "The draft's starting details and upload Activity" })
) {}

/** `DraftStart` on the wire. */
export declare namespace DraftStart {
  export interface Encoded {
    readonly organizationId: string
    readonly fileName: StagedFileName.Encoded
    readonly needsAtStart: number
    readonly activity: DraftUploadActivity.Encoded
  }
}

/**
 * **Details**
 *
 * What one input of `DraftRows` writes for its import: the facts it adds, the decisions of the rows it touched (and
 * the rows that hold none now), the act it adds to the history, the parts a match took back that it names, and the
 * import's place after it. Staging adds the draft's start and upload Activity to that same write.
 *
 * **Gotchas**
 *
 * `place` and `at` carry no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftWrite extends S.Opaque<DraftWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportKey.pipe(S.annotateKey({ description: "The import written" })),
    start: DraftStart.pipe(S.OptionFromOptionalKey),
    place: InputPlace,
    facts: S.Array(DraftFact).pipe(S.annotateKey({ description: "The facts the input adds" })),
    decisions: S.Array(DecisionRow).pipe(S.annotateKey({ description: "Each touched row's decision as it reads now" })),
    cleared: S.Array(RowKey).pipe(S.annotateKey({ description: "The touched rows that hold no decision now" })),
    history: S.Array(HistoryRow).pipe(S.annotateKey({ description: "The act on a row the input adds" })),
    takenBack: S.Array(TakenBack).pipe(
      S.annotateKey({ description: "The parts a match took back that the input names, the match's place passed" })
    ),
    at: DraftPlace
  }).annotate({ description: "What one input of an import's review writes" })
) {}
/**
 * The encoded side of `DraftWrite`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftWrite {
  export interface Encoded {
    readonly importId: string
    readonly start?: DraftStart.Encoded
    readonly place: InputPlace.Encoded
    readonly facts: ReadonlyArray<DraftFact.Encoded>
    readonly decisions: ReadonlyArray<DecisionRow.Encoded>
    readonly cleared: ReadonlyArray<string>
    readonly history: ReadonlyArray<HistoryRow.Encoded>
    readonly takenBack: ReadonlyArray<TakenBack.Encoded>
    readonly at: DraftPlace.Encoded
  }
}

/**
 * **Details**
 *
 * What `DraftRows` has written of one import, as `ImportReview` reads it: every row that holds a decision, as it reads
 * now, the parts its matches took back, its place and its recorded start. An import nothing was written for has no
 * start, rows or take-backs and its place defaults to change 0, open.
 *
 * **Gotchas**
 *
 * `place` carries no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftRead extends S.Opaque<DraftRead, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: S.Array(DecisionRow).pipe(
      S.annotateKey({ description: "Every row that holds a decision, as it reads" })
    ),
    takenBack: S.Array(TakenBack).pipe(S.annotateKey({ description: "The parts the import's matches took back" })),
    place: DraftPlace,
    start: DraftStart.pipe(S.OptionFromOptionalKey)
  }).annotate({
    description: "The draft's start, its rows, what its matches took back and its place"
  })
) {}
/**
 * The encoded side of `DraftRead`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftRead {
  export interface Encoded {
    readonly decisions: ReadonlyArray<DecisionRow.Encoded>
    readonly takenBack: ReadonlyArray<TakenBack.Encoded>
    readonly place: DraftPlace.Encoded
    readonly start?: DraftStart.Encoded
  }
}

/**
 * What an import's review is compared against when a match is read: its staged file, the organization's stored items
 * under the file's keys, the rows the import itself created, and its suggestions.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftCompared = {
  readonly table: StagedTable
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly createdIds: ReadonlyArray<string>
  readonly suggestions: ReadonlyArray<Suggestion>
}

/**
 * What `DraftStore` does.
 *
 * @category services
 * @since 0.0.0
 */
export interface DraftStoreShape {
  /** The organization of the staged import, including before any act. */
  readonly organizationOf: (importId: ImportKey) => Effect.Effect<O.Option<string>>
  /** The facts earlier inputs of the import wrote, in any order. */
  readonly facts: (importId: ImportKey) => Effect.Effect<ReadonlyArray<DraftFact>>
  /** What the import's review is compared against. */
  readonly compared: (importId: ImportKey) => Effect.Effect<DraftCompared>
  /** What is written of the import: its start, rows, take-backs and place. */
  readonly read: (importId: ImportKey) => Effect.Effect<DraftRead>
  /** Writes one import's writes, in order, each at most once by its place. */
  readonly write: (writes: ReadonlyArray<DraftWrite>) => Effect.Effect<void>
}

/**
 * Where an import's decisions, their history, what its matches took back and its place are stored, as `DraftRows`
 * writes them.
 *
 * **Details**
 *
 * `write` is handed one import's writes in the order of its inputs, and writes them as one batch: on D1 one batch per
 * import, never across imports. A write whose place was written before writes nothing, so a batch handed twice, whole
 * or in part, leaves what the first left.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot read or write dies, and the host hands the batch again (decision 19).
 *
 * @category services
 * @since 0.0.0
 */
export class DraftStore extends Context.Service<DraftStore, DraftStoreShape>()(
  "@inventory/catalog-domain/Draft/DraftStore.port/DraftStore"
) {}
