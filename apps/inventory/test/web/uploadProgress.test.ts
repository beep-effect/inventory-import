/**
 * What the Upload step keeps in the browser while a file is on its way: the saved progress under the screen name
 * upload, for the member signed in. The key and the stored text are written out byte for byte. The rule that would
 * hurt if wrong: a moved or split file that changes the screen name or the stored text makes a reload in the middle of
 * an upload ask for the file again instead of offering Continue.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as React from "react"
import * as ReactDOMStatic from "react-dom/static"
import { vi } from "vitest"

import type { FileUploadProps } from "@inventory/ui/components/file-upload"

import { openPage, pageStart, signedInAs } from "./support/page.ts"

vi.mock("sonner", () => ({
  toast: Object.assign(() => 0, { dismiss: () => undefined, error: () => 0, loading: () => 0, success: () => 0 })
}))
// Drawn on a server, where nothing can be pressed: the file box hands its choice to the test instead.
vi.mock("@inventory/ui/components/file-upload", { spy: true })

/** Lets the page's own work go on, turn by turn, until `done` holds: no real wait. */
const until = (done: () => boolean): Effect.Effect<void> => Effect.repeat(Effect.yieldNow, { until: done })

/** Where Dana's upload is kept, written out. */
const key = "progress:v1:org_prairie:mem_dana:upload"

/** A page of the app signed in as Dana, its browser keeping `kept`, with the Upload step drawn on it. */
const uploadStep = Effect.fnUntraced(function* (kept: Record<string, string>): Effect.fn.Return<{
  readonly page: ReturnType<typeof openPage>
  readonly html: string
  readonly choose: (file: File) => void
}> {
  const page = openPage({ ...pageStart(), kept })
  vi.resetModules()
  // The page normally binds Catalog at startup. File selection runs on that runtime outside the registry.
  yield* Effect.promise(() => import("../../src/web/lib/Api.runtime.ts"))
  const [root, atomReact, step, fileUpload, members] = yield* Effect.all(
    [
      Effect.promise(() => import("../../src/web/lib/Root.atoms.ts")),
      Effect.promise(() => import("@effect/atom-react")),
      Effect.promise(() => import("@inventory/catalog-web/UploadStep")),
      Effect.promise(() => import("@inventory/ui/components/file-upload")),
      Effect.promise(() => import("@inventory/client/MemberAtoms")),
      // The app's start binds the catalog's screens to its runtime: the step reads the time it saves at there.
      Effect.promise(() => import("../../src/web/lib/Api.runtime.ts"))
    ],
    { concurrency: "unbounded" }
  )
  const registry = root.rootRegistry({ api: Layer.empty })
  yield* until(() => A.isReadonlyArrayNonEmpty(page.asked))
  page.asked[0]?.answer(signedInAs({ who: "dana", organization: "prairie" }), 200)
  yield* until(() => O.isSome(registry.get(members.member)))
  const chosen: Array<FileUploadProps["onAccept"]> = []
  vi.mocked(fileUpload.FileUpload).mockImplementation((props) => {
    chosen.push(props.onAccept)
    return React.createElement(React.Fragment)
  })
  const { prelude } = yield* Effect.promise(() =>
    ReactDOMStatic.prerender(
      React.createElement(
        atomReact.RegistryContext,
        { value: registry },
        React.createElement(step.UploadStep, { canImport: true, viewOnly: false })
      )
    )
  )
  const html = yield* Effect.promise(() => new Response(prelude).text())
  const accept = chosen[0]
  assertDefined(accept)
  return { page, html, choose: (file: File) => accept([file]) }
})

describe("the Upload step's saved progress", () => {
  it.live(
    "is kept under progress:v1, Dana's organization and member, and upload, when she chooses a file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const t = yield* uploadStep({})
      // The save reads the clock of the runtime the catalog is bound to, the app's own: the wall clock. So the time
      // it is saved at is held between two reads of that clock, and the rest of the text exactly.
      const before = yield* DateTime.now
      t.choose(new File(["sku,qty\n"], "items.csv", { lastModified: 0 }))
      const after = yield* DateTime.now
      const kept = t.page.kept[key]
      assertDefined(kept)
      const [text, savedAt] = Str.split('"savedAt":"')(kept)
      assertDefined(savedAt)
      expect(text).toBe(
        '{"version":1,"step":"upload","file":{"name":"items.csv","size":8,"lastModified":0,"sheet":null},' +
          '"review":null,"decided":0,"needed":0,'
      )
      const savedBetween = pipe(
        savedAt,
        Str.replace('"}', ""),
        DateTime.make,
        O.map(DateTime.between({ minimum: before, maximum: after }))
      )
      expect(savedBetween).toEqual(O.some(true))
    })
  )

  it.live(
    "kept under that key, is what the step offers to continue after a reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const stored =
        '{"version":1,"step":"upload","file":{"name":"items_messy.csv","size":1797,"lastModified":0,"sheet":null},' +
        '"review":null,"decided":0,"needed":0,"savedAt":"2026-11-29T12:00:00.000Z"}'
      const offered = "Stopped before it was saved. Continue reads it again from this browser."
      const kept = yield* uploadStep({ [key]: stored })
      const elsewhere = yield* uploadStep({ "progress:v1:org_prairie:mem_dana:import": stored })
      expect([
        Str.includes(offered)(kept.html),
        Str.includes("items_messy.csv")(kept.html),
        Str.includes(offered)(elsewhere.html)
      ]).toEqual([true, true, false])
    })
  )
})
