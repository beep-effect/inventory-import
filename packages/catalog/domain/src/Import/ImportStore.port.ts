/**
 * What the catalog keeps about imports, as its handlers ask for it: uploads and their pieces, drafts and their
 * decisions, the confirm and the take-back (each one atomic write), and what is read back from what they stored.
 * The one thing not to break: nothing here says how it is stored. The D1 adapter is in `catalog-host`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { Activity } from "@inventory/kernel/Activity"
import type { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CompareAtMatch } from "./Rematch.rules.ts"
import { ChoicesSaved } from "./values/ChoicesSaved.value.ts"
import type { ConfirmWrite } from "./values/ConfirmWrite.value.ts"
import type { Confirmed } from "./values/Confirmed.value.ts"
import type { Decided } from "./values/Decided.value.ts"
import type { Draft } from "./values/Draft.value.ts"
import type { FailedWrite } from "./values/FailedWrite.value.ts"
import type { ImportListQuery } from "./values/ImportListQuery.value.ts"
import { ItemsAsRead } from "./values/ItemsAsRead.value.ts"
import type { PastImportListQuery } from "./values/PastImportListQuery.value.ts"
import { StoredDecisions } from "./values/StoredDecisions.value.ts"
import type { TakeBackCounts } from "./values/TakeBackCounts.value.ts"
import type { TakeBackWrite } from "./values/TakeBackWrite.value.ts"
import type { TookBack } from "./values/TookBack.value.ts"
import type { Upload } from "./values/Upload.value.ts"

/**
 * The draft revision and save count a waited save was compared at.
 *
 * **Details**
 *
 * What a save whose rows waited was compared at: the draft's revision and how many saves had named a row of it. Its
 * write lands only while both are still so: a save between that changed nothing moved no revision, and may still be
 * somebody's decision of a row that waited.
 *
 * @category models
 */
export class ComparedAt extends S.Opaque<ComparedAt, { readonly brand: unique symbol }>()(
  S.Struct({ revision: S.Natural, saves: S.Natural }).annotate({
    identifier: "ComparedAt",
    description: "The draft revision and save count a waited save was compared at."
  })
) {}
export declare namespace ComparedAt {
  /**
   * The `ComparedAt` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly revision: number
    readonly saves: number
  }
}

/**
 * How many times a request worked out against a draft as read is tried before it gives up with nothing written: a
 * match, in either store; a save, checked against the draft's column choices, what its judgement read, and when it has
 * rows that waited the draft's revision; and a confirm, checked against what its judgement read. Each try that is
 * overtaken (somebody saved or matched in between, or an item, a created row or a suggestion the judgement read changed)
 * reads the draft again; a request overtaken
 * this many times running is answered as busy (`DraftBusy`, saying which kept changing), never retried without end and
 * never a server error.
 *
 * @category constants
 */
export const draftTries = 6

/**
 * What the import store does, member by member.
 *
 * @category services
 */
export interface ImportStoreShape {
  /** Records the exact file issued for this press while its result revision stands. */
  readonly recordDownload: (write: {
    readonly audit: Activity
    readonly fact: Extract<ActivityFact, { readonly _tag: "Downloaded" }>
  }) => Effect.Effect<boolean, StorageUnavailable>
  /**
   * Starts an upload: stores the file's head and how many rows will follow, and answers its id. A begin with a key
   * the same person already used answers that upload instead of starting a second. Deletes the organization's
   * uploads that were left unfinished for over an hour. A head too large to store is the file's problem, answered
   * as one (`tooLarge`), and nothing is stored.
   */
  readonly beginUpload: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Retry an upload with the same key)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const key = UploadKey.make("10000000-0000-4000-8000-000000000005")
     *   const counts = { rowCount: 1, chunkCount: 1 }
     *   const first = yield* service.beginUpload(actor, key, counts)(head).pipe(Effect.flatMap(Effect.fromResult))
     *   const retry = yield* service.beginUpload(head, actor, key, counts).pipe(Effect.flatMap(Effect.fromResult))
     *   return first === retry
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => true
     * ```
     */
    (
      actor: Member,
      key: UploadKey,
      counts: { readonly rowCount: number; readonly chunkCount: number }
    ): (self: StagedHead) => Effect.Effect<Result.Result<ImportId, FileProblem>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Retry an upload with the same key)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const key = UploadKey.make("10000000-0000-4000-8000-000000000005")
     *   const counts = { rowCount: 1, chunkCount: 1 }
     *   const first = yield* service.beginUpload(head, actor, key, counts).pipe(Effect.flatMap(Effect.fromResult))
     *   const retry = yield* service.beginUpload(head, actor, key, counts).pipe(Effect.flatMap(Effect.fromResult))
     *   return first === retry
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => true
     * ```
     */
    (
      self: StagedHead,
      actor: Member,
      key: UploadKey,
      counts: { readonly rowCount: number; readonly chunkCount: number }
    ): Effect.Effect<Result.Result<ImportId, FileProblem>, StorageUnavailable>
  }
  /** The caller's own unfinished upload with this id. Another member's, or one that finished, is none. */
  readonly findUpload: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read the upload only as its owner)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const otherMember = Member.make({ ...actor, id: MemberId.make("ben"), name: "Ben" })
     *   const owner = yield* service.findUpload(actor)(id)
     *   const other = yield* service.findUpload(otherMember)(id)
     *   return { owner, other }
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * O.isSome(after.owner) && after.owner.value.fileName // => "bolts.csv"
     * O.isNone(after.other) // => true
     * ```
     */
    (actor: Member): (self: string) => Effect.Effect<O.Option<Upload>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read the upload only as its owner)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const otherMember = Member.make({ ...actor, id: MemberId.make("ben"), name: "Ben" })
     *   const owner = yield* service.findUpload(id, actor)
     *   const other = yield* service.findUpload(id, otherMember)
     *   return { owner, other }
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * O.isSome(after.owner) && after.owner.value.fileName // => "bolts.csv"
     * O.isNone(after.other) // => true
     * ```
     */
    (self: string, actor: Member): Effect.Effect<O.Option<Upload>, StorageUnavailable>
  }
  /**
   * Stores one piece of an upload. Storing the same piece again stores nothing (the first stays), and a piece for
   * an upload that is gone (cancelled meanwhile) stores nothing either. A piece too large to store is the file's
   * problem, answered as one (`tooLarge`), and nothing is stored.
   */
  readonly putChunk: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Save a row in the first upload chunk)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(actor, 0, rows)(upload).pipe(Effect.flatMap(Effect.fromResult))
     *   const chunks = yield* service.uploadChunks(upload, actor)
     *   return chunks[0]?.rows[0]?.cells[0]?.text
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => "BOLT"
     * ```
     */
    (
      actor: Member,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): (self: Upload) => Effect.Effect<Result.Result<void, FileProblem>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Save a row in the first upload chunk)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   const chunks = yield* service.uploadChunks(upload, actor)
     *   return chunks[0]?.rows[0]?.cells[0]?.text
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => "BOLT"
     * ```
     */
    (
      self: Upload,
      actor: Member,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): Effect.Effect<Result.Result<void, FileProblem>, StorageUnavailable>
  }
  /** Every piece of an upload that has arrived, in order. */
  readonly uploadChunks: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read a saved chunk by its sequence)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   return yield* service.uploadChunks(actor)(upload)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after[0]?.seq // => 0
     * ```
     */
    (
      actor: Member
    ): (
      self: Upload
    ) => Effect.Effect<
      ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>,
      StorageUnavailable
    >
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read a saved chunk by its sequence)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   return yield* service.uploadChunks(upload, actor)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after[0]?.seq // => 0
     * ```
     */
    (
      self: Upload,
      actor: Member
    ): Effect.Effect<
      ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>,
      StorageUnavailable
    >
  }
  /**
   * Turns an upload into an import with the same id, in one batch: the import, its chunks, the audit line, and the
   * upload deleted. Writes no item. Returns false when the upload was gone, in which case nothing was written.
   */
  readonly finishUpload: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Turn a complete upload into a draft)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   return yield* service.finishUpload(actor, 0)(upload)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => true
     * ```
     */
    (actor: Member, needsAtStart: number): (self: Upload) => Effect.Effect<boolean, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Turn a complete upload into a draft)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   return yield* service.finishUpload(upload, actor, 0)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => true
     * ```
     */
    (self: Upload, actor: Member, needsAtStart: number): Effect.Effect<boolean, StorageUnavailable>
  }
  /** Deletes an unfinished upload and its pieces. Returns false when there was none (finished, or already gone). */
  readonly discardUpload: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Discard an unfinished upload)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const discarded = yield* service.discardUpload(actor)(id)
     *   const remaining = yield* service.findUpload(id, actor)
     *   return [discarded, O.isSome(remaining)]
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => [true, false]
     * ```
     */
    (actor: Member): (self: string) => Effect.Effect<boolean, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Discard an unfinished upload)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const discarded = yield* service.discardUpload(id, actor)
     *   const remaining = yield* service.findUpload(id, actor)
     *   return [discarded, O.isSome(remaining)]
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => [true, false]
     * ```
     */
    (self: string, actor: Member): Effect.Effect<boolean, StorageUnavailable>
  }
  /** One import of the organization, without its rows. */
  readonly find: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Find a staged draft in its organization)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.find(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * O.isSome(after) // => true
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<O.Option<Draft>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Find a staged draft in its organization)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.find(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * O.isSome(after) // => true
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<O.Option<Draft>, StorageUnavailable>
  }
  /**
   * The organization's open imports, newest first, at most `limit` of them, and how many are open in all, so the
   * first screen can say how many it left out.
   */
  readonly listOpen: (
    query: ImportListQuery
  ) => Effect.Effect<{ readonly drafts: ReadonlyArray<Draft>; readonly total: number }, StorageUnavailable>
  /**
   * The organization's imports that were confirmed at least once, last confirmed first, at most `limit`, each
   * with how many items in the system came from it now, and how many such imports there are in all.
   */
  readonly listPast: (
    query: PastImportListQuery
  ) => Effect.Effect<{ readonly imports: ReadonlyArray<PastImport>; readonly total: number }, StorageUnavailable>
  /**
   * Removes an import that has no item in force, with everything that hangs off it (its confirms and what they
   * noted, once every one was taken back), and records who removed it, in one atomic batch. Returns false, having
   * written nothing, when the import is gone, is not open, or still has items: those must stay.
   */
  readonly remove: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Remove a draft that has no confirmed items)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   const removed = yield* service.remove(actor)(draft)
     *   const remaining = yield* service.find(id, organizationId)
     *   return [removed, O.isSome(remaining)]
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => [true, false]
     * ```
     */
    (actor: Member): (self: Draft) => Effect.Effect<boolean, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Remove a draft that has no confirmed items)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   const removed = yield* service.remove(draft, actor)
     *   const remaining = yield* service.find(id, organizationId)
     *   return [removed, O.isSome(remaining)]
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => [true, false]
     * ```
     */
    (self: Draft, actor: Member): Effect.Effect<boolean, StorageUnavailable>
  }
  /** The saved draft: each row's decision, who made it, and the revision it was saved at. */
  readonly decisions: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Start review with no saved decisions)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.decisions(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.saves // => 0
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<StoredDecisions, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Start review with no saved decisions)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.decisions(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.saves // => 0
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<StoredDecisions, StorageUnavailable>
  }
  /**
   * Saves what changed in the draft, row by row, under the member's name, and answers the draft's revision and
   * whether this save moved it. A delta that changes nothing (the same save sent again, or rows somebody else
   * decided the same way) writes nothing, leaves the revision as it is and answers `changed: false`. Nothing is
   * saved when the import is no longer open (`closed`); when its column choices are no longer `draft`'s
   * (`rematched`): each of the delta's decisions that rests on a column (an accept, an undone fix, a Replace or
   * Keep-stored, a keep of one of two) was judged against those choices, and a match since may have made it stale;
   * or when the stored items, created rows or suggestions `read` names are no longer as it read them
   * (`itemsChanged`): a Replace or Keep-stored across a re-match was judged against them. `expected` is what the rows
   * that waited were compared at, when the save has any: nothing is saved, and no revision answered, once the draft is
   * at another revision or another save has named a row since (`moved`), an empty delta included. Every row the save
   * names records who saved it and the revision the save was made on, changed or not. Every check is part of the save's own write, so no match,
   * no save and no item change can fall between the judgement and the write. A save that read nothing passes
   * `noItemsRead`, and one that holds to no revision passes `O.none()` as `expected`.
   */
  readonly decide: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Leave the revision alone for an empty save)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
     * import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   const delta = DecisionDelta.make({ set: {}, clear: [] })
     *   const saved = yield* service.decide(actor, delta, noItemsRead, O.none())(draft)
     *   return saved.kind === "Saved" && saved.changed
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => false
     * ```
     */
    (
      actor: Member,
      delta: DecisionDelta,
      read: ItemsAsRead,
      expected: O.Option<ComparedAt>
    ): (self: Draft) => Effect.Effect<Decided, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Leave the revision alone for an empty save)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
     * import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   const delta = DecisionDelta.make({ set: {}, clear: [] })
     *   const saved = yield* service.decide(draft, actor, delta, noItemsRead, O.none())
     *   return saved.kind === "Saved" && saved.changed
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => false
     * ```
     */
    (
      self: Draft,
      actor: Member,
      delta: DecisionDelta,
      read: ItemsAsRead,
      expected: O.Option<ComparedAt>
    ): Effect.Effect<Decided, StorageUnavailable>
  }
  /** The columns people chose for fields, as stored with the draft. */
  readonly choices: (draft: Draft) => Effect.Effect<ReadonlyArray<MappingChoice>, StorageUnavailable>
  /**
   * Points one field at a file column (or at none, `column` null), in one atomic write with five parts: the choice,
   * stamped with the revision this write moves the draft to when the field reads another column by it (a decision
   * made on an earlier one was made before the field read this column; a pick of the column it already reads keeps
   * the stamp it had, moves nothing and takes nothing back); a move for every field that reads another column after
   * the match, the field itself or one moved off its column (`movesOfMatch`), stamped the same; every stored decision
   * the match takes back (`withoutStaleDecisions`, as if
   * each was made on the revision before the match), whoever made it: accepts and undone fixes of a moved field,
   * and when the SKU moved every Replace, Keep-stored and keep-one-of-two, and the Replaces and Keep-storeds whose
   * comparison `compare` says the match changed; what it took back, kept with the draft by field and kind
   * (`takenBackOfMatch`); and the audit line, which counts what it took back by kind. It is worked out from the
   * draft, its decisions and what `compare` read (stored items, created rows, suggestions) as they are when it writes,
   * not as `draft` read them: a save, a match or a change to what `compare` read that lands first makes it be worked
   * out again, at most `draftTries` times
   * (`busy`, nothing written). The same choice again writes nothing (`same`); an import no longer open writes
   * nothing (`closed`).
   */
  readonly matchColumn: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Save a hand-picked column)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import { noComparison } from "@inventory/catalog-domain/Import/Rematch.rules"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   return yield* service.matchColumn(actor, { field: "name", column: O.some(0) }, "Match Name", noComparison)(draft)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => "Saved"
     * ```
     */
    (
      actor: Member,
      choice: { readonly field: Field; readonly column: O.Option<number> },
      detail: string,
      compare: CompareAtMatch
    ): (self: Draft) => Effect.Effect<ChoicesSaved, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Save a hand-picked column)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import { noComparison } from "@inventory/catalog-domain/Import/Rematch.rules"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   return yield* service.matchColumn(draft, actor, { field: "name", column: O.some(0) }, "Match Name", noComparison)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => "Saved"
     * ```
     */
    (
      self: Draft,
      actor: Member,
      choice: { readonly field: Field; readonly column: O.Option<number> },
      detail: string,
      compare: CompareAtMatch
    ): Effect.Effect<ChoicesSaved, StorageUnavailable>
  }
  /**
   * The items of the file an earlier confirm of this import created and still has, by row and part (0 when the
   * row is one item).
   */
  readonly createdRows: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read the created rows before any confirm)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.createdRows(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (
      organizationId: OrganizationId
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read the created rows before any confirm)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.createdRows(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (
      self: string,
      organizationId: OrganizationId
    ): Effect.Effect<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>, StorageUnavailable>
  }
  /**
   * Opens a confirmed or taken-back import again for its rows to be decided. Items it created and still has are
   * untouched. Opening one that is open already writes nothing. With `audit`, the batch also writes the "Reopened an
   * import" line; without it, the line is the catalog model's to write (`DraftRows` on `ImportReopened`), and writing
   * it here as well would say it twice.
   */
  readonly reopen: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Keep an already open review at its current revision)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   yield* service.reopen(actor, { audit: false })(draft)
     *   const current = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   return current.revision === draft.revision
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => true
     * ```
     */
    (actor: Member, options: { readonly audit: boolean }): (self: Draft) => Effect.Effect<void, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Keep an already open review at its current revision)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   yield* service.reopen(draft, actor, { audit: false })
     *   const current = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   return current.revision === draft.revision
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => true
     * ```
     */
    (self: Draft, actor: Member, options: { readonly audit: boolean }): Effect.Effect<void, StorageUnavailable>
  }
  /** Every changed value the organization's imports wrote, newest import first. */
  readonly changes: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<ChangeRecord>, StorageUnavailable>
  /** The staged file, rows included, exactly as it was sent. */
  readonly table: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read back a staged row)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   return yield* service.table(organizationId)(draft)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.rows[0]?.cells[0]?.text // => "BOLT"
     * ```
     */
    (organizationId: OrganizationId): (self: Draft) => Effect.Effect<StagedTable, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read back a staged row)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   const draft = yield* service.find(id, organizationId).pipe(Effect.flatMap(Effect.fromOption))
     *   return yield* service.table(draft, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.rows[0]?.cells[0]?.text // => "BOLT"
     * ```
     */
    (self: Draft, organizationId: OrganizationId): Effect.Effect<StagedTable, StorageUnavailable>
  }
  /** The organization's items under these SKU keys. Never another organization's items. */
  readonly storedAmong: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Look up a SKU before the catalog holds it)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   return yield* service.storedAmong(organizationId)(["BOLT"])
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (
      organizationId: OrganizationId
    ): (self: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Look up a SKU before the catalog holds it)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   return yield* service.storedAmong(["BOLT"], organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (
      self: ReadonlyArray<string>,
      organizationId: OrganizationId
    ): Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
  }
  /**
   * What the form-only rules changed in the rows this import wrote, counted from the changed values its confirms
   * stored: how many rows, and how many values.
   */
  readonly fixed: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Count fixes before review starts)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.fixed(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => { rows: 0, cells: 0 }
     * ```
     */
    (
      organizationId: OrganizationId
    ): (self: string) => Effect.Effect<{ readonly rows: number; readonly cells: number }, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Count fixes before review starts)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.fixed(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => { rows: 0, cells: 0 }
     * ```
     */
    (
      self: string,
      organizationId: OrganizationId
    ): Effect.Effect<{ readonly rows: number; readonly cells: number }, StorageUnavailable>
  }
  /**
   * Writes a confirm: the confirming person's unsaved decisions, the close of the import (one revision on, with what
   * its matches took back let go: there is nothing left to name), its new items, the stored items it replaces (each with a kept copy), every row's outcome, the changed values and the
   * audit line, in one atomic batch, and only while the draft is open at `expected` and the stored items, created
   * rows and suggestions `read` names are as the confirm's judgement read them. `closed` when the import was no longer open, `moved` when its
   * draft is at another revision, `itemsChanged` when one of those items changed (the confirm is judged again): in
   * each nothing was written.
   */
  readonly commit: (write: ConfirmWrite) => Effect.Effect<Confirmed, StorageUnavailable>
  /**
   * Takes back the confirms named that are still in force, in one atomic batch: removes their items nobody has
   * changed since, puts back the stored items they replaced that nobody has changed since, keeps the ones someone
   * changed, marks the rows of the removed and restored items, records who took them back with the counts, and
   * writes the audit line. `nothingInForce`, having written nothing, when none of them is in force any more.
   */
  readonly takeBack: (write: TakeBackWrite) => Effect.Effect<TookBack, StorageUnavailable>
  /**
   * Writes the audit line of a confirm or take-back that died on our side, on its own and after it, so the rollback
   * of the failed write cannot take the line along. One statement, written only while the import is the
   * organization's and nothing the attempt sent is stored (none of its confirms; no confirm marked by its take-back),
   * with the import's file name as its detail: so the line never says nothing was written of a write that landed.
   * Answers whether it wrote the line.
   */
  readonly failed: (write: FailedWrite) => Effect.Effect<boolean, StorageUnavailable>
  /**
   * Whether the confirm `confirm` is known to have failed on our side: its "ImportFailed" line,
   * which carries the press's id as its own, is stored in the organization. A confirm still being written has none.
   */
  readonly confirmFailed: (input: {
    readonly confirm: string
    readonly organizationId: OrganizationId
  }) => Effect.Effect<boolean, StorageUnavailable>
  /** Every confirm and take-back of the import, oldest first, with the numbers they stored. */
  readonly history: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read the decision history before any review changes)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.history(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<ReadonlyArray<ImportEvent>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read the decision history before any review changes)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.history(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<ReadonlyArray<ImportEvent>, StorageUnavailable>
  }
  /** What taking the import back would do now, read from the items and confirms as stored. */
  readonly takeBackState: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Count removable items before a confirm)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.takeBackState(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.removable // => 0
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<TakeBackState, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Count removable items before a confirm)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.takeBackState(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.removable // => 0
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<TakeBackState, StorageUnavailable>
  }
  /** How many created and replaced items a take-back would keep because they changed since. */
  readonly takeBackCounts: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Count changed items kept by a take-back)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.takeBackCounts(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.kept // => 0
     * after.keptReplaced // => 0
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<TakeBackCounts, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Count changed items kept by a take-back)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.takeBackCounts(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.kept // => 0
     * after.keptReplaced // => 0
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<TakeBackCounts, StorageUnavailable>
  }
  /** What the confirms did with each row of the file, by row. */
  readonly outcomes: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read outcomes before any rows were confirmed)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.outcomes(organizationId)(id)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<ReadonlyArray<RowOutcome>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read outcomes before any rows were confirmed)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as O from "effect/Option"
     * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
     * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
     * import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
     * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
     * import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const head = StagedHead.make({
     *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
     *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ImportStoreShape = yield* ImportStore
     *   const id = yield* service.beginUpload(head, actor, UploadKey.make("10000000-0000-4000-8000-000000000005"), { rowCount: 1, chunkCount: 1 }).pipe(Effect.flatMap(Effect.fromResult))
     *   const upload = yield* service.findUpload(id, actor).pipe(Effect.flatMap(Effect.fromOption))
     *   const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] })]
     *   yield* service.putChunk(upload, actor, 0, rows).pipe(Effect.flatMap(Effect.fromResult))
     *   yield* service.finishUpload(upload, actor, 0)
     *   return yield* service.outcomes(id, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<ReadonlyArray<RowOutcome>, StorageUnavailable>
  }
  /** Every item of the organization, by SKU. */
  readonly items: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
}

/**
 * Data access for imports and the items they create.
 *
 * @category services
 */
export class ImportStore extends Context.Service<ImportStore, ImportStoreShape>()(
  "@inventory/catalog-domain/Import/ImportStore.port/ImportStore"
) {}
