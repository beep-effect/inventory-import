/**
 * Build the offline rehearsal in a private copy of the app, so that the checkout's own build stays as it is.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"

import { App } from "../../App.service.ts"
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

const build = Effect.gen(function* () {
  const app = yield* App
  const vite = yield* app.installed("vite/bin/vite.js")
  const code = yield* app.attach({
    command: "node",
    args: [vite, "build", "--mode", "offline-rehearsal"],
    env: { WRANGLER_SEND_METRICS: "false", INVENTORY_OFFLINE_MIGRATIONS: "trial" }
  })
  if (code !== 0) return yield* CommandFailed.make({ message: "Could not build the isolated offline rehearsal." })
  yield* identity()
})

/**
 * The built rehearsal, as the app the preview serves. Its folder is removed when the scope closes.
 *
 * @category programs
 */
export const builtOffline = Effect.gen(function* () {
  const root = yield* buildRoot
  const rehearsal = yield* Layer.build(App.inFolder(root))
  yield* build.pipe(Effect.provideContext(rehearsal))
  return rehearsal
})
