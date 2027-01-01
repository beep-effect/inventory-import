/**
 * What the catalog keeps about imports, as its handlers ask for it: uploads and their pieces, drafts and their
 * decisions, what the confirms stored, and a write that failed. A confirm, a take-back and an edit are the model's.
 * The one thing not to break: nothing here says how it is stored. The D1 adapter is in `catalog-host`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { Activity } from "@inventory/kernel/Activity"
import type { DownloadFact } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { Draft } from "./values/Draft.value.ts"
import type { FailedWrite } from "./values/FailedWrite.value.ts"
import type { ImportListQuery } from "./values/ImportListQuery.value.ts"
import type { OpenDraft } from "./values/OpenDraft.value.ts"
import type { PastImportListQuery } from "./values/PastImportListQuery.value.ts"
import { StoredDecisions } from "./values/StoredDecisions.value.ts"
import type { Upload } from "./values/Upload.value.ts"

/**
 * How many times an import that changes while it is being read is read before the request gives up. It is then answered
 * as busy (`DraftBusy`, saying what kept changing), never retried without end and never a server error.
 *
 * @category constants
 */
export const draftTries = 6

/**
 * Storage for the import lifecycle: staging an upload in chunks, reading drafts, their decisions and what a confirm
 * stored, and recording writes that failed. Every member fails only with `StorageUnavailable`.
 *
 * @category services
 */
export interface ImportStoreShape {
  /**
   * Records the CSV digest for this press while the import stands at the change the fact names. A fact that names none
   * is refused.
   */
  readonly recordDownload: (write: {
    readonly audit: Activity
    readonly fact: DownloadFact
  }) => Effect.Effect<boolean, StorageUnavailable>
  /**
   * Starts an upload: stores the file's head and how many rows will follow, and answers its id. A begin with a key
   * the same person already used answers that upload instead of starting a second. The upload takes `id` where the
   * caller gives one (the id it recorded the upload's beginning under), and a fresh id otherwise. A head too large to
   * store is the file's problem, answered as one (`tooLarge`), and nothing is stored. It deletes nothing: an upload
   * left unfinished ends by its own deadline.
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
      counts: { readonly rowCount: number; readonly chunkCount: number; readonly id?: ImportId }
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
      counts: { readonly rowCount: number; readonly chunkCount: number; readonly id?: ImportId }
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
   * first screen can say how many it left out. Each says whether an item it created is still stored, and no file's rows
   * are read for it.
   */
  readonly listOpen: (
    query: ImportListQuery
  ) => Effect.Effect<{ readonly drafts: ReadonlyArray<OpenDraft>; readonly total: number }, StorageUnavailable>
  /**
   * The organization's imports that were confirmed at least once, last confirmed first, at most `limit`, each
   * with how many items in the system came from it now, and how many such imports there are in all.
   */
  readonly listPast: (
    query: PastImportListQuery
  ) => Effect.Effect<{ readonly imports: ReadonlyArray<PastImport>; readonly total: number }, StorageUnavailable>
  /** The saved draft: each row's decision, and who made it. */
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
     * after.decisions // => {}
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
     * after.decisions // => {}
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<StoredDecisions, StorageUnavailable>
  }
  /** The columns people chose for fields, as stored with the draft. */
  readonly choices: (draft: Draft) => Effect.Effect<ReadonlyArray<MappingChoice>, StorageUnavailable>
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
  /**
   * The staged file as the JSON of its `StagedTable`, in pieces of UTF-8 to send one after another: the rows are read a
   * range at a time, and the whole table is never held. Every piece is there when it answers, so nothing is refused
   * after that.
   */
  readonly tableJson: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read a staged row in the JSON)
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
     *   return yield* service.tableJson(organizationId)(draft)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * new TextDecoder().decode(after[1]) // => `{"rowNumber":2,"cells":[{"text":"BOLT"}]}`
     * ```
     */
    (organizationId: OrganizationId): (self: Draft) => Effect.Effect<ReadonlyArray<Uint8Array>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read a staged row in the JSON)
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
     *   return yield* service.tableJson(draft, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * new TextDecoder().decode(after[1]) // => `{"rowNumber":2,"cells":[{"text":"BOLT"}]}`
     * ```
     */
    (self: Draft, organizationId: OrganizationId): Effect.Effect<ReadonlyArray<Uint8Array>, StorageUnavailable>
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
   * Writes the audit line of a confirm or take-back that died on our side before the model took it, on its own. One
   * statement, written only while the import is the organization's and nothing the press sent is stored (none of its
   * confirms; no confirm marked by its take-back), with the import's file name as its detail: so the line never says
   * nothing was written of a press that landed.
   * Answers whether it wrote the line.
   */
  readonly failed: (write: FailedWrite) => Effect.Effect<boolean, StorageUnavailable>
  /** Every item of the organization, by SKU. */
  readonly items: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
}

/**
 * Data access for imports and the items they create.
 *
 * @category services
 */
export class ImportStore extends Context.Service<ImportStore, ImportStoreShape>()($I.id("ImportStore")) {}
