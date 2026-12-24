/**
 * Push to the Git Worker on Alchemy's local providers. A fresh checkout must be able to read the original file
 * by its commit hash after another push. The mirror key grants no management or tenant access.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Test from "@alchemy.run/test/Vitest"
import * as Alchemy from "alchemy"

import GitWorker, { MirrorCredential } from "@beep/infra/GitWorker"

const state = Alchemy.inMemoryState()
const providers = Cloudflare.providers().pipe(
  Layer.provideMerge(Layer.mergeAll(FetchHttpClient.layer, NodeFileSystem.layer))
)
const token = Redacted.make("synthetic-source-mirror-credential-for-tests")
const local = Alchemy.Stack(
  "inventory-git-test",
  { providers, state },
  Effect.gen(function* () {
    const worker = yield* GitWorker.pipe(Effect.provideService(MirrorCredential, O.some(token)))
    return { url: worker.url }
  })
)

const { test, beforeAll, afterAll, deploy, destroy } = Test.make({ providers, state, dev: true, stage: "dev_gittest" })
const deployed = beforeAll(deploy(local), { timeout: 180_000 })
afterAll(destroy(local), { timeout: 120_000 })

test(
  "only the mirror accepts a push and a fresh clone reads both versions by commit",
  Effect.gen(function* () {
    const worker = yield* deployed
    const origin = Str.replace(/\/$/, "")(String(worker.url))
    expect(origin).toMatch(/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/)
    const remote = `${origin}/beep-effect/inventory-import.git`
    const fs = yield* FileSystem.FileSystem
    const cwd = yield* fs.makeTempDirectoryScoped()
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const git = Effect.fn("GitWorkerTest.git")(function* (
      ...args: ReadonlyArray<string>
    ): Effect.fn.Return<string, PlatformError.PlatformError | S.SchemaError, Scope.Scope> {
      const handle = yield* spawner.spawn(
        ChildProcess.make("git", args, {
          cwd,
          extendEnv: true,
          env: {
            GIT_TERMINAL_PROMPT: "0",
            GIT_CONFIG_COUNT: "1",
            GIT_CONFIG_KEY_0: `http.${remote}.extraHeader`,
            GIT_CONFIG_VALUE_0: Redacted.make(`Authorization: Bearer ${Redacted.value(token)}`)
          }
        })
      )
      const [code, out, error] = yield* Effect.all(
        [
          handle.exitCode,
          handle.stdout.pipe(Stream.decodeText, Stream.mkString),
          handle.stderr.pipe(Stream.decodeText, Stream.mkString)
        ],
        { concurrency: "unbounded" }
      )
      expect(code, error).toBe(0)
      return yield* S.decodeEffect(S.Trim)(out)
    })
    const initial = yield* git("ls-remote", "--heads", remote, "refs/heads/main")
    expect(initial).toBe("")
    yield* git("init", "-b", "main")
    yield* git("config", "user.name", "Mirror test")
    yield* git("config", "user.email", "mirror@example.invalid")
    const publish = Effect.fn("GitWorkerTest.publish")(function* (
      text: string
    ): Effect.fn.Return<string, PlatformError.PlatformError | S.SchemaError, Scope.Scope> {
      yield* fs.writeFileString(`${cwd}/item.txt`, text)
      yield* git("add", "item.txt")
      yield* git("-c", "commit.gpgSign=false", "commit", "-m", text)
      const head = yield* git("rev-parse", "HEAD")
      if (text === "first") {
        const bootstrap = "refs/beep/mirror-bootstrap"
        yield* git("push", remote, `+HEAD:${bootstrap}`)
        const seeded = yield* git("ls-remote", "--refs", remote)
        expect(seeded).toBe(`${head}\t${bootstrap}`)
      }
      yield* git("push", "--mirror", "--atomic", remote)
      const published = yield* git("ls-remote", "--refs", remote)
      expect(published).toBe(`${head}\trefs/heads/main`)
      return head
    })
    const first = yield* publish("first")
    const second = yield* publish("second")
    yield* git("clone", "--bare", remote, "fresh.git")
    const original = yield* git("--git-dir=fresh.git", "show", `${first}:item.txt`)
    const updated = yield* git("--git-dir=fresh.git", "show", `${second}:item.txt`)
    expect(original).toBe("first")
    expect(updated).toBe("second")

    const client = yield* HttpClient.HttpClient
    const discovery = `${remote}/info/refs?service=git-upload-pack`
    const anonymous = yield* client.get(discovery)
    expect(anonymous.status).toBe(404)
    const wrong = yield* client.execute(HttpClientRequest.get(discovery).pipe(HttpClientRequest.bearerToken("wrong")))
    expect(wrong.status).toBe(404)
    for (const path of [
      "/organization/catalogue.git/info/refs?service=git-receive-pack",
      "/api/v1/repos",
      `/api/v1/repos/beep-effect/inventory-import/commits/${first}`
    ]) {
      const request = HttpClientRequest.get(origin + path).pipe(HttpClientRequest.bearerToken(token))
      const refused = yield* client.execute(request)
      expect(refused.status).toBe(404)
    }
  }),
  { timeout: 120_000 }
)
