/**
 * `build identity`: fails the build when the production Worker bundle could still let a header choose who the actor
 * is, or carries a driver's test layer, a model's test session or Better Auth's Test Utils plugin (which opens a
 * session for any user with no sign-in). What it looks for is in
 * `src/build/ProductionIdentity.rules.ts`, which a test holds (test/server/ProductionIdentity.test.ts). The test
 * identity (`HeaderIdentity` in `@inventory/access-host/AccessTest`) reads `x-acting-as`; the Worker uses the session
 * identity (`@inventory/access-host/SessionIdentity`). Run by `bun run build` after `vite build`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { markersIn } from "../../../../src/build/ProductionIdentity.rules.ts"
import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

/** One marker found in one file of the bundle. */
export interface Found {
  readonly file: string
  readonly marker: string
}

/**
 * The sentence when the bundle is clean.
 *
 * @category rules
 */
export const cleanSentence = (files: number): string =>
  `Production identity check OK: no header identity in ${files} Worker files; sign-in is the only way in.`

/**
 * The sentence when the bundle carries a marker: each file and marker on a line of its own.
 *
 * @category rules
 */
export const foundSentence = (found: ReadonlyArray<Found>): string =>
  `Production identity check FAILED: a test-only way in (the header identity, a test layer or Better Auth's Test Utils) is in the Worker bundle.\n  ${A.join(
    A.map(found, ({ file, marker }) => `${file}: "${marker}"`),
    "\n  "
  )}`

/**
 * The sentence when `dist/` holds no Worker build, or more than one.
 *
 * @category rules
 */
export const notOneSentence = (count: number): string =>
  `Production identity check FAILED: expected one Worker build in dist/, found ${count}.`

/**
 * The Worker's build in `dist/` scanned. The Cloudflare plugin names its folder after the Worker, with "_" for "-"
 * ("acme-app" builds to dist/acme_app/); it is found by its wrangler.json, so no name is guessed. A `dist/` that is
 * not there holds no Worker build.
 *
 * @category commands
 */
export const identity = Effect.fn("build.identity")(function* (): Effect.fn.Return<
  void,
  CommandFailed,
  App | FileSystem.FileSystem
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const unreadable = (path: string) => (cause: { readonly message: string }) =>
    CommandFailed.make({
      file: path,
      message: `Production identity check FAILED: ${path} could not be read: ${cause.message}`
    })
  const dist = app.file("dist")
  const names = (yield* app.exists(dist)) ? yield* fs.readDirectory(dist).pipe(Effect.mapError(unreadable(dist))) : []
  const workers = yield* Effect.filter(names, (name) => app.exists(app.file("dist", name, "wrangler.json")), {
    concurrency: 1
  })
  if (A.length(workers) !== 1) return yield* CommandFailed.make({ message: notOneSentence(A.length(workers)) })
  const dir = app.file("dist", ...workers)
  const assets = yield* fs.readDirectory(`${dir}/assets`).pipe(Effect.mapError(unreadable(`${dir}/assets`)))
  const files = ["index.js", ...A.map(A.filter(assets, Str.endsWith(".js")), (name) => `assets/${name}`)]
  const found = yield* Effect.forEach(
    files,
    (file) =>
      fs.readFileString(`${dir}/${file}`).pipe(
        Effect.mapBoth({
          onFailure: unreadable(file),
          onSuccess: (text) => A.map(markersIn(text), (marker): Found => ({ file, marker }))
        })
      ),
    { concurrency: 1 }
  )
  const all = A.flatten(found)
  if (A.isReadonlyArrayNonEmpty(all)) return yield* CommandFailed.make({ message: foundSentence(all) })
  yield* Console.log(cleanSentence(A.length(files)))
})

/**
 * `build identity`.
 *
 * @category commands
 */
export const identityCommand = Command.make("identity", {}, () => identity()).pipe(
  Command.withDescription(
    "Fail when the production Worker bundle carries the test identity, a test layer or Better Auth's Test Utils"
  ),
  example({
    does: "Fails when the production Worker bundle carries the test identity, a test layer or Better Auth's Test Utils"
  })
)
