/**
 * Real conditional writes, sender stamps and enrollment files are exercised with invented evidence.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Hex from "effect/encoding/Hex"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestConsole from "effect/testing/TestConsole"

import { build } from "esbuild"
import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import { TransferStopped } from "@beep/agent-record/AgentRecordTool"
import { LocalEnrollmentFromJson } from "@beep/agent-record/LocalEnrollment"

import { enrollCommand, sendCommand } from "../src/Transfer.command.ts"
import { send } from "../src/Transfer.task.ts"

const run = "2026-12-03T01-00-00-000Z-000001"
const fake = () => Hex.encode(crypto.getRandomValues(new Uint8Array(32)))

layer(Layer.merge(NodeServices.layer, FetchHttpClient.layer))("local ingest", (it) => {
  it.effect(
    "binds identity, refuses replacement and deletion, resumes delivery, then enforces revocation",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError | CliError.CliError | S.SchemaError | PlatformError.PlatformError | TransferStopped,
      | Scope.Scope
      | Path.Path
      | FileSystem.FileSystem
      | HttpClient.HttpClient
      | Command.Environment
      | ChildProcessSpawner.ChildProcessSpawner
    > {
      const path = yield* Path.Path
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      const bundle = yield* Effect.promise(() =>
        build({
          entryPoints: [
            fileURLToPath(new URL("../../../../drivers/agent-record-ingest/src/internal/Worker.ts", import.meta.url))
          ],
          write: false,
          format: "esm",
          platform: "browser",
          bundle: true
        })
      )
      const script = bundle.outputFiles[0]?.text ?? ""
      const admin = fake()
      const worker = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new Miniflare(
              convertV4MiniflareOptions({
                modules: true,
                script,
                compatibilityDate: "2026-11-01",
                compatibilityFlags: ["nodejs_compat"],
                r2Buckets: ["EVIDENCE"],
                bindings: { AGENT_RECORD_ADMIN: admin }
              })
            )
        ),
        (mf) => Effect.promise(() => mf.dispose())
      )
      const url = (yield* Effect.promise(() => worker.ready)).origin
      const tokenFile = path.join(root, ".config", "agent-record", "token")
      const enrollmentFile = path.join(root, ".config", "agent-record", "enrollment.json")
      const config = ConfigProvider.fromUnknown({ HOME: root, AGENT_RECORD_ADMIN: admin })
      yield* Command.runWith(enrollCommand, { version: "0.0.0" })([
        "--worker",
        url,
        "--person",
        "octocat",
        "--machine",
        "studio",
        "--repository",
        "example/project=/tmp/invented"
      ]).pipe(Effect.provideService(ConfigProvider.ConfigProvider, config))
      strictEqual((yield* fs.stat(tokenFile)).mode & 0o777, 0o600)
      const saved = yield* fs.readFileString(enrollmentFile)
      const enrolled = yield* S.decodeEffect(LocalEnrollmentFromJson)(saved)
      strictEqual(enrolled.worker, url)
      strictEqual(enrolled.repositories[0].repository, "example/project")
      const token = yield* fs.readFileString(tokenFile)
      const evidence = `${url}/runs/${run}?file=receipts.json&person=impostor`
      const call = (input: {
        readonly method: string
        readonly credential: string
        readonly target: string
        readonly body?: string
      }) =>
        Effect.promise(() =>
          worker.dispatchFetch(input.target, {
            method: input.method,
            headers: {
              Authorization: `Bearer ${input.credential}`,
              "content-type": "application/octet-stream",
              "x-machine": "impostor"
            },
            ...(input.body === undefined ? {} : { body: input.body })
          })
        )
      const put = (body: string) => call({ method: "PUT", target: evidence, credential: token, body })
      strictEqual((yield* put("first")).status, 204)
      strictEqual((yield* put("replacement")).status, 409)
      strictEqual((yield* call({ method: "DELETE", target: evidence, credential: token })).status, 403)
      const bucket = yield* Effect.promise(() => worker.getR2Bucket("EVIDENCE"))
      const kept = yield* Effect.promise(() => bucket.get(`evidence/octocat/studio/${run}/receipts.json`))
      assertTrue(kept !== null)
      strictEqual(kept?.customMetadata?.person, "octocat")
      strictEqual(kept?.customMetadata?.machine, "studio")
      assertTrue(Boolean(kept?.customMetadata?.receivedAt))
      const original = kept === null ? undefined : yield* Effect.promise(() => kept.text())
      strictEqual(original, "first")
      const folder = path.join(root, "outbox", run)
      const segmentHash = yield* Effect.promise(() =>
        crypto.subtle.digest("SHA-256", new TextEncoder().encode("bytes"))
      )
      const segment = `${Hex.encode(new Uint8Array(segmentHash))}.seg`
      yield* fs.makeDirectory(path.join(folder, "segments"), { recursive: true })
      yield* fs.writeFileString(path.join(folder, "segments", segment), "bytes")
      yield* fs.writeFileString(path.join(folder, "receipts.json"), "first")
      yield* fs.writeFileString(path.join(folder, "manifest.json"), "{}")
      const deliver = send({ data: root, url, tokenFile })
      const sendCli = Command.runWith(sendCommand, { version: "0.0.0" })(["--data", root]).pipe(
        Effect.provideService(ConfigProvider.ConfigProvider, config)
      )
      yield* sendCli
      const lines = yield* TestConsole.logLines
      assertTrue(A.contains(lines, "Sent 1 run, 3 objects, 12 bytes."))
      const remaining = yield* fs.readDirectory(path.join(root, "outbox"))
      deepStrictEqual(remaining, [])
      const archived = yield* fs.exists(path.join(root, "sent", run, "manifest.json"))
      assertTrue(archived)
      yield* sendCli
      const second = yield* deliver
      deepStrictEqual(second, { runs: 0, objects: 0, bytes: 0 })
      const hashed = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))
      const digest = Hex.encode(new Uint8Array(hashed))
      const revoke = `${url}/writers/${digest}`
      strictEqual((yield* call({ method: "DELETE", target: revoke, credential: token })).status, 401)
      strictEqual((yield* call({ method: "DELETE", target: revoke, credential: admin })).status, 204)
      strictEqual((yield* put("revoked")).status, 401)
      yield* fs.rename(path.join(root, "sent", run), folder)
      const rejected = yield* Effect.result(deliver)
      assertFailure(
        rejected,
        TransferStopped.make({ reason: `The Worker did not acknowledge ${run}/segments/${segment}.` })
      )
      const pending = yield* fs.readDirectory(path.join(root, "outbox"))
      deepStrictEqual(pending, [run])
      strictEqual((yield* call({ method: "PUT", target: evidence, credential: fake(), body: "unknown" })).status, 401)
    }),
    30000
  )
})
