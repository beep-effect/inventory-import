/**
 * Real SDK requests against a strict sequence of synthetic responses.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Inspectable from "effect/Inspectable"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"

import type { ReadFailed } from "@beep/google-workspace/Errors"
import type { Page } from "@beep/google-workspace/Model"
import { Scope as FolderScope } from "@beep/google-workspace/Model"
import { Workspace } from "@beep/google-workspace/Workspace"

const identityFields = { connection: "test", principal: "alex", folder: "approved" }
const scope = FolderScope.make(identityFields)
const doc = {
  id: "d1",
  mimeType: "application/vnd.google-apps.document",
  trashed: false,
  parents: ["approved"],
  version: "1",
  webViewLink: "https://docs.google.com/document/d/d1/edit",
  permissions: [{ id: "p", role: "reader", type: "user" }]
}
const folder = {
  path: "files/approved",
  json: { id: "approved", mimeType: "application/vnd.google-apps.folder", trashed: false }
}
const start = { path: "changes/startPageToken", json: { startPageToken: "base" } }
const list = { path: "files", json: { files: [doc] } }
const file = { path: "files/d1", json: doc }
const tab = (text: string) => ({
  documentTab: { body: { content: [{ paragraph: { elements: [{ textRun: { content: text } }] } }] } }
})
const body = (day: string) => ({
  path: "documents/d1",
  json: {
    documentId: "d1",
    tabs: [
      {
        tabProperties: { tabId: "root" },
        ...tab("Report shortages "),
        childTabs: [{ tabProperties: { tabId: "child" }, ...tab("on " + day) }]
      }
    ]
  }
})
const scan = [folder, start, list, file, body("Friday"), file, folder]
const changes = {
  path: "changes",
  cursor: "base",
  json: { changes: [{ fileId: "d1", file: doc }], newStartPageToken: "next" }
}
const refusal = {
  error: { code: 403, errors: [{ reason: "insufficientFilePermissions" }], message: "Report shortages on Friday" }
}
const denied = { path: "files/d1", status: 403, json: refusal }
const throttle = {
  path: "changes",
  cursor: "base",
  status: 429,
  json: { error: { code: 429, message: "Report shortages on Friday" } }
}
const fixture = (
  steps: ReadonlyArray<{
    readonly path: string
    readonly json: unknown
    readonly status?: number
    readonly cursor?: string
  }>
) => {
  let index = 0
  const client = HttpClient.make((request, url) =>
    Effect.sync(() => {
      const step = A.getUnsafe(steps, index++)
      expect(request.method).toBe("GET")
      expect(request.headers.authorization).toBe("Bearer offline-fixture")
      expect(url.origin + url.pathname).toBe(
        (Str.startsWith(step.path, "documents/")
          ? "https://docs.googleapis.com/v1/"
          : "https://www.googleapis.com/drive/v3/") + step.path
      )
      expect(O.fromNullishOr(url.searchParams.get("pageToken"))).toEqual(O.fromNullishOr(step.cursor))
      if (step.path === "files")
        expect(url.searchParams.get("q")).toBe(
          "'approved' in parents and trashed = false and mimeType = 'application/vnd.google-apps.document'"
        )
      if (Str.startsWith(step.path, "documents/")) expect(url.searchParams.get("includeTabsContent")).toBe("true")
      if (step.path === "files/d1") expect(url.searchParams.get("fields")).toContain("permissions")
      return HttpClientResponse.fromWeb(
        request,
        Response.json(step.json, {
          ...O.match(O.fromNullishOr(step.status), { onNone: () => ({}), onSome: (status) => ({ status }) }),
          headers: R.singleton("Retry-After", "2")
        })
      )
    })
  )
  const connect = (identity: FolderScope) =>
    Layer.build(Workspace.testLayer(identity)).pipe(
      Effect.map(Context.get(Workspace)),
      Effect.provideService(HttpClient.HttpClient, client)
    )
  return { connect, done: () => expect(index).toBe(steps.length), count: () => index }
}

describe("scoped reads", () => {
  it.effect(
    "captures before paging, replays one correction and withdraws a readable move",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed | Page, Scope.Scope> {
      const updated = { ...file, json: { ...doc, version: "2" } }
      const edit = [folder, changes, updated, body("Thursday"), updated, folder]
      const outside = { ...doc, parents: ["elsewhere"] }
      const f = fixture([
        folder,
        start,
        {
          path: "files",
          json: {
            nextPageToken: "more",
            files: [
              outside,
              { ...doc, trashed: true },
              { ...doc, mimeType: "application/vnd.google-apps.shortcut" },
              { ...doc, driveId: "shared" }
            ]
          }
        },
        folder,
        folder,
        { ...list, cursor: "more" },
        file,
        body("Friday"),
        file,
        folder,
        ...edit,
        ...edit,
        folder,
        {
          path: "changes",
          cursor: "next",
          json: {
            newStartPageToken: "last",
            changes: [
              { fileId: "unrelated", file: { ...outside, id: "unrelated" } },
              { fileId: "d1", file: outside }
            ]
          }
        },
        { ...file, json: outside },
        folder
      ])
      const service = yield* f.connect(scope)
      const first = yield* service.read(O.none())
      expect(first.documents).toEqual([])
      const friday = yield* service.read(first.next)
      expect(friday.documents).toMatchObject([
        {
          id: "d1",
          version: "1",
          tabs: [
            { id: "root", text: "Report shortages " },
            { id: "child", text: "on Friday" }
          ],
          permissions: O.some(doc.permissions)
        }
      ])
      expect(friday.documents[0]?.link.href).toBe(doc.webViewLink)
      const corrected = yield* service.read(friday.next)
      const replay = yield* service.read(friday.next)
      expect(corrected.documents[0]?.tabs[1]?.text).toBe("on Thursday")
      expect(A.dedupe(A.map([...corrected.documents, ...replay.documents], (d) => d.id + "@" + d.version))).toEqual([
        "d1@2"
      ])
      const moved = yield* service.read(corrected.next)
      expect(moved.documents).toEqual([])
      expect(moved.unavailable).toEqual(["d1"])
      f.done()
    })
  )
  it.effect(
    "rejects cross-scope replay without HTTP",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed | Page, Scope.Scope> {
      const f = fixture(scan)
      const service = yield* f.connect(scope)
      const page = yield* service.read(O.none())
      for (const change of [{ connection: "other" }, { principal: "other" }, { folder: "other" }]) {
        const other = yield* f.connect(FolderScope.make({ ...identityFields, ...change }))
        const error = yield* Effect.flip(other.read(page.next))
        expect(error.scopeMismatch).toBe(true)
      }
      f.done()
    })
  )
  it.effect(
    "discards a concurrent move or edit and keeps missing permissions unknown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed | Page, Scope.Scope> {
      const unknown = { ...file, json: { ...doc, permissions: undefined } }
      const attempt = [folder, start, list, file, body("Friday")]
      const f = fixture([
        ...attempt,
        { ...file, json: { ...doc, version: "2" } },
        ...attempt,
        { ...file, json: { ...doc, parents: ["outside"] } },
        ...attempt,
        unknown,
        folder
      ])
      const service = yield* f.connect(scope)
      yield* Effect.flip(service.read(O.none()))
      yield* Effect.flip(service.read(O.none()))
      const page = yield* service.read(O.none())
      expect(page.documents[0]?.permissions).toEqual(O.none())
      f.done()
    })
  )
  it.effect(
    "withdraws known IDs for trash, removal, denial and folder loss",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed | Page, Scope.Scope> {
      const f = fixture([
        ...scan,
        folder,
        changes,
        { ...file, json: { ...doc, trashed: true } },
        folder,
        folder,
        { ...changes, json: { changes: [{ fileId: "d1", removed: true }], newStartPageToken: "last" } },
        folder,
        folder,
        changes,
        denied,
        folder,
        { ...denied, path: "files/approved" }
      ])
      const service = yield* f.connect(scope)
      const page = yield* service.read(O.none())
      for (const reason of ["trash", "removal", "denied", "folder"]) {
        const withdrawn = yield* service.read(page.next)
        expect(withdrawn.unavailable).toEqual(["d1"])
        expect(withdrawn.documents).toEqual([])
        expect(O.isNone(withdrawn.next)).toBe(reason === "folder")
      }
      f.done()
    })
  )
  it.effect(
    "honors Retry-After, bounds retries and resumes without leaking a failure body",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed | Page, Scope.Scope> {
      const f = fixture([
        ...scan,
        folder,
        throttle,
        throttle,
        throttle,
        folder,
        changes,
        file,
        body("Friday"),
        file,
        folder
      ])
      const service = yield* f.connect(scope)
      const page = yield* service.read(O.none())
      const fiber = yield* service.read(page.next).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust("1 second")
      expect(f.count()).toBe(9)
      yield* TestClock.adjust("1 second")
      expect(f.count()).toBe(10)
      yield* TestClock.adjust("2 seconds")
      const error = yield* Fiber.join(fiber)
      expect(error.retryable).toBe(true)
      expect(Inspectable.toStringUnknown(error)).not.toMatch(/offline-fixture|Friday/)
      const retry = yield* service.read(page.next)
      expect(retry.unavailable).toEqual([])
      f.done()
    })
  )
  it.effect(
    "reconciles only after the last complete rescan page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed | Page, Scope.Scope> {
      const f = fixture([
        ...scan,
        folder,
        { ...changes, status: 410, json: { error: { code: 410 } } },
        start,
        { path: "files", json: { files: [], nextPageToken: "more" } },
        folder,
        folder,
        { path: "files", cursor: "more", json: { files: [], incompleteSearch: true } },
        folder,
        { path: "files", cursor: "more", json: { files: [] } },
        folder
      ])
      const service = yield* f.connect(scope)
      const page = yield* service.read(O.none())
      const rescan = yield* service.read(page.next)
      expect(rescan.unavailable).toEqual([])
      yield* Effect.flip(service.read(rescan.next))
      const complete = yield* service.read(rescan.next)
      expect(complete.unavailable).toEqual(["d1"])
      f.done()
    })
  )
  it.effect(
    "discovers new IDs on paged changes and suppresses the entire page on final folder denial",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed, Scope.Scope> {
      const added = { ...changes, json: { changes: [{ fileId: "d1", file: doc }], nextPageToken: "delta2" } }
      const second = { ...changes, cursor: "delta2" }
      const f = fixture([
        folder,
        start,
        { path: "files", json: { files: [] } },
        folder,
        folder,
        added,
        file,
        body("Friday"),
        file,
        folder,
        folder,
        second,
        file,
        body("Thursday"),
        file,
        { ...denied, path: "files/approved" }
      ])
      const service = yield* f.connect(scope)
      const initial = yield* service.read(O.none())
      const update = yield* service.read(initial.next)
      expect(update.documents[0]?.id).toBe("d1")
      const lost = yield* service.read(update.next)
      expect(lost.documents).toEqual([])
      expect(lost.unavailable).toEqual(["d1"])
      expect(lost.next).toEqual(O.none())
      f.done()
    })
  )
  it.effect(
    "keeps quota refusals and malformed content distinct from loss of eligibility",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed | Page, Scope.Scope> {
      const f = fixture([
        ...scan,
        folder,
        changes,
        { ...denied, json: { error: { code: 403, errors: [{ reason: "userRateLimitExceeded" }] } } },
        folder,
        changes,
        file,
        { path: "documents/d1", json: { documentId: "d1", tabs: [{}] } },
        file,
        folder,
        changes,
        { path: "files/d1", status: 404, json: { error: { code: 404 } } },
        folder
      ])
      const service = yield* f.connect(scope)
      const initial = yield* service.read(O.none())
      const quota = yield* Effect.flip(service.read(initial.next))
      expect(quota.retryable).toBe(true)
      const malformed = yield* Effect.flip(service.read(initial.next))
      expect(malformed.retryable).toBe(false)
      const lost = yield* service.read(initial.next)
      expect(lost.unavailable).toEqual(["d1"])
      f.done()
    })
  )
  it.effect(
    "rejects malformed initial listing data without suggesting a retry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Page, Scope.Scope> {
      const f = fixture([folder, start, { path: "files", json: { files: [{ id: "broken" }] } }])
      const service = yield* f.connect(scope)
      const error = yield* Effect.flip(service.read(O.none()))
      expect(error.retryable).toBe(false)
      f.done()
    })
  )
  it.effect(
    "skips an unrelated parentless file and advances to the next change page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadFailed, Scope.Scope> {
      const unrelated = { fileId: "shared", file: { id: "shared", mimeType: doc.mimeType, trashed: false } }
      const f = fixture([
        ...scan,
        folder,
        { ...changes, json: { changes: [unrelated], nextPageToken: "continued" } },
        folder,
        folder,
        { ...changes, cursor: "continued" },
        file,
        body("Friday"),
        file,
        folder
      ])
      const service = yield* f.connect(scope)
      const initial = yield* service.read(O.none())
      const skipped = yield* service.read(initial.next)
      expect(skipped.documents).toEqual([])
      expect(skipped.unavailable).toEqual([])
      const next = yield* service.read(skipped.next)
      expect(next.documents[0]?.id).toBe("d1")
      f.done()
    })
  )
})
