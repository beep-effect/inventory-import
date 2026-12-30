/**
 * Where an import is in its life, and the rules that hold of every state of it. Read as a namespace named
 * `ImportState`: `ImportState.State`, `ImportState.Open`, `ImportState.guards.Open`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Types from "effect/Types"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { evolveBy } from "../internal/evolveBy.ts"
import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import { Columns } from "./values/Columns.value.ts"
import { ConfirmPlanHistory, unrecordedPlanHistory } from "./values/ConfirmPlanHistory.value.ts"
import { WithdrawnActs } from "./values/WithdrawnActs.value.ts"

/** Where every count of an open import starts. */
const zero = Effect.succeed(0)
/** No pass of this opening has ended yet. */
const noPass = Effect.succeed("")
/** No choice of this opening was withdrawn yet. */
const noneWithdrawn = Effect.succeed("")
const unrecorded = Effect.succeed(ConfirmPlanHistory.make({ accepted: unrecordedPlanHistory, fenced: "" }))
const decodedPlanHistory = ConfirmPlanHistory.pipe(S.withDecodingDefaultTypeKey(unrecorded))
const planHistory = decodedPlanHistory.pipe(S.withConstructorDefault(unrecorded))

/**
 * What every import that was staged and not removed keeps, whatever its status. `replaced` adds each confirm's
 * `updated`, the sender's count, so an item replaced by two confirms counts twice, and nothing bounds it but what the
 * senders said.
 */
const staged = {
  planHistory,
  organizationId: S.String.pipe(S.annotateKey({ description: "The organization the import belongs to" })),
  rows: S.Natural.pipe(S.annotateKey({ description: "How many rows the file has" })),
  confirms: S.Int.pipe(
    S.annotateKey({
      description:
        "How many times it was confirmed: an act names it, so one made before a confirm is not taken after a reopen"
    })
  ),
  matching: S.Int.pipe(S.annotateKey({ description: "The number of its last match" })),
  columns: Columns.pipe(S.annotateKey({ description: "Which column fills each field" })),
  // Changes are numbered from 1 and 0 is none yet: the change that takes a group back is the next one, and `Undone`
  // refuses an `at` below 1.
  changes: Change.check(S.isGreaterThanOrEqualTo(0)).pipe(
    S.annotateKey({ description: "The number of its last change; 0 before the first" })
  ),
  confirmedAt: Change.pipe(
    S.annotateKey({ description: "The number of the last confirm that stands; 0 when none does" })
  ),
  confirmedPlan: S.String.pipe(
    S.annotateKey({ description: "The staged plan id of the last confirm that stands" }),
    S.OptionFromOptionalKey
  ),
  writtenAt: Change.pipe(
    S.annotateKey({ description: "The change of the most recent confirm marked written; 0 when none stands" }),
    S.withDecodingDefaultTypeKey(zero)
  ),
  tookBackAt: Change.pipe(
    S.annotateKey({ description: "The change of the import's last take-back; 0 when there was none" }),
    S.withDecodingDefaultTypeKey(zero)
  ),
  walkedAt: Change.pipe(
    S.annotateKey({
      description: "The change of the last take-back whose walk of its items is recorded; 0 when none is"
    }),
    S.withDecodingDefaultTypeKey(zero)
  ),
  inForce: S.Natural.pipe(
    S.annotateKey({
      description: "Items its confirms created that are in force, those its earlier take-backs kept included"
    })
  ),
  keptEarlier: S.Natural.pipe(
    S.annotateKey({
      description: "Items in force that earlier take-backs kept: no later take-back reaches them, so they stay in force"
    }),
    S.withDecodingDefaultTypeKey(zero)
  ),
  replaced: S.Natural.pipe(
    S.annotateKey({
      description: "Replacements its confirms made that were not put back: a count of replacements, not of items"
    })
  ),
  standing: S.Natural.pipe(S.annotateKey({ description: "Its confirms not taken back" })),
  lastGroup: Change.pipe(
    S.annotateKey({ description: "The number of the last act on a group, its undo included; 0 when there was none" })
  ),
  topGroup: Change.pipe(
    S.annotateKey({ description: "The change of the last group still in force; 0 when there is none" })
  )
}

/** The fields shared by staged imports on the wire. */
declare namespace Staged {
  export interface Encoded {
    readonly planHistory?: ConfirmPlanHistory.Encoded
    readonly organizationId: string
    readonly rows: number
    readonly confirms: number
    readonly matching: number
    readonly columns: Columns.Encoded
    readonly changes: Change.Encoded
    readonly confirmedAt: Change.Encoded
    readonly confirmedPlan?: string
    readonly writtenAt?: Change.Encoded
    readonly tookBackAt?: Change.Encoded
    readonly walkedAt?: Change.Encoded
    readonly inForce: number
    readonly keptEarlier?: number
    readonly replaced: number
    readonly standing: number
    readonly lastGroup: Change.Encoded
    readonly topGroup: Change.Encoded
  }
}

/**
 * An import no file was staged for
 *
 * **Details**
 *
 * It is the aggregate's initial state, and the only one `StageImport` accepts.
 *
 * **Example** (Start an import with no file)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const initial = ImportState.Unstaged.make({})
 *
 * initial.status // => "Unstaged"
 * ```
 *
 * @see {@link Unstaged.Encoded} for the `status` field
 * @category models
 */
export class Unstaged extends S.Opaque<Unstaged, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Unstaged")
  }).pipe($I.annotate("Unstaged", { description: "An import no file was staged for" }))
) {}
export declare namespace Unstaged {
  /**
   * The `Unstaged` shape as it is encoded.
   *
   * @see {@link Unstaged} for the schema that checks the `status` field
   * @category models
   */
  export interface Encoded {
    readonly status: "Unstaged"
  }
}

/**
 * An import that is open for review
 *
 * **Details**
 *
 * Staging names its organization, its rows and its columns; every count starts at zero, so `Open.make` of those
 * three is a staged import. `suggestions` counts this opening only: a reopen starts it at zero again. `passAt` is the
 * number of the suggestion whose pass is being worked out, and 0 when none is; `lastPass` is what the last pass of this
 * opening did, as the text `PassOutcome` reads.
 *
 * `withdrawn` is every choice withdrawn in this opening (`WithdrawnActs`), and only of this opening: a reopen starts it
 * empty, since a confirm raised `confirms` and a choice made before it is refused by its `opening` from then on. None
 * is dropped while its choice could still arrive. Each takes about 80 characters, and no limit is set.
 *
 * **Example** (Stage an import with its counts at zero)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const staged = ImportState.Open.make({ organizationId: "org-1", rows: 120, columns: "sku=A;name=B" })
 *
 * staged.status // => "Open"
 * staged.changes // => 0
 * staged.confirms // => 0
 * staged.suggestions // => 0
 * ```
 *
 * @see {@link Open.Encoded} for fields such as `status` and `suggestions`
 * @category models
 */
export class Open extends S.Opaque<Open, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Open"),
    ...staged,
    planHistory: decodedPlanHistory.pipe(
      S.withConstructorDefault(Effect.succeed(ConfirmPlanHistory.make({ accepted: "", fenced: "" })))
    ),
    confirms: staged.confirms.pipe(S.withConstructorDefault(zero)),
    matching: staged.matching.pipe(S.withConstructorDefault(zero)),
    changes: staged.changes.pipe(S.withConstructorDefault(zero)),
    confirmedAt: staged.confirmedAt.pipe(S.withConstructorDefault(zero)),
    confirmedPlan: staged.confirmedPlan.pipe(S.withConstructorDefault(Effect.succeedNone)),
    writtenAt: staged.writtenAt.pipe(S.withConstructorDefault(zero)),
    tookBackAt: staged.tookBackAt.pipe(S.withConstructorDefault(zero)),
    walkedAt: staged.walkedAt.pipe(S.withConstructorDefault(zero)),
    inForce: staged.inForce.pipe(S.withConstructorDefault(zero)),
    keptEarlier: staged.keptEarlier.pipe(S.withConstructorDefault(zero)),
    replaced: staged.replaced.pipe(S.withConstructorDefault(zero)),
    standing: staged.standing.pipe(S.withConstructorDefault(zero)),
    lastGroup: staged.lastGroup.pipe(S.withConstructorDefault(zero)),
    topGroup: staged.topGroup.pipe(S.withConstructorDefault(zero)),
    pendingCreates: S.Natural.pipe(
      S.annotateKey({ description: "The last standing confirm's planned creates while writes are pending" }),
      S.withConstructorDefault(zero),
      S.withDecodingDefaultTypeKey(zero)
    ),
    pendingUpdates: S.Natural.pipe(
      S.annotateKey({ description: "The last standing confirm's planned replacements while writes are pending" }),
      S.withConstructorDefault(zero),
      S.withDecodingDefaultTypeKey(zero)
    ),
    suggestions: S.Natural.pipe(
      S.annotateKey({ description: "How many suggestions were recorded in this opening" }),
      S.withConstructorDefault(zero)
    ),
    // A pass is numbered by the suggestion that asked for it, from 1, and 0 is none running: no state holds an Option.
    passAt: S.Natural.pipe(
      S.annotateKey({ description: "The number of the suggestion whose pass is running; 0 when none runs" }),
      S.withConstructorDefault(zero),
      S.withDecodingDefaultTypeKey(zero)
    ),
    lastPass: S.String.pipe(
      S.annotateKey({
        description: "What the last pass of this opening did, as one text; empty before the first one ends"
      }),
      S.withConstructorDefault(noPass),
      S.withDecodingDefaultTypeKey(noPass)
    ),
    withdrawn: WithdrawnActs.pipe(
      S.annotateKey({
        description: "The choices withdrawn in this opening, each member's own, as one text; empty before the first"
      }),
      S.withConstructorDefault(noneWithdrawn),
      S.withDecodingDefaultTypeKey(noneWithdrawn)
    )
  }).pipe($I.annotate("Open", { description: "An import that is open for review" }))
) {
  static readonly is = S.is(this)
}
export declare namespace Open {
  /**
   * The `Open` shape as it is encoded.
   *
   * @see {@link Open} for the schema that checks fields such as `status` and `suggestions`
   * @category models
   */
  export interface Encoded extends Staged.Encoded {
    readonly status: "Open"
    readonly suggestions: number
    readonly passAt?: number
    readonly lastPass?: string
    readonly withdrawn?: WithdrawnActs.Encoded
    readonly pendingCreates?: number
    readonly pendingUpdates?: number
  }
}

/**
 * An import that was confirmed: what its confirm did with each row
 *
 * **Gotchas**
 *
 * No count has a constructor default: each is carried from the state before, so a field left out of `make` is a type
 * error, not a silent zero.
 *
 * @see {@link Imported.Encoded} for fields such as `status` and `created`
 * @category models
 */
export class Imported extends S.Opaque<Imported, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Imported"),
    ...staged,
    created: S.Natural.pipe(S.annotateKey({ description: "Rows its confirm created an item for" })),
    updated: S.Natural.pipe(S.annotateKey({ description: "Rows its confirm replaced an item with" })),
    already: S.Natural.pipe(S.annotateKey({ description: "Rows whose item was already as the file says" })),
    notImported: S.Natural.pipe(S.annotateKey({ description: "Rows its confirm did not import" }))
  }).pipe($I.annotate("Imported", { description: "An import that was confirmed: what its confirm did with each row" }))
) {}
export declare namespace Imported {
  /**
   * The `Imported` shape as it is encoded.
   *
   * @see {@link Imported} for the schema that checks fields such as `status` and `created`
   * @category models
   */
  export interface Encoded extends Staged.Encoded {
    readonly status: "Imported"
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
  }
}

/**
 * An import that was taken back: what was removed and what was kept
 *
 * **Details**
 *
 * Only a take-back of a confirmed import leads here; a take-back of an open import leaves it open. Nothing stands
 * after it, and what is in force is what it kept with what the take-backs before it kept.
 *
 * **Gotchas**
 *
 * No count has a constructor default: each is carried from the state before, so a field left out of `make` is a type
 * error, not a silent zero.
 *
 * @see {@link TakenBack.Encoded} for fields such as `status` and `removed`
 * @category models
 */
export class TakenBack extends S.Opaque<TakenBack, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("TakenBack"),
    ...staged,
    removed: S.Natural.pipe(S.annotateKey({ description: "Items the take-back removed" })),
    kept: S.Natural.pipe(S.annotateKey({ description: "Items the take-back kept in force" }))
  }).pipe(
    $I.annotate("ImportStateTakenBack", {
      description: "An import that was taken back: what was removed and what was kept"
    })
  )
) {}
export declare namespace TakenBack {
  /**
   * The `TakenBack` shape as it is encoded.
   *
   * @see {@link TakenBack} for the schema that checks fields such as `status` and `removed`
   * @category models
   */
  export interface Encoded extends Staged.Encoded {
    readonly status: "TakenBack"
    readonly removed: number
    readonly kept: number
  }
}

/**
 * An import that was removed
 *
 * **Details**
 *
 * It keeps its organization and plan history, and no step leaves it.
 *
 * **Example** (Remove an import, keeping its organization)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const removed = ImportState.Removed.make({ organizationId: "org-1" })
 *
 * removed.status // => "Removed"
 * removed.organizationId // => "org-1"
 * ```
 *
 * @see {@link Removed.Encoded} for fields such as `status` and `planHistory`
 * @category models
 */
export class Removed extends S.Opaque<Removed, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Removed"),
    planHistory: staged.planHistory,
    organizationId: staged.organizationId
  }).pipe($I.annotate("ImportStateRemoved", { description: "An import that was removed" }))
) {}
export declare namespace Removed {
  /**
   * The `Removed` shape as it is encoded.
   *
   * @see {@link Removed} for the schema that checks fields such as `status` and `planHistory`
   * @category models
   */
  export interface Encoded {
    readonly status: "Removed"
    readonly planHistory?: ConfirmPlanHistory.Encoded
    readonly organizationId: string
  }
}

/**
 * Where one import is in its life, with its counts and the number of its last change
 *
 * **Details**
 *
 * The cases are told by `status`. Whatever its status, a staged import that was not removed holds the number of its
 * last act on a group and of the last group still in force.
 *
 * **Example** (Say where an import is)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const summary = ImportState.State.match({
 *   Unstaged: () => "no file",
 *   Open: (open) => `open at change ${open.changes}`,
 *   Imported: (imported) => `${imported.created} created`,
 *   TakenBack: (takenBack) => `${takenBack.removed} removed`,
 *   Removed: () => "removed"
 * })
 *
 * summary(ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })) // => "open at change 0"
 * summary(ImportState.Unstaged.make({})) // => "no file"
 * ```
 *
 * @see {@link State.Encoded} for the input alternatives including `Unstaged.Encoded` and `Open.Encoded`
 * @category models
 */
export const State = S.Union([Unstaged, Open, Imported, TakenBack, Removed]).pipe(
  $I.annotate("ImportState", {
    description: "Where one import is in its life, with its counts and the number of its last change"
  }),
  S.toTaggedUnion("status"),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    is: S.is(schema)
  }))
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The `State` shape as it is encoded.
   *
   * @see {@link State} for the schema that distinguishes the cases including `Unstaged.Encoded` and `Open.Encoded`
   * @category models
   */
  export type Encoded = Unstaged.Encoded | Open.Encoded | Imported.Encoded | TakenBack.Encoded | Removed.Encoded
}
/**
 * The guards of `State`, one per case, so the file read as a namespace reads as the state does:
 * `ImportState.guards.Open(s)`.
 *
 * **Details**
 *
 * Each guard checks the whole case against its schema, not only `status`.
 *
 * **Example** (Tell a state's case)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const s: ImportState.State = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 *
 * ImportState.guards.Open(s) // => true
 * ImportState.isAnyOf(["Imported", "TakenBack"])(s) // => false
 *
 * if (ImportState.guards.Open(s)) {
 *   s.suggestions // => 0
 * }
 * ```
 *
 * @category predicates
 */
export const guards = State.guards

/**
 * An event's `evolve` that changes only an open import: `f` gives the state after the event from the open import
 * before it, and any other state is left as it was.
 *
 * @category combinators
 */
export const whileOpen = <Event>(
  f: (s: Open, e: Event) => State
): { (e: Event): (s: State) => State; (s: State, e: Event): State } =>
  evolveBy((s: State, e: Event): State => (guards.Open(s) ? f(s, e) : s))
/**
 * The schemas of `State`'s cases, by status.
 *
 * @category models
 */
export const cases = State.cases
/**
 * Whether a state is any of the cases named: `ImportState.isAnyOf(["Imported", "TakenBack"])(s)`.
 *
 * @category predicates
 */
export const isAnyOf = State.isAnyOf

/**
 * Where an import is in its life, as a status
 *
 * **Details**
 *
 * A read takes its status from here so it can only report a case of {@link State}.
 *
 * @see {@link Status.Encoded} for the input alternatives including `"Unstaged"` and `"Open"`
 * @category models
 */
export const Status = LiteralKit(["Unstaged", "Open", "Imported", "TakenBack", "Removed"]).pipe(
  $I.annotate("Status", {
    description: "Where an import is in its life, as a status"
  })
)
export type Status = typeof Status.Type

const statusMatchesState: Types.Equals<Status, State["status"]> = true
void statusMatchesState
export declare namespace Status {
  /**
   * The `Status` shape as it is encoded.
   *
   * @see {@link Status} for the schema that distinguishes the cases including `"Unstaged"` and `"Open"`
   * @category models
   */
  export type Encoded = "Unstaged" | "Open" | "Imported" | "TakenBack" | "Removed"
}

/**
 * Whether a confirm of the import stands: one was made and not taken back since.
 *
 * **Details**
 *
 * `confirmedAt` is the number of the last confirm that stands, and 0 says none does: a change is numbered from 1. A
 * reopened import still has its confirm standing; an import no file was staged for, and a removed one, have none.
 * `ImportStatus` gives it to a screen as one of its `computed` readers, so no screen compares the number with 0.
 *
 * **Example** (A confirm stands until it is taken back)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 *
 * ImportState.confirmStands(open) // => false
 * ImportState.confirmStands(ImportState.Open.make({ ...open, changes: 2, confirmedAt: 2 })) // => true
 * ImportState.confirmStands(ImportState.Unstaged.make({})) // => false
 * ```
 *
 * @category predicates
 */
export const confirmStands = (s: State): boolean =>
  !State.guards.Unstaged(s) && !State.guards.Removed(s) && s.confirmedAt !== 0

/**
 * Whether an act on a group of rows of the import is still in force: one was decided and not taken back since.
 *
 * **Details**
 *
 * `topGroup` is the change of the last group still in force, and 0 says there is none. An import no file was staged
 * for, and a removed one, have none. It says nothing of which group that is, nor whether its sender may take it
 * back: an undo is still decided by `UndoGroup`.
 *
 * **Example** (A group is in force once one is counted)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 *
 * ImportState.hasGroupInForce(open) // => false
 * ImportState.hasGroupInForce(ImportState.Open.make({ ...open, changes: 1, lastGroup: 1, topGroup: 1 })) // => true
 * ```
 *
 * @category predicates
 */
export const hasGroupInForce = (s: State): boolean =>
  !State.guards.Unstaged(s) && !State.guards.Removed(s) && s.topGroup !== 0

/**
 * Whether the items of the import's last take-back are still being walked: the take-back is recorded, and what its walk
 * did to the items is not yet.
 *
 * **Details**
 *
 * `tookBackAt` is the change of the last take-back and `walkedAt` the change of the last one whose walk is recorded,
 * each 0 for none, so the two differ only while a walk is under way. `ImportStatus` gives it to a screen as one of its
 * `computed` readers, so the Result step can say the import is being taken back until the walk's numbers are stored.
 *
 * **Example** (A take-back's items are being walked until its walk is recorded)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 *
 * ImportState.itemsBeingTakenBack(open) // => false
 * ImportState.itemsBeingTakenBack(ImportState.Open.make({ ...open, changes: 2, tookBackAt: 2 })) // => true
 * ImportState.itemsBeingTakenBack(ImportState.Open.make({ ...open, changes: 2, tookBackAt: 2, walkedAt: 2 })) // => false
 * ```
 *
 * @category predicates
 */
export const itemsBeingTakenBack = (s: State): boolean =>
  !State.guards.Unstaged(s) && !State.guards.Removed(s) && s.tookBackAt !== s.walkedAt

/**
 * Whether the import's last confirm is still writing its items: it stands, and its items are not yet marked written.
 *
 * **Details**
 *
 * `confirmedAt` is the change of the last confirm that stands and `writtenAt` the change of the last one marked written
 * (`ItemsWritten`), so the two differ on a confirmed import only while its items are being written. A reopen and a
 * take-back are refused then, and so is another import's confirm that would write one of those items.
 *
 * **Example** (An open import writes no items)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 *
 * ImportState.itemsBeingWritten(open) // => false
 * ImportState.itemsBeingWritten(ImportState.Unstaged.make({})) // => false
 * ```
 *
 * @category predicates
 */
export const itemsBeingWritten = (s: State): boolean => State.guards.Imported(s) && s.writtenAt !== s.confirmedAt

/**
 * Whether suggestions are being worked out for the import: a pass was asked for in this opening and has not ended.
 *
 * **Details**
 *
 * `passAt` is the number of the suggestion whose pass runs, and 0 says none does: a suggestion is numbered from 1.
 * `ImportStatus` gives it to a screen as one of its `computed` readers, so no screen compares the number with 0, and
 * every screen on the import says "Suggesting fixes" while it holds.
 *
 * **Example** (A pass runs from its press until it ends)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 * const asked = SuggestionRecorded.evolve(open, SuggestionRecorded.Event.make({ by: "ana", agent: O.none(), pass: 1 }))
 *
 * ImportState.suggesting(open) // => false
 * ImportState.suggesting(asked) // => true
 * ```
 *
 * @category predicates
 */
export const suggesting = (s: State): boolean => State.guards.Open(s) && s.passAt !== 0

/**
 * A confirmed import's four outcomes add up to the rows in its file, as its command stated them: created, updated,
 * already as the file says, and not imported.
 *
 * @category properties
 */
export const OutcomesAddUpToTheRows = (s: State): boolean =>
  !State.guards.Imported(s) || s.created + s.updated + s.already + s.notImported === s.rows

/**
 * A staged import never has more items in force than its file has rows.
 *
 * @category properties
 */
export const NoMoreInForceThanRows = (s: State): boolean =>
  State.guards.Unstaged(s) || State.guards.Removed(s) || s.inForce <= s.rows

/**
 * What says "taken back" has no confirm standing.
 *
 * @category properties
 */
export const NothingStandsThatWasTakenBack = (s: State): boolean => !State.guards.TakenBack(s) || s.standing === 0

/**
 * What a taken-back import has in force is what its take-back kept, with what the take-backs before it kept.
 *
 * @category properties
 */
export const WhatIsInForceThenIsWhatWasKept = (s: State): boolean =>
  !State.guards.TakenBack(s) || s.inForce === s.keptEarlier + s.kept
