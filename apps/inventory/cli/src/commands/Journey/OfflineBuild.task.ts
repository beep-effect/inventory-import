/**
 * Build the app in a private copy, so that the checkout's own build stays as it is.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as Path from "effect/Path"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { identity } from "../Build/Identity.command.ts"
import { JourneyFailed } from "./Journey.errors.ts"

// Cloudflare cleans its output relative to the Vite root. Use a unique sibling of the
// evidence directory at the same depth as the app so workspace imports still resolve.
const buildRoot = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const scratch = app.file("../../.scratch")
  // Git ignores the folder, so a fresh checkout has none.
  yield* fs.makeDirectory(scratch, { recursive: true }).pipe(JourneyFailed.mapError())
  const root = yield* fs
    .makeTempDirectoryScoped({ directory: scratch, prefix: "offline-build-" })
    .pipe(JourneyFailed.mapError())
  // The preview bundler follows every project reference, including test and CLI configs.
  const projects = yield* fs.glob("tsconfig*.json", { root: app.dir }).pipe(JourneyFailed.mapError())
  yield* fs.makeDirectory(root + "/cli").pipe(JourneyFailed.mapError())
  for (const file of [
    "src",
    "public",
    "index.html",
    "cloudflare.config.ts",
    "vite.config.ts",
    "package.json",
    "cli/tsconfig.json",
    ...projects
  ]) {
    yield* fs.copy(app.file(file), root + "/" + file).pipe(JourneyFailed.mapError())
  }
  return root
})

/** A copy of the app and the fixture that takes the place of its migrations. */
interface Versions {
  readonly root: string
  readonly fixture: "BrowserBefore.ts" | "BrowserUpgrade.ts"
}

/**
 * Give the copy a private database with the versions of a fixture. The copied app finds this package before the
 * workspace's own, so the app's build is the ordinary one. The fixture stands where the migrations stand. It imports
 * them by its path in the tests, which from there leads one folder deeper.
 */
const withVersions = Effect.fnUntraced(function* ({
  fixture,
  root
}: Versions): Effect.fn.Return<void, JourneyFailed, App | FileSystem.FileSystem> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const shipped = app.file("../../packages/catalog/local")
  const copy = `${root}/catalog/local`
  const versions = `${copy}/src/internal/migrations.ts`
  const scope = `${root}/node_modules/@inventory`
  yield* Effect.gen(function* () {
    yield* fs.makeDirectory(`${copy}/src/src/internal`, { recursive: true })
    yield* fs.copy(`${shipped}/package.json`, `${copy}/package.json`)
    yield* fs.copy(`${shipped}/src`, `${copy}/src`)
    yield* fs.rename(versions, `${copy}/src/src/internal/migrations.ts`)
    yield* fs.copy(`${shipped}/test/${fixture}`, versions)
    yield* fs.makeDirectory(scope, { recursive: true })
    yield* fs.symlink(copy, `${scope}/catalog-local`)
  }).pipe(JourneyFailed.mapError())
})

const bundle = Effect.gen(function* () {
  const app = yield* App
  const vite = yield* app.installed("vite/bin/vite.js")
  const code = yield* app.attach({
    command: "node",
    args: [vite, "build"],
    env: { WRANGLER_SEND_METRICS: "false" }
  })
  if (code !== 0) return yield* CommandFailed.make({ message: "Could not build the app in its private copy." })
  yield* identity()
})

const builtIn = Effect.fnUntraced(function* (
  root: string
): Effect.fn.Return<
  Context.Context<App>,
  CommandFailed | JourneyFailed | ToolUnstarted,
  App | ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Scope.Scope | Stdio.Stdio
> {
  const built = yield* Layer.build(App.inFolder(root))
  yield* bundle.pipe(Effect.provideContext(built))
  return built
})

/**
 * The ordinary build, as the app the preview serves. Its folder is removed when the scope closes.
 *
 * **Details**
 *
 * With `otherVersions` the worker's name can pick an older, a newer or a failing version of the private database.
 *
 * @category programs
 */
export const builtOffline = Effect.fnUntraced(function* ({
  otherVersions
}: {
  readonly otherVersions: boolean
}): Effect.fn.Return<
  Context.Context<App>,
  CommandFailed | JourneyFailed | ToolUnstarted,
  App | ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Scope.Scope | Stdio.Stdio
> {
  const root = yield* buildRoot
  if (otherVersions) yield* withVersions({ root, fixture: "BrowserUpgrade.ts" })
  return yield* builtIn(root)
})

/**
 * The same app with the private database of the version before, as a browser holds it that has not seen the newest
 * migration. Its folder is removed when the scope closes.
 *
 * @category programs
 */
export const builtBefore = Effect.gen(function* () {
  const root = yield* buildRoot
  yield* withVersions({ root, fixture: "BrowserBefore.ts" })
  return yield* builtIn(root)
})
