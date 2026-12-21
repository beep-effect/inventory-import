/**
 * Keep page state local until every read and the final folder check succeed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"

import type * as Docs from "@distilled.cloud/gcp/docs_v1"
import type * as Drive from "@distilled.cloud/gcp/drive_v3"

import { ReadFailed } from "../Workspace.errors.ts"
import { Page, Progress, Revision, Scan, Scope } from "../Workspace.schema.ts"
import { docType, expired, inaccessible, malformed, transport, uncertain } from "./transport.ts"

const validId = S.is(S.NonEmptyString.check(S.isPattern(/^[A-Za-z0-9_-]+$/, { expected: "a Drive file ID" })))
const pageFailure = (error: unknown) => (ReadFailed.is(error) ? error : uncertain)
const present = S.is(S.NonEmptyString)
const validTab = S.is(
  S.Struct({
    tabProperties: S.Struct({ tabId: S.NonEmptyString }),
    childTabs: S.Unknown.pipe(S.Array, S.optionalKey),
    documentTab: S.Struct({
      body: S.Struct({
        content: S.Array(
          S.Struct({
            paragraph: S.optionalKey(
              S.Struct({
                elements: S.Array(
                  S.Struct({
                    textRun: S.optionalKey(S.Struct({ content: S.String }))
                  })
                )
              })
            )
          })
        )
      })
    })
  })
)
const validFolder = S.is(
  S.Struct({
    id: S.NonEmptyString,
    mimeType: S.NonEmptyString,
    trashed: S.Boolean,
    driveId: S.optionalKey(S.NonEmptyString)
  })
)
const validMetadata = S.is(
  S.Struct({
    id: S.NonEmptyString,
    mimeType: S.NonEmptyString,
    trashed: S.Boolean,
    parents: S.Array(S.NonEmptyString),
    driveId: S.optionalKey(S.NonEmptyString)
  })
)
const tabText = (tabs: Docs.TabList): ReadonlyArray<{ readonly id: string | undefined; readonly text: string }> =>
  A.flatMap(tabs, (tab) => {
    if (!validTab(tab)) return [{ id: undefined, text: "" }]
    const blocks = tab.documentTab.body.content
    const text = A.join(
      A.flatMap(blocks, (block) =>
        A.flatMap(A.flatten(A.fromNullishOr(block.paragraph?.elements)), (element) =>
          A.fromNullishOr(element.textRun?.content)
        )
      ),
      ""
    )
    return [{ id: tab.tabProperties.tabId, text }, ...tabText(A.flatten(A.fromNullishOr(tab.childTabs)))]
  })

/** Build a page reader bound to this scope and HTTP client.
 * @see {@link transport} for the bounded SDK calls
 * @see {@link Page} for the observations and next position
 * @category constructors
 */
export const reader = ({ scope, client }: { readonly scope: Scope; readonly client: HttpClient.HttpClient }) => {
  const api = transport(client)
  const folder = scope.folder
  const eligible = (file: Drive.File) =>
    file.mimeType === docType &&
    file.trashed === false &&
    P.isUndefined(file.driveId) &&
    A.isArray(file.parents) &&
    A.contains(file.parents, folder)
  const visible = <T, E>(request: Effect.Effect<T, E>) =>
    request.pipe(
      Effect.asSome,
      Effect.catch((e) => (inaccessible(e) ? Effect.succeed(O.none<T>()) : Effect.fail(uncertain)))
    )
  const allowed = Effect.gen(function* () {
    const result = yield* visible(api.folder(folder))
    if (O.isNone(result)) return false
    const file = result.value
    if (!validFolder(file) || file.id !== folder) return yield* malformed
    return file.mimeType === "application/vnd.google-apps.folder" && !file.trashed && P.isUndefined(file.driveId)
  })
  const candidate = Effect.fnUntraced(function* (id: string): Effect.fn.Return<O.Option<Drive.File>, ReadFailed> {
    const before = yield* visible(api.file(id))
    if (O.isNone(before)) return before
    if (!validMetadata(before.value) || before.value.id !== id) return yield* malformed
    if (!eligible(before.value)) return O.none()
    if (!present(before.value.version)) return yield* malformed
    return before
  })
  const snapshot = Effect.fnUntraced(function* ({
    before,
    body,
    file
  }: {
    readonly before: Drive.File
    readonly body: Docs.Document
    readonly file: Drive.File
  }): Effect.fn.Return<Revision, ReadFailed> {
    const id = before.id
    if (!validMetadata(file) || file.id !== id || body.documentId !== id || !A.isArray(body.tabs))
      return yield* malformed
    if (!eligible(file) || file.version !== before.version) return yield* uncertain
    return yield* Revision.decodeUnknownEffect({
      id,
      version: file.version,
      link: file.webViewLink,
      tabs: tabText(body.tabs),
      permissions: O.fromNullishOr(file.permissions)
    }).pipe(Effect.mapError(() => malformed))
  })
  const hydrate = Effect.fnUntraced(function* (id: string): Effect.fn.Return<O.Option<Revision>, ReadFailed> {
    const before = yield* candidate(id)
    if (O.isNone(before)) return O.none()
    const body = yield* visible(api.body(id))
    if (O.isNone(body)) return O.none<Revision>()
    const after = yield* visible(api.file(id))
    if (O.isNone(after)) return O.none<Revision>()
    const revision = yield* snapshot({ before: before.value, body: body.value, file: after.value })
    return O.some(revision)
  })
  const validListingFile = (file: Drive.File): file is Drive.File & { readonly id: string } =>
    validMetadata(file) && validId(file.id)
  const listingIds = Effect.fnUntraced(function* (
    page: Drive.FileList
  ): Effect.fn.Return<ReadonlyArray<string>, ReadFailed> {
    if ((P.isNotUndefined(page.incompleteSearch) && page.incompleteSearch !== false) || !A.isArray(page.files))
      return yield* uncertain
    const ids = A.empty<string>()
    for (const file of page.files) {
      if (!validListingFile(file)) return yield* malformed
      if (eligible(file)) ids.push(file.id)
    }
    return A.dedupe(ids)
  })
  return Effect.fnUntraced(function* (
    position: O.Option<Redacted.Redacted<Progress>>
  ): Effect.fn.Return<Page, ReadFailed> {
    const previous = O.map(position, Redacted.value)
    if (O.isSome(previous) && !Scope.equivalence(previous.value.scope, scope))
      return yield* ReadFailed.make({ scopeMismatch: true, retryable: false })
    const known = O.match(previous, { onNone: A.empty<string>, onSome: (p) => p.known })
    const lost = () => Page.make({ documents: [], unavailable: known, next: O.none() })
    if (!(yield* allowed)) return lost()
    const finish = Effect.fnUntraced(function* ({
      documents,
      unavailable,
      watermark,
      scan
    }: {
      readonly documents: ReadonlyArray<Revision>
      readonly unavailable: ReadonlyArray<string>
      readonly watermark: Redacted.Redacted<string>
      readonly scan: O.Option<Scan>
    }): Effect.fn.Return<Page, ReadFailed> {
      if (!(yield* allowed)) return lost()
      const kept = A.difference(known, unavailable)
      const progress = Progress.make({
        scope,
        known: A.dedupe([...kept, ...A.map(documents, (d) => d.id)]),
        watermark,
        scan
      })
      return Page.make({ documents, unavailable, next: O.some(Redacted.make(progress)) })
    })
    const listing = Effect.fnUntraced(function* ({
      watermark,
      scan
    }: {
      readonly watermark: Redacted.Redacted<string>
      readonly scan: O.Option<Scan>
    }): Effect.fn.Return<Page, ReadFailed | Drive.ListFilesError> {
      const page = yield* api.list({
        folder,
        pageToken: O.match(scan, { onNone: () => undefined, onSome: (s) => Redacted.value(s.page) })
      })
      const ids = yield* listingIds(page)
      const hydrated = yield* Effect.forEach(ids, hydrate, { concurrency: 1 })
      const documents = A.getSomes(hydrated)
      const pending = O.match(scan, { onNone: () => known, onSome: (s) => s.unseen })
      const unseen = A.difference(
        pending,
        A.map(documents, (d) => d.id)
      )
      if (P.isUndefined(page.nextPageToken))
        return yield* finish({ documents, unavailable: unseen, watermark, scan: O.none() })
      if (!present(page.nextPageToken)) return yield* malformed
      return yield* finish({
        documents,
        unavailable: [],
        watermark,
        scan: O.some(Scan.make({ page: Redacted.make(page.nextPageToken), unseen }))
      })
    })
    const restart = Effect.gen(function* () {
      const start = yield* api.start
      if (!present(start.startPageToken)) return yield* malformed
      return yield* listing({ watermark: Redacted.make(start.startPageToken), scan: O.none() })
    }).pipe(Effect.mapError(pageFailure))
    if (O.isNone(previous)) return yield* restart
    const { watermark, scan } = previous.value
    const isDriveEvent = (change: Drive.Change) => P.isUndefined(change.fileId) && P.isUndefined(change.file)
    // A change record is a hint. Only a fresh file read can establish membership for a known ID.
    const consistentId = (change: Drive.Change) => P.isUndefined(change.file) || change.file?.id === change.fileId
    const relevant = Effect.fnUntraced(function* (
      changes: Drive.ChangeList_
    ): Effect.fn.Return<MutableHashMap.MutableHashMap<string, Drive.Change>, ReadFailed> {
      const latest = MutableHashMap.empty<string, Drive.Change>()
      const included = (id: string) => A.contains(known, id) || MutableHashMap.has(latest, id)
      const matches = (change: Drive.Change) => P.isNotUndefined(change.file) && eligible(change.file)
      for (const change of changes) {
        const id = change.fileId
        if (isDriveEvent(change)) continue
        if (!validId(id) || !consistentId(change)) return yield* malformed
        if (included(id) || matches(change)) MutableHashMap.set(latest, id, change)
      }
      return latest
    })
    const changeCursor = (page: Drive.ChangeList) =>
      P.isUndefined(page.nextPageToken) ? page.newStartPageToken : page.nextPageToken
    const delta = Effect.gen(function* () {
      const page = yield* api.changes(Redacted.value(watermark))
      const cursor = changeCursor(page)
      if (!present(cursor) || !A.isArray(page.changes)) return yield* malformed
      const latest = yield* relevant(page.changes)
      const documents = A.empty<Revision>()
      const unavailable = A.empty<string>()
      for (const [id, change] of latest) {
        const revision = change.removed === true ? O.none<Revision>() : yield* hydrate(id)
        if (O.isSome(revision)) documents.push(revision.value)
        else if (A.contains(known, id)) unavailable.push(id)
      }
      return yield* finish({ documents, unavailable, watermark: Redacted.make(cursor), scan: O.none() })
    })
    return yield* (O.isSome(scan) ? listing({ watermark, scan }) : delta).pipe(
      Effect.catch((e) => (expired(e) ? restart : e.pipe(pageFailure, Effect.fail)))
    )
  })
}
