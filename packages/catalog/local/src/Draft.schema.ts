/**
 * A private draft is the reader's immutable head and numbered pieces, with an ordered history of local presses.
 * Only an active prefix is pending. Undo keeps the rest available for Redo on this device.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { memoize } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadChunk, UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { columnsAfter } from "@inventory/catalog-domain/Delivery/ColumnPick.rules"
import { ChoiceHold } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { applyPatch } from "@inventory/catalog-domain/Review/ReviewFold.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { chunkProblem } from "@inventory/catalog-domain/Staging/Upload.rules"
import { FileKind } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

import { $I } from "./internal/identity.ts"

/**
 * An immutable private file ready to review
 *
 * **Details**
 *
 * What the reader gave for a complete CSV, or for one sheet of a workbook, and the private identity shared by its
 * saved file and local records. The name's ending says nothing: a workbook named `.csv` is read as a workbook.
 *
 * @see {@link Source.Encoded} for the shape copied between runtimes.
 * @category models
 */
export class Source extends S.Opaque<Source, { readonly brand: unique symbol }>()(
  S.Struct({
    id: Uuid.annotateKey({ description: "Private file identity, distinct from the upload key" }),
    start: UploadStart,
    chunks: S.Array(UploadChunk).annotateKey({ description: "Every piece in reader order" })
  })
    .check(
      S.makeFilter(
        ({ id, start, chunks }) =>
          id !== start.key &&
          // Only a workbook has sheets, and the draft names the one that was read.
          FileKind.is.Csv(start.head.kind) === O.isNone(start.head.sheet) &&
          A.every(chunks, (piece) => A.every(piece.rows, (row) => row.rowNumber > start.head.headerRowNumber)) &&
          O.isNone(
            chunkProblem({
              rowCount: start.rowCount,
              chunkCount: start.chunkCount,
              fileName: start.head.fileName,
              chunks
            })
          ),
        { expected: "a complete CSV or one sheet of a workbook, with increasing row numbers" }
      )
    )
    .pipe($I.annotate("Source", { description: "An immutable private file ready to review" }))
) {
  /** Reconstitute the domain input without ever applying an edit to a source cell. */
  static readonly table = (source: Source): StagedTable =>
    StagedTable.make(
      Struct.assign(source.start.head, {
        rows: A.flatMap(source.chunks, (part) => part.rows)
      })
    )
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly Head = S.fromJsonString(UploadStart).pipe(withStatics(codecStatics))
  static readonly Piece = S.fromJsonString(UploadChunk).pipe(withStatics(codecStatics))
}
export declare namespace Source {
  /**
   * Reader output in its structured-clone form.
   *
   * @see {@link Source} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly start: UploadStart.Encoded
    readonly chunks: ReadonlyArray<UploadChunk.Encoded>
  }
}

/**
 * One private column choice or cell edit
 *
 * **Details**
 *
 * What the editor chose, with the original cell value for a later comparison.
 *
 * @see {@link Change.Encoded} for the shape copied between runtimes.
 * @category models
 */
export const Change = S.Union([
  S.TaggedStruct("Match", { choice: MappingChoice }),
  S.TaggedStruct("Edit", {
    row: RowId,
    patch: Patch.cases.Edit,
    observed: S.String.check(S.isMaxLength(32767)).annotateKey({ description: "The cell before typing" })
  })
]).pipe(S.toTaggedUnion("_tag"), $I.annotate("Change", { description: "One private column choice or cell edit" }))
export type Change = typeof Change.Type
export declare namespace Change {
  /**
   * Encoded mapping or edit.
   *
   * @see {@link Change} for validation when reading this representation.
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Match"; readonly choice: MappingChoice.Encoded }
    | {
        readonly _tag: "Edit"
        readonly row: string
        readonly patch: Extract<Patch.Encoded, { readonly kind: "Edit" }>
        readonly observed: string
      }
}

/**
 * An unsent decision made on a known draft revision
 *
 * **Details**
 *
 * One press and its exact predecessor. An abandoned branch can never be sent.
 *
 * @see {@link Intent.Encoded} for the shape copied between runtimes.
 * @category models
 */
export class Intent extends S.Opaque<Intent, { readonly brand: unique symbol }>()(
  S.Struct({
    id: Uuid.annotateKey({ description: "Stable press identity" }),
    tab: Uuid.annotateKey({ description: "The tab where the press originated" }),
    revision: S.Natural.annotateKey({ description: "The revision on screen at the press" }),
    after: S.OptionFromNullOr(Uuid).annotateKey({ description: "Preceding pending action, if any" }),
    change: Change
  }).pipe($I.annotate("Intent", { description: "An unsent decision made on a known draft revision" }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(withStatics(codecStatics))
  /** The columns picked, in the order they were. */
  static readonly picks = (intents: ReadonlyArray<Intent>): ReadonlyArray<MappingChoice> =>
    A.flatMap(intents, ({ change }) =>
      Change.match(change, { Match: ({ choice }) => A.of(choice), Edit: () => A.empty<MappingChoice>() })
    )
}
export declare namespace Intent {
  /**
   * One durable press.
   *
   * @see {@link Intent} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly tab: string
    readonly revision: number
    readonly after: string | null
    readonly change: Change.Encoded
  }
}

/**
 * A private file and the decisions made on it
 *
 * **Details**
 *
 * All inputs needed to return to the same step without a session read or a shared import identity.
 *
 * @see {@link Draft.Encoded} for the shape copied between runtimes.
 * @category models
 */
export class Draft extends S.Opaque<Draft, { readonly brand: unique symbol }>()(
  S.Struct({
    source: Source,
    reviewing: S.Boolean.annotateKey({ description: "Whether Match has been completed" }),
    revision: S.Natural.annotateKey({ description: "Increases for edits, Undo and Redo" }),
    pending: S.Array(Intent).annotateKey({ description: "Unsent actions, oldest first" }),
    redo: S.Array(Intent).annotateKey({ description: "Cancelled presses, next to restore first" })
  }).pipe($I.annotate("Draft", { description: "A private file and the decisions made on it" }))
) {
  /**
   * Derive the same table, mapping and saved decisions the online Review function accepts. One draft always gives the
   * same objects, so what is worked out from them can be kept.
   */
  static readonly inputs = memoize((draft: Draft) => {
    const table = Source.table(draft.source)
    // The import's own rule, so that a file reads the same before and after it is shared.
    const head = StagedHead.make(draft.source.start.head)
    const choices = choicesAt({ head, columnsAt: columnsAfter({ head, picks: Intent.picks(draft.pending) }) })
    const emptyDecisions: SavedDecisions = {}
    const decisions = A.reduce(draft.pending, emptyDecisions, (current, { change }): SavedDecisions =>
      Change.match(change, {
        Match: () => current,
        Edit: ({ row, patch }) => R.set(current, row, applyPatch(R.get(current, row), patch))
      })
    )
    const matches = matchColumns({ table, choices })
    const missing = A.filter(
      matches,
      (entry) => O.isNone(matchedColumn(entry)) && A.contains(requiredFields, entry.field)
    )
    return { table, choices, decisions, matches, missing }
  })
}

export declare namespace Draft {
  /**
   * A file and history with no Effect values crossing the wire.
   *
   * @see {@link Draft} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly source: Source.Encoded
    readonly reviewing: boolean
    readonly revision: number
    readonly pending: ReadonlyArray<Intent.Encoded>
    readonly redo: ReadonlyArray<Intent.Encoded>
  }
}

const edit = {
  id: Uuid.annotateKey({ description: "Private draft to change" }),
  revision: S.Natural.annotateKey({ description: "The revision displayed by the requesting tab" })
}

/**
 * How many SKU keys one `Compare` question may name. A longer file is asked for in parts.
 *
 * @category constants
 */
export const comparedAtOnce = 5000

/**
 * A question to the verified copy of the inventory
 *
 * **Details**
 *
 * It reads the copy this browser already holds and touches no draft, so it carries no revision and is no `Command`.
 *
 * @see {@link Compare.Encoded} for the shape copied between runtimes.
 * @category models
 */
export class Compare extends S.Opaque<Compare, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Compare", {
    skus: S.Array(S.String.check(S.isMinLength(1), S.isMaxLength(64)))
      .check(S.isMaxLength(comparedAtOnce))
      .annotateKey({ description: "The SKU keys to look up in the verified copy" })
  }).pipe($I.annotate("Compare", { description: "A question to the verified copy of the inventory" }))
) {
  static readonly is = S.is(this)
}
export declare namespace Compare {
  /**
   * The question copied to the worker.
   *
   * @see {@link Compare} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Compare"
    readonly skus: ReadonlyArray<string>
  }
}

/**
 * A local request with no network destination
 *
 * **Details**
 *
 * The complete private command set. No operation uploads a file or changes inventory.
 *
 * @see {@link Command.Encoded} for the shape copied between runtimes.
 * @category models
 */
export const Command = S.Union([
  S.TaggedStruct("Read", {}),
  S.TaggedStruct("Stage", { source: Source }),
  S.TaggedStruct("Apply", { ...edit, change: Change }),
  S.TaggedStruct("Continue", edit),
  S.TaggedStruct("Undo", edit),
  S.TaggedStruct("Redo", edit)
]).pipe(S.toTaggedUnion("_tag"), $I.annotate("Command", { description: "A local request with no network destination" }))
export type Command = typeof Command.Type
export declare namespace Command {
  /**
   * The operation copied to the worker.
   *
   * @see {@link Command} for validation when reading this representation.
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Read" }
    | { readonly _tag: "Stage"; readonly source: Source.Encoded }
    | { readonly _tag: "Apply"; readonly id: string; readonly revision: number; readonly change: Change.Encoded }
    | { readonly _tag: "Continue"; readonly id: string; readonly revision: number }
    | { readonly _tag: "Undo"; readonly id: string; readonly revision: number }
    | { readonly _tag: "Redo"; readonly id: string; readonly revision: number }
}

const shared = { id: Uuid.annotateKey({ description: "The draft on screen, so that no other one is changed" }) }
const answerToHold = {
  ...shared,
  choice: Uuid.annotateKey({ description: "The choice that is held" }),
  hold: ChoiceHold.annotateKey({
    description: "What the person was shown, so that a newer hold is not answered unseen"
  })
}

/**
 * What the person decides about sharing a draft
 *
 * **Details**
 *
 * Each is saved before it is answered. The worker sends what the saved record says, and only when it was started for
 * a member. `LetGo` removes one shared draft from the device: its file, its choices and how each was delivered. It names
 * the revision the import's Result was shown for, and a draft with a newer press stays.
 *
 * `Opened` says how often the import has been confirmed, as an online review read it. The next choice is made under
 * that opening. A choice that waits keeps the older one it was made under, and a delivery drops it by name.
 *
 * @see {@link SharingCommand.Encoded} for the shape copied between runtimes.
 * @category models
 */
export const SharingCommand = S.Union([
  S.TaggedStruct("Share", shared),
  S.TaggedStruct("Pause", shared),
  S.TaggedStruct("Resume", shared),
  S.TaggedStruct("UseMine", answerToHold),
  S.TaggedStruct("UseTheirs", answerToHold),
  S.TaggedStruct("Opened", {
    ...shared,
    opening: S.Natural.annotateKey({ description: "How often the import had been confirmed when it was read" })
  }),
  S.TaggedStruct("LetGo", {
    ...shared,
    revision: S.Natural.annotateKey({ description: "The revision of the draft the import's Result was shown for" })
  })
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("SharingCommand", { description: "What the person decides about sharing a draft" })
)
export type SharingCommand = typeof SharingCommand.Type
export declare namespace SharingCommand {
  /**
   * The decision copied to the worker.
   *
   * @see {@link SharingCommand} for validation when reading this representation.
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Share"; readonly id: string }
    | { readonly _tag: "Pause"; readonly id: string }
    | { readonly _tag: "Resume"; readonly id: string }
    | { readonly _tag: "UseMine"; readonly id: string; readonly choice: string; readonly hold: ChoiceHold.Encoded }
    | { readonly _tag: "UseTheirs"; readonly id: string; readonly choice: string; readonly hold: ChoiceHold.Encoded }
    | { readonly _tag: "Opened"; readonly id: string; readonly opening: number }
    | { readonly _tag: "LetGo"; readonly id: string; readonly revision: number }
}

/**
 * AlreadyShared: the import has the choice, so its Undo is in the shared review. AlreadySo: the import read that way
 * before, so it recorded nothing for the choice and has no Undo for it. Uncertain: a choice's outcome is not known yet.
 * NotShared: only this device has the file. Changed: a press was saved after the revision the command names
 *
 * @see {@link KeptBecause.Encoded} for the input alternatives including `"AlreadyShared"` and `"Uncertain"`
 * @category models
 */
export const KeptBecause = LiteralKit(["AlreadyShared", "AlreadySo", "Uncertain", "NotShared", "Changed"]).pipe(
  $I.annotate("KeptBecause", {
    description:
      "AlreadyShared: the import has the choice, so its Undo is in the shared review. AlreadySo: the import read that way before, so it recorded nothing for the choice and has no Undo for it. Uncertain: a choice's outcome is not known yet. NotShared: only this device has the file. Changed: a press was saved after the revision the command names"
  })
)
export type KeptBecause = typeof KeptBecause.Type
export declare namespace KeptBecause {
  /**
   * The encoded value of `KeptBecause`, written out.
   *
   * @see {@link KeptBecause} for the schema that distinguishes cases such as `"AlreadyShared"` and `"Uncertain"`
   * @category models
   */
  export type Encoded = "AlreadyShared" | "AlreadySo" | "Uncertain" | "NotShared" | "Changed"
}

/**
 * Full: the browser had no room left, also after the reserve was given up. Unreadable: the stored draft is damaged and
 * was left as it is. Refused: any other reason
 *
 * @see {@link RefusedBecause.Encoded} for the words as they are written
 * @category models
 */
export const RefusedBecause = LiteralKit(["Full", "Unreadable", "Refused"]).pipe(
  $I.annotate("RefusedBecause", {
    description:
      "Full: the browser had no room left, also after the reserve was given up. Unreadable: the stored draft is damaged and was left as it is. Refused: any other reason"
  })
)
export type RefusedBecause = typeof RefusedBecause.Type
export declare namespace RefusedBecause {
  /**
   * The encoded value of `RefusedBecause`, written out.
   *
   * @see {@link RefusedBecause} for what each word means
   * @category models
   */
  export type Encoded = "Full" | "Unreadable" | "Refused"
}

/**
 * Newer: a later version of the app saved the database. NotUpgraded: a step to this version did not finish, or the list
 * of steps cannot be followed. NotOpened: any other refusal
 *
 * @see {@link UnopenedBecause.Encoded} for the words as they are written
 * @category models
 */
export const UnopenedBecause = LiteralKit(["Newer", "NotUpgraded", "NotOpened"]).pipe(
  $I.annotate("UnopenedBecause", {
    description:
      "Newer: a later version of the app saved the database. NotUpgraded: a step to this version did not finish, or the list of steps cannot be followed. NotOpened: any other refusal"
  })
)
export type UnopenedBecause = typeof UnopenedBecause.Type
export declare namespace UnopenedBecause {
  /**
   * The encoded value of `UnopenedBecause`, written out.
   *
   * @see {@link UnopenedBecause} for what each word means
   * @category models
   */
  export type Encoded = "Newer" | "NotUpgraded" | "NotOpened"
}

/**
 * Why the worker could not open the saved work, or stopped serving it
 *
 * **Details**
 *
 * Posted to the page that started the worker, just before the word `Unavailable`. Nothing that was saved is changed.
 *
 * **Gotchas**
 *
 * Trying again never helps with `Newer`. It may not help with `NotUpgraded` either, so promise nothing.
 *
 * @see {@link Unopened.Encoded} for the shape copied between runtimes.
 * @category models
 */
export class Unopened extends S.Opaque<Unopened, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Unopened", { because: UnopenedBecause }).pipe(
    $I.annotate("Unopened", { description: "Why the worker could not open the saved work, or stopped serving it" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
export declare namespace Unopened {
  /**
   * The refusal copied to the page.
   *
   * @see {@link Unopened} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Unopened"
    readonly because: UnopenedBecause.Encoded
  }
}

/**
 * Writing: edits are saved. Reading: the browser had no room to open the saved work for writing, so only the last save
 * is shown
 *
 * @see {@link OwnerAccess.Encoded} for the words as they are written
 * @category models
 */
export const OwnerAccess = LiteralKit(["Writing", "Reading"]).pipe(
  $I.annotate("OwnerAccess", {
    description:
      "Writing: edits are saved. Reading: the browser had no room to open the saved work for writing, so only the last save is shown"
  })
)
export type OwnerAccess = typeof OwnerAccess.Type
export declare namespace OwnerAccess {
  /**
   * The encoded value of `OwnerAccess`, written out.
   *
   * @see {@link OwnerAccess} for what each word means
   * @category models
   */
  export type Encoded = "Writing" | "Reading"
}

/**
 * The active browser enrollment
 *
 * **Details**
 *
 * The opaque enrollment and its current permission generation.
 *
 * @see {@link Enrollment.Encoded} for the shape copied between runtimes.
 * @category models
 */
export class Enrollment extends S.Opaque<Enrollment, { readonly brand: unique symbol }>()(
  S.Struct({
    scope: S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).annotateKey({
      description: "A membership in this deployment"
    }),
    grant: Uuid.annotateKey({ description: "A fresh local fence after each permission check" })
  }).pipe($I.annotate("Enrollment", { description: "The active browser enrollment" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
  static readonly channel = (item: Enrollment) => `csv-v1-${item.scope}-${item.grant}`
  /**
   * The IndexedDB database of 8 MB that a full disk gives up first. It lies beside the saved work and must be deleted
   * with it.
   */
  static readonly reserve = (scope: string) => `/pglite/private-csv-${scope}-reserve`
}
export declare namespace Enrollment {
  /**
   * Enrollment as stored in the local index.
   *
   * @see {@link Enrollment} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly scope: string
    readonly grant: string
  }
}

const envelope = {
  version: S.tag("V1"),
  enrollment: Enrollment,
  owner: Uuid.annotateKey({ description: "Which worker may answer" }),
  tab: Uuid.annotateKey({ description: "Where the request began" }),
  id: Uuid.annotateKey({ description: "One stable request, including on retry" })
}

/**
 * One scoped private command
 *
 * **Details**
 *
 * One command on a live owner's channel.
 *
 * @see {@link Request.Encoded} for the shape copied between runtimes.
 * @category models
 */
export class Request extends S.Opaque<Request, { readonly brand: unique symbol }>()(
  S.Struct({
    ...envelope,
    command: S.Union([...Command.members, ...SharingCommand.members, Compare]).pipe(S.toTaggedUnion("_tag"))
  }).pipe($I.annotate("Request", { description: "One scoped private command" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
export declare namespace Request {
  /**
   * A request copied to the active worker.
   *
   * @see {@link Request} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly version: "V1"
    readonly enrollment: Enrollment.Encoded
    readonly owner: string
    readonly tab: string
    readonly id: string
    readonly command: Command.Encoded | SharingCommand.Encoded | Compare.Encoded
  }
}

/**
 * A versioned worker response
 *
 * **Details**
 *
 * A committed state, a safe refusal or an owner announcement. No error includes a cell or a query.
 *
 * `Compared` holds the stored items found under the keys asked for, as the copy last verified had them, and how far
 * that copy can be trusted. A key without an item is new only when the coverage is `Verified`. With `Behind` or
 * `Never` the check is still pending.
 *
 * `Saved` names how the draft and each of its choices stand with the shared import once the person has chosen to
 * share it. `kept` says why a press changed nothing. `Delivered` is told to every tab each time a delivery saved a
 * step, and answers no request: its `tab` is the worker and its `id` is new.
 *
 * `Failed` changed nothing that was saved. After `Full` the last save can still be read, and the next command that
 * changes something is tried from the start.
 *
 * @see {@link Reply.Encoded} for the shape copied between runtimes.
 * @category models
 */
export const Reply = S.Union([
  S.TaggedStruct("Owner", {
    enrollment: Enrollment,
    owner: Uuid,
    applied: S.Natural,
    access: OwnerAccess.pipe(
      S.annotateKey({ description: "Whether edits are saved when the worker announces itself" }),
      S.withConstructorDefault(Effect.succeed("Writing" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Writing" as const))
    )
  }),
  S.TaggedStruct("Saved", {
    ...envelope,
    draft: S.OptionFromNullOr(Draft),
    sharing: S.OptionFromOptionalKey(SharedDraft).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "How the draft is shared, absent for one that is private" })
    ),
    kept: S.OptionFromOptionalKey(KeptBecause).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Why the press changed nothing, absent when it did" })
    )
  }),
  S.TaggedStruct("Delivered", { ...envelope, sharing: SharedDraft }),
  S.TaggedStruct("Compared", {
    ...envelope,
    coverage: Coverage,
    items: S.Array(ItemFields).annotateKey({ description: "The stored items found, in no particular order" })
  }),
  S.TaggedStruct("Failed", {
    ...envelope,
    because: RefusedBecause.pipe(
      S.annotateKey({ description: "Why nothing was saved or read" }),
      S.withConstructorDefault(Effect.succeed("Refused" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Refused" as const))
    )
  })
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("Reply", { description: "A versioned worker response" }),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type Reply = typeof Reply.Type
export declare namespace Reply {
  /**
   * A response with the request routing fields and no command.
   *
   * @see {@link Reply} for validation when reading this representation.
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Owner"
        readonly enrollment: Enrollment.Encoded
        readonly owner: string
        readonly applied: number
        readonly access?: OwnerAccess.Encoded
      }
    | {
        readonly _tag: "Saved"
        readonly version: "V1"
        readonly enrollment: Enrollment.Encoded
        readonly owner: string
        readonly tab: string
        readonly id: string
        readonly draft: Draft.Encoded | null
        readonly sharing?: SharedDraft.Encoded
        readonly kept?: KeptBecause.Encoded
      }
    | {
        readonly _tag: "Delivered"
        readonly version: "V1"
        readonly enrollment: Enrollment.Encoded
        readonly owner: string
        readonly tab: string
        readonly id: string
        readonly sharing: SharedDraft.Encoded
      }
    | {
        readonly _tag: "Compared"
        readonly version: "V1"
        readonly enrollment: Enrollment.Encoded
        readonly owner: string
        readonly tab: string
        readonly id: string
        readonly coverage: Coverage.Encoded
        readonly items: ReadonlyArray<ItemFields.Encoded>
      }
    | {
        readonly _tag: "Failed"
        readonly version: "V1"
        readonly enrollment: Enrollment.Encoded
        readonly owner: string
        readonly tab: string
        readonly id: string
        readonly because?: RefusedBecause.Encoded
      }
}

/**
 * Open a private workspace or verify that the browser can reopen it
 *
 * **Details**
 *
 * `feed` says that the server offers the inventory feed, and `sharesAs` that a shared draft may be sent. Without
 * either the worker makes no network request.
 *
 * `WriteProbe` stores the grant and `ReadProbe` finds that same grant. `LastSaveProbe` writes nothing and accepts the
 * grant of any earlier proof, for a browser that was prepared before and has no room to write now.
 *
 * @see {@link Start.Encoded} for the opening message
 * @category models
 */
export const Start = S.TaggedUnion({
  Serve: {
    enrollment: Enrollment,
    feed: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({ description: "Whether the server offers the inventory feed" })
    ),
    sharesAs: S.String.check(S.isPattern(/^[\w-]{1,64}\/[\w-]{1,64}$/)).pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description:
          "The member and the organization every request of a draft names, as the page's own requests do. Absent, no draft is sent"
      })
    )
  },
  WriteProbe: { enrollment: Enrollment },
  ReadProbe: { enrollment: Enrollment },
  LastSaveProbe: { enrollment: Enrollment }
}).pipe(
  $I.annotate("Start", { description: "Open a private workspace or verify that the browser can reopen it" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
export type Start = typeof Start.Type
export declare namespace Start {
  /**
   * The worker receives the member's own key and no session credential.
   *
   * @see {@link Start} for the schema that checks this message
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Serve"
        readonly enrollment: Enrollment.Encoded
        readonly feed?: boolean
        readonly sharesAs?: string
      }
    | { readonly _tag: "WriteProbe"; readonly enrollment: Enrollment.Encoded }
    | { readonly _tag: "ReadProbe"; readonly enrollment: Enrollment.Encoded }
    | { readonly _tag: "LastSaveProbe"; readonly enrollment: Enrollment.Encoded }
}
