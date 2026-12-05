/**
 * `dev https`: the dev server over HTTPS with a local certificate, so the app runs the way a deployed copy does: an
 * https: origin, Secure cookies once sign-in is added, and HSTS that the browser actually applies. Optional: `bun run
 * dev` stays plain HTTP and needs none of this. Its words pass through to Vite (`bun run dev:https -- --port 5174
 * --strictPort`).
 *
 * The certificate comes from, in order:
 * 1. DEV_HTTPS_CERT and DEV_HTTPS_KEY, if both are set: your own certificate and key files (PEM).
 * 2. .wrangler/certs/localhost.pem, made by an earlier run.
 * 3. mkcert (https://github.com/FiloSottile/mkcert), which this command runs to make one for localhost, 127.0.0.1 and
 *    ::1. For the browser to trust it, run `mkcert -install` once per machine: it adds mkcert's local certificate
 *    authority to the system and browser trust stores. This command never runs that; it changes what the machine
 *    trusts, so it is your call. Without it the page still loads after the browser's certificate warning.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import type { CertificatePair } from "./Https.rules.ts"
import { madeLines, mkcertArgs, noCertificate, ownPair } from "./Https.rules.ts"

/** An environment variable that may be set, read as text. */
const optional = (name: string) => Config.option(Config.String(name)).pipe(Effect.orElseSucceed(O.none))

/** The pair mkcert makes in `.wrangler/certs`, when it is not there yet. */
const made = Effect.fn("dev.https.made")(function* (
  pair: CertificatePair
): Effect.fn.Return<void, CommandFailed | ToolExited | ToolUnstarted, App | FileSystem.FileSystem> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const there = yield* Effect.forEach([pair.cert, pair.key], app.exists, { concurrency: 1 })
  if (A.every(there, (is) => is)) return
  const version = yield* app
    .capture({ command: "mkcert", args: ["-version"], env: {} })
    .pipe(Effect.orElseSucceed(() => ({ stdout: "", stderr: "", code: 1 })))
  if (version.code !== 0) return yield* CommandFailed.make({ message: noCertificate })
  const folder = app.file(".wrangler", "certs")
  yield* fs
    .makeDirectory(folder, { recursive: true })
    .pipe(
      Effect.mapError((cause) =>
        CommandFailed.make({ file: folder, message: `${folder} could not be made: ${cause.message}` })
      )
    )
  const code = yield* app.attach({ command: "mkcert", args: mkcertArgs(pair), env: {} })
  if (code !== 0) return yield* ToolExited.make({ tool: "mkcert", code })
  yield* Effect.forEach(madeLines, (line) => Console.log(line), { concurrency: 1, discard: true })
})

/**
 * Vite started with the certificate and key handed over as text (vite.config.ts, `buildSettings`, reads no file), on
 * the terminal's own streams; its exit code becomes the command's.
 *
 * @category commands
 */
export const https = Effect.fn("dev.https")(function* (input: {
  readonly words: ReadonlyArray<string>
}): Effect.fn.Return<void, CommandFailed | ToolExited | ToolUnstarted, App | FileSystem.FileSystem> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const cert = yield* optional("DEV_HTTPS_CERT")
  const key = yield* optional("DEV_HTTPS_KEY")
  const madePair: CertificatePair = {
    cert: app.file(".wrangler", "certs", "localhost.pem"),
    key: app.file(".wrangler", "certs", "localhost-key.pem")
  }
  const pair = yield* O.match(ownPair({ cert, key }), {
    onNone: () => made(madePair).pipe(Effect.as(madePair)),
    onSome: (own) => Effect.succeed(own)
  })
  // Vite as `bun run dev` starts it, through the installed Vite executable: under bun's runtime the Cloudflare plugin's
  // workerd cannot be reached ("ECONNREFUSED ... __vite_plugin_cloudflare_get_export_types__").
  const vite = yield* app.installed(".bin/vite")
  const read = (path: string) =>
    fs
      .readFileString(path)
      .pipe(
        Effect.mapError((cause) =>
          CommandFailed.make({ file: path, message: `${path} could not be read: ${cause.message}` })
        )
      )
  const certPem = yield* read(pair.cert)
  const keyPem = yield* read(pair.key).pipe(Effect.map(Redacted.make))
  const code = yield* app.attach({
    command: vite,
    args: input.words,
    env: { INVENTORY_HTTPS_CERT_PEM: certPem, INVENTORY_HTTPS_KEY_PEM: keyPem }
  })
  if (code !== 0) return yield* ToolExited.make({ tool: "vite", code })
})

const words = Argument.String("vite-words").pipe(
  Argument.withDescription("Words for Vite, as `vite` takes them (--port 5174 --strictPort)"),
  Argument.variadic()
)

/**
 * `dev https [vite words...]`.
 *
 * @category commands
 */
export const httpsCommand = Command.make("https", { words }, (input) =>
  https({ words: A.fromIterable(input.words) })
).pipe(
  Command.withDescription("Start the dev server over HTTPS with a local certificate"),
  example({ does: "Starts the dev server over HTTPS with a local certificate" })
)
