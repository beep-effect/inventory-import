/**
 * `cache enroll`, `cache status` and `cache probe`, and the service that reads a run's cache from the host. The Worker
 * is a fake HTTP client behind the real `CacheWorker`, so the requests' addresses and headers are checked; `op` is a
 * stand-in on `PATH`; the machine's file lives under a `HOME` of the test's own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestConsole from "effect/testing/TestConsole"

import { vi } from "vitest"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { cacheEnroll, cacheProbe, cacheStatus } from "../src/commands/Cache/Cache.command.ts"
import {
  CacheEnrollment,
  CacheEnrollmentJson,
  enrollmentTextFaultOf
} from "../src/commands/Cache/CacheEnrollment.schema.ts"
import type { WorkerAnswer } from "../src/commands/Cache/CacheWorker.schema.ts"
import { WorkerCall } from "../src/commands/Cache/CacheWorker.schema.ts"
import type { CacheWorkerShape } from "../src/commands/Cache/CacheWorker.service.ts"
import { CacheWorker } from "../src/commands/Cache/CacheWorker.service.ts"
import {
  CacheEnvironment,
  CacheInputs,
  CachePlan,
  MachineFile,
  RuntimePin,
  TokenReading,
  cacheLine
} from "../src/commands/Cache/TurboCache.schema.ts"
import type { TurboCacheShape } from "../src/commands/Cache/TurboCache.service.ts"
import { TurboCache } from "../src/commands/Cache/TurboCache.service.ts"
import { inTree, json } from "./support/tree.ts"

const api = "https://cache.test"
const reference = "op://test/cache/token"
const secret = "the-token-itself"

/** One request as the fake Worker saw it. */
type Seen = { readonly method: string; readonly url: string; readonly headers: R.ReadonlyRecord<string, string> }

/**
 * A Worker that stores what is put and hands it back; with `readOnly` it refuses every upload with
 * `403 read_only`, and with `status` it answers the status address with that.
 */
const fakeWorker = Effect.fnUntraced(function* (input: {
  readonly readOnly?: boolean
  readonly status?: number
}): Effect.fn.Return<
  { readonly worker: CacheWorkerShape; readonly seen: Ref.Ref<ReadonlyArray<Seen>> },
  never,
  Scope.Scope
> {
  const stored = yield* Ref.make(O.none<Uint8Array>())
  const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
  const client = HttpClient.make(
    Effect.fnUntraced(function* (
      request: HttpClientRequest.HttpClientRequest,
      url: URL
    ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
      yield* Ref.update(seen, (all) => [...all, { method: request.method, url: url.href, headers: request.headers }])
      if (url.pathname === "/v8/artifacts/status")
        return HttpClientResponse.fromWeb(request, new Response("{}", { status: input.status ?? 200 }))
      if (request.method === "PUT") {
        if (input.readOnly === true)
          return HttpClientResponse.fromWeb(
            request,
            new Response('{"code":"read_only","message":"read only"}', { status: 403 })
          )
        const body = request.body instanceof HttpBody.Uint8Array ? request.body.body : new Uint8Array()
        yield* Ref.set(stored, O.some(body))
        return HttpClientResponse.fromWeb(request, new Response("{}", { status: 200 }))
      }
      const held = yield* Ref.get(stored)
      return HttpClientResponse.fromWeb(
        request,
        O.match(held, {
          onNone: () => new Response("", { status: 404 }),
          onSome: (bytes) => new Response(new TextDecoder().decode(bytes), { status: 200 })
        })
      )
    })
  )
  const built = yield* Layer.build(CacheWorker.layer).pipe(Effect.provideService(HttpClient.HttpClient, client))
  return { worker: Context.get(built, CacheWorker), seen }
})

/** The inputs of a run here: enrolled or not, on the pins, with HOME at `home`. */
const inputsOf = (input: { readonly machine: MachineFile; readonly home: string; readonly configHome?: string }) =>
  CacheInputs.make({
    environment: CacheEnvironment.make({
      ci: false,
      turboCache: O.none(),
      turboCacheDir: O.none(),
      api: O.none(),
      team: O.none(),
      token: O.none(),
      home: O.some(input.home),
      configHome: O.fromUndefinedOr(input.configHome)
    }),
    machine: input.machine,
    args: [],
    pins: [
      RuntimePin.make({ runtime: "Node", pinned: O.some("22.23.4"), found: O.some("22.23.4") }),
      RuntimePin.make({ runtime: "Bun", pinned: O.some("1.4.4"), found: O.some("1.4.4") })
    ],
    reading: TokenReading.cases.Read.make({ token: Redacted.make(secret) })
  })

const enrolledAt = (file: string) =>
  MachineFile.cases.Enrolled.make({
    file,
    enrollment: CacheEnrollment.make({ api, team: "inventory", principal: "tbk-worker", reference })
  })

/** Runs with a console of its own, and gives back how it ended and what it printed. */
const printed = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.fn.Return<
  { readonly result: Result.Result<A, E>; readonly lines: ReadonlyArray<string> },
  never,
  R | Scope.Scope
> {
  const console = yield* Layer.build(TestConsole.layer.pipe(Layer.fresh))
  const result = yield* effect.pipe(Effect.provideContext(console), Effect.result)
  const lines = yield* TestConsole.logLines.pipe(Effect.provideContext(console))
  return { result, lines: A.map(lines, String) }
})

describe("cache enroll", () => {
  it.effect("refuses a token that is not an op:// reference, and writes nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const file = repo.join(repo.root, "home/.config/beep/inventory-import/turbo-cache.json")
        const { worker, seen } = yield* fakeWorker({})
        const refused = yield* Effect.flip(
          cacheEnroll({ principal: "tbk-worker", token: secret, api, team: "inventory" }).pipe(
            Effect.provideService(
              TurboCache,
              TurboCache.inMemory({
                inputs: inputsOf({
                  machine: MachineFile.cases.Absent.make({ file: O.some(file) }),
                  home: "/h",
                  configHome: repo.join(repo.root, "home/.config")
                }),
                reading: TokenReading.cases.Read.make({ token: Redacted.make(secret) })
              })
            ),
            Effect.provideService(CacheWorker, worker)
          )
        )
        expect(RepoError.is(refused) && refused.message).toBe(
          "The enrollment was refused: --token is not a 1Password reference, op://<vault>/<item>/<field>. Nothing was written."
        )
        expect(Formatter.format(refused)).not.toContain(secret)
        const written = yield* fs.exists(file)
        expect(written).toBe(false)
        const asked = yield* Ref.get(seen)
        expect(asked).toEqual([])
      })
    )
  )

  it.effect("refuses a token the Worker does not accept, with the status, and writes nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const file = repo.join(repo.root, "home/.config/beep/inventory-import/turbo-cache.json")
        const { worker, seen } = yield* fakeWorker({ status: 401 })
        const refused = yield* Effect.flip(
          cacheEnroll({ principal: "tbk-worker", token: reference, api, team: "inventory" }).pipe(
            Effect.provideService(
              TurboCache,
              TurboCache.inMemory({
                inputs: inputsOf({
                  machine: MachineFile.cases.Absent.make({ file: O.some(file) }),
                  home: "/h",
                  configHome: repo.join(repo.root, "home/.config")
                }),
                reading: TokenReading.cases.Read.make({ token: Redacted.make(secret) })
              })
            ),
            Effect.provideService(CacheWorker, worker)
          )
        )
        expect(RepoError.is(refused) && refused.message).toMatch(/answered 401\. Nothing was written\.$/)
        const written = yield* fs.exists(file)
        expect(written).toBe(false)
        const [asked] = yield* Ref.get(seen)
        expect(asked?.url).toBe(`${api}/v8/artifacts/status?slug=inventory`)
        expect(asked?.headers["authorization"]).toBe(`Bearer ${secret}`)
      })
    )
  )

  it.effect("refuses a token 1Password cannot read, and writes nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const file = repo.join(repo.root, "home/.config/beep/inventory-import/turbo-cache.json")
        const { worker } = yield* fakeWorker({})
        const refused = yield* Effect.flip(
          cacheEnroll({ principal: "tbk-worker", token: reference, api, team: "inventory" }).pipe(
            Effect.provideService(
              TurboCache,
              TurboCache.inMemory({
                inputs: inputsOf({
                  machine: MachineFile.cases.Absent.make({ file: O.some(file) }),
                  home: "/h",
                  configHome: repo.join(repo.root, "home/.config")
                }),
                reading: TokenReading.cases.Unread.make({ why: "op read failed" })
              })
            ),
            Effect.provideService(CacheWorker, worker)
          )
        )
        expect(RepoError.is(refused) && refused.message).toContain("(op read failed). Nothing was written.")
        const written = yield* fs.exists(file)
        expect(written).toBe(false)
      })
    )
  )

  it.effect("writes the machine's file, readable by this user alone, holding the reference and never the token", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const file = repo.join(repo.root, "home/.config/beep/inventory-import/turbo-cache.json")
        const { worker } = yield* fakeWorker({})
        const run = yield* printed(
          cacheEnroll({ principal: "tbk-worker", token: reference, api, team: "inventory" }).pipe(
            Effect.provideService(
              TurboCache,
              TurboCache.inMemory({
                inputs: inputsOf({
                  machine: MachineFile.cases.Absent.make({ file: O.some(file) }),
                  home: "/h",
                  configHome: repo.join(repo.root, "home/.config")
                }),
                reading: TokenReading.cases.Read.make({ token: Redacted.make(secret) })
              })
            ),
            Effect.provideService(CacheWorker, worker)
          )
        )
        assertSuccess(run.result, undefined)
        const text = yield* fs.readFileString(file)
        const kept = yield* S.decodeEffect(CacheEnrollmentJson)(text)
        expect(kept).toEqual(CacheEnrollment.make({ api, team: "inventory", principal: "tbk-worker", reference }))
        expect(text).not.toContain(secret)
        const info = yield* fs.stat(file)
        expect(info.mode & 0o777).toBe(0o600)
        expect(run.lines[0]).toBe(
          `Enrolled this machine as tbk-worker on team inventory (the Worker answered 200): wrote ${file}.`
        )
        expect(A.join(run.lines, "\n")).not.toContain(secret)
      })
    )
  )
})

/** A probe run with this machine's inputs and a Worker of the test's own, and what it printed. */
const probed = Effect.fnUntraced(function* (input: {
  readonly inputs: CacheInputs
  readonly readOnly: boolean
}): Effect.fn.Return<
  {
    readonly result: Result.Result<void, RepoError>
    readonly lines: ReadonlyArray<string>
    readonly seen: ReadonlyArray<Seen>
  },
  never,
  Repo | Scope.Scope
> {
  const { worker, seen } = yield* fakeWorker({ readOnly: input.readOnly })
  const run = yield* printed(
    cacheProbe().pipe(
      Effect.provideService(
        TurboCache,
        TurboCache.inMemory({ inputs: input.inputs, reading: TokenReading.cases.NotAsked.make({}) })
      ),
      Effect.provideService(CacheWorker, worker)
    )
  )
  return { ...run, seen: yield* Ref.get(seen) }
})

describe("cache probe", () => {
  it.effect("stores a few bytes under a hash of its own, reads them back, and passes", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const run = yield* probed({
          inputs: inputsOf({ machine: enrolledAt("/h/f.json"), home: "/h" }),
          readOnly: false
        })
        assertSuccess(run.result, undefined)
        const [put, get] = run.seen
        expect(put?.method).toBe("PUT")
        expect(put?.url).toMatch(/^https:\/\/cache\.test\/v8\/artifacts\/[0-9a-f]{64}\?slug=inventory$/)
        expect(put?.headers).toMatchObject({
          authorization: `Bearer ${secret}`,
          "content-type": "application/octet-stream",
          "x-artifact-duration": "0"
        })
        expect(Number(put?.headers["content-length"])).toBeGreaterThan(0)
        expect(get?.method).toBe("GET")
        expect(get?.url).toBe(put?.url)
        expect(run.lines[1]).toMatch(/^Write: PUT \/v8\/artifacts\/[0-9a-f]{64} answered 200: stored\.$/)
        expect(run.lines[2]).toMatch(/answered 200: the bytes read back match\.$/)
        expect(A.join(run.lines, "\n")).not.toContain(secret)
      })
    )
  )

  it.effect("publishes nothing when the plan only reads: the write is skipped, and a 404 says the token may read", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const offPins = CacheInputs.make(
          Struct.assign(inputsOf({ machine: enrolledAt("/h/f.json"), home: "/h" }), {
            pins: [RuntimePin.make({ runtime: "Bun", pinned: O.some("1.4.4"), found: O.some("1.4.2") })]
          })
        )
        const run = yield* probed({ inputs: offPins, readOnly: true })
        assertSuccess(run.result, undefined)
        expect(run.lines[1]).toBe("Write: skipped, this run publishes nothing (Bun 1.4.2 is not the pinned 1.4.4).")
        expect(run.lines[2]).toMatch(/^Read: GET \/v8\/artifacts\/[0-9a-f]{64} answered 404: the token may read\.$/)
        expect(A.map(run.seen, (one) => one.method)).toEqual(["GET"])
      })
    )
  )

  it.effect("publishes nothing when the caller's own mode only reads, and names that mode", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const base = inputsOf({ machine: enrolledAt("/h/f.json"), home: "/h" })
        const callerReads = CacheInputs.make(
          Struct.assign(base, {
            environment: CacheEnvironment.make({ ...base.environment, turboCache: O.some("local:rw,remote:r") })
          })
        )
        const run = yield* probed({ inputs: callerReads, readOnly: false })
        assertSuccess(run.result, undefined)
        expect(run.lines[1]).toBe("Write: skipped, this run publishes nothing (TURBO_CACHE=local:rw,remote:r).")
        expect(A.map(run.seen, (one) => one.method)).toEqual(["GET"])
      })
    )
  )

  it.effect("fails when the plan writes and the Worker refuses the write", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const run = yield* probed({
          inputs: inputsOf({ machine: enrolledAt("/h/f.json"), home: "/h" }),
          readOnly: true
        })
        expect(
          Result.match(run.result, { onFailure: (error) => error.message, onSuccess: () => "it passed" })
        ).toContain("refused the write with 403")
      })
    )
  )

  it.effect("fails with nothing to probe on a machine that is not enrolled, asking the Worker nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const absent = MachineFile.cases.Absent.make({ file: O.some("/h/f.json") })
        const run = yield* probed({ inputs: inputsOf({ machine: absent, home: "/h" }), readOnly: false })
        expect(Result.match(run.result, { onFailure: (error) => error.message, onSuccess: () => "it passed" })).toMatch(
          /^Nothing to probe/
        )
        expect(run.seen).toEqual([])
      })
    )
  )
})

/**
 * The live service over a tree with the pins, a stand-in `op` that counts its calls in `op-calls`, and a HOME of its
 * own: `use` runs with it, under the environment given.
 */
const onLiveHost = <A, E, R>(input: {
  readonly machineFile?: string
  readonly env?: R.ReadonlyRecord<string, string>
  readonly use: (host: { readonly service: TurboCacheShape; readonly root: string }) => Effect.Effect<A, E, R>
}) =>
  inTree(
    {
      ".tool-versions": "node 22.23.4\n",
      ".bun-version": "1.4.4\n",
      "bin/op": `#!/bin/sh\nprintf x >> "$(dirname "$0")/../op-calls"\n[ "$1/$2/$3" = "read/--no-newline/${reference}" ] || exit 1\nprintf resolved`,
      ...(input.machineFile === undefined
        ? {}
        : { "home/.config/beep/inventory-import/turbo-cache.json": input.machineFile })
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const bin = repo.join(repo.root, "bin")
      expect((yield* repo.run("chmod", ["+x", repo.join(bin, "op")])).code).toBe(0)
      const oldPath = yield* Config.String("PATH")
      const cache = yield* Layer.build(TurboCache.layer)
      const service = Context.get(cache, TurboCache)
      return yield* Effect.acquireUseRelease(
        Effect.sync(() => vi.stubEnv("PATH", `${bin}:${oldPath}`)),
        () =>
          input
            .use({ service, root: repo.root })
            .pipe(
              Effect.provideService(
                ConfigProvider.ConfigProvider,
                ConfigProvider.fromUnknown({ HOME: repo.join(repo.root, "home"), ...input.env })
              )
            ),
        () => Effect.sync(() => vi.unstubAllEnvs())
      )
    })
  )

/** How many times the stand-in `op` was called in a tree. */
const opCalls = Effect.fnUntraced(function* (root: string): Effect.fn.Return<number, never, Repo> {
  const repo = yield* Repo
  const calls = yield* repo.text(repo.join(root, "op-calls")).pipe(Effect.orElseSucceed(() => ""))
  return calls.length
})

/** The live service's read for `turbo run check` over such a tree. */
const readHere = (input: { readonly machineFile?: string; readonly env?: R.ReadonlyRecord<string, string> }) =>
  onLiveHost({ ...input, use: ({ service }) => service.read(["run", "check"]) })

/** What `cache status` prints over the inputs a run read. */
const statusOf = (inputs: CacheInputs) =>
  printed(
    cacheStatus().pipe(Effect.provideService(TurboCache, TurboCache.inMemory({ inputs, reading: inputs.reading })))
  )

describe("what a run's cache plan reads from the host", () => {
  it.effect("reads a machine that is not enrolled as not enrolled, and status says so", () =>
    readHere({}).pipe(
      Effect.flatMap(
        Effect.fnUntraced(function* ({
          inputs,
          plan
        }: {
          readonly inputs: CacheInputs
          readonly plan: CachePlan
        }): Effect.fn.Return<void, never, Scope.Scope> {
          assertTrue(MachineFile.guards.Absent(inputs.machine))
          assertTrue(CachePlan.guards.Local(plan))
          const run = yield* printed(
            cacheStatus().pipe(
              Effect.provideService(TurboCache, TurboCache.inMemory({ inputs, reading: inputs.reading }))
            )
          )
          expect(run.lines).toContainEqual(
            expect.stringMatching(/^This machine's file: .* is not there \(not enrolled\)\.$/)
          )
          expect(run.lines).toContainEqual(expect.stringMatching(/^Cache: local only, this machine is not enrolled/))
        })
      )
    )
  )

  it.effect("reads the enrollment, the token through op, and the pins", () =>
    readHere({ machineFile: json({ api, team: "inventory", principal: "tbk-worker", reference }) }).pipe(
      Effect.map(({ inputs, plan }) => {
        assertTrue(MachineFile.guards.Enrolled(inputs.machine))
        expect(TokenReading.guards.Read(inputs.reading) && Redacted.value(inputs.reading.token)).toBe("resolved")
        expect(A.map(inputs.pins, (pin) => O.getOrNull(pin.pinned))).toEqual(["22.23.4", "1.4.4"])
        assertTrue(CachePlan.isAnyOf(["ReadWrite", "ReadOnly"])(plan))
      })
    )
  )

  it.effect("reads a file that does not decode as malformed, and the run goes on locally", () =>
    readHere({
      machineFile: json({ api, team: "inventory", principal: "tbk-worker", reference: secret })
    }).pipe(
      Effect.map(({ inputs, plan }) => {
        assertTrue(MachineFile.guards.Malformed(inputs.machine))
        assertTrue(CachePlan.guards.Local(plan))
      })
    )
  )

  it.effect("reads nothing more on CI", () =>
    readHere({ env: R.singleton("CI", "true") }).pipe(
      Effect.map(({ inputs, plan }) => {
        assertTrue(CachePlan.guards.Workflow(plan))
        expect(inputs.pins).toEqual([])
      })
    )
  )
})

describe("words beside a token never repeat it", () => {
  it.effect("names the key that is not a reference, and neither status nor the line prints what it holds", () =>
    readHere({
      machineFile: json({ api, team: "inventory", principal: "tbk-worker", reference: secret })
    }).pipe(
      Effect.flatMap(
        Effect.fnUntraced(function* ({
          inputs,
          plan
        }: {
          readonly inputs: CacheInputs
          readonly plan: CachePlan
        }): Effect.fn.Return<void, never, Scope.Scope> {
          assertTrue(MachineFile.guards.Malformed(inputs.machine))
          expect(MachineFile.guards.Malformed(inputs.machine) && inputs.machine.fault).toBe(
            "the key `reference` is not a 1Password reference, op://<vault>/<item>/<field>"
          )
          const run = yield* statusOf(inputs)
          const line = cacheLine({ plan, home: inputs.environment.home })
          expect(line).not.toContain(secret)
          expect(A.join(run.lines, "\n")).not.toContain(secret)
        })
      )
    )
  )

  it.effect("says a file that is not JSON is not, without printing it", () =>
    readHere({ machineFile: secret }).pipe(
      Effect.flatMap(
        Effect.fnUntraced(function* ({
          inputs,
          plan
        }: {
          readonly inputs: CacheInputs
          readonly plan: CachePlan
        }): Effect.fn.Return<void, never, Scope.Scope> {
          expect(MachineFile.guards.Malformed(inputs.machine) && inputs.machine.fault).toBe("it is not valid JSON")
          const run = yield* statusOf(inputs)
          expect(cacheLine({ plan, home: inputs.environment.home })).not.toContain(secret)
          expect(A.join(run.lines, "\n")).not.toContain(secret)
        })
      )
    )
  )

  it.effect("names each missing key, and says a JSON array is not an object", () =>
    Effect.sync(() => {
      expect(enrollmentTextFaultOf(json({ api, team: "inventory" }))).toEqual(
        O.some("the key `principal` is missing; the key `reference` is missing")
      )
      expect(enrollmentTextFaultOf("[]")).toEqual(O.some("it is not a JSON object"))
      expect(enrollmentTextFaultOf(json({ api, team: "inventory", principal: "tbk-worker", reference }))).toEqual(
        O.none()
      )
    })
  )

  it.effect(
    "keeps the request and its token out of a Worker that cannot be reached",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkerAnswer, Scope.Scope> {
      const client = HttpClient.make((request) =>
        Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({
              request,
              cause: request.headers,
              description: "connection refused"
            })
          })
        )
      )
      const built = yield* Layer.build(CacheWorker.layer).pipe(Effect.provideService(HttpClient.HttpClient, client))
      const worker = Context.get(built, CacheWorker)
      const failed = yield* Effect.flip(
        worker.status(WorkerCall.make({ api, team: "inventory", token: Redacted.make(secret) }))
      )
      expect(failed.message).toBe("The cache Worker did not answer: TransportError (connection refused)")
      expect(Formatter.format(failed)).not.toContain(secret)
    })
  )
})

describe("cache enroll on the real host", () => {
  it.effect("enrolls under CI=true as anywhere, reading the token once, at the place the environment names", () =>
    onLiveHost({
      env: R.singleton("CI", "true"),
      use: Effect.fnUntraced(function* ({
        service,
        root
      }: {
        readonly service: TurboCacheShape
        readonly root: string
      }): Effect.fn.Return<void, PlatformError, Repo | FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const { worker } = yield* fakeWorker({})
        const run = yield* printed(
          cacheEnroll({ principal: "tbk-worker", token: reference, api, team: "inventory" }).pipe(
            Effect.provideService(TurboCache, service),
            Effect.provideService(CacheWorker, worker)
          )
        )
        assertSuccess(run.result, undefined)
        const file = `${root}/home/.config/beep/inventory-import/turbo-cache.json`
        const written = yield* fs.exists(file)
        expect(written).toBe(true)
        const calls = yield* opCalls(root)
        expect(calls).toBe(1)
        expect(A.join(run.lines, "\n")).not.toContain("resolved")
      })
    })
  )

  it.effect("reads no machine's file on CI, even when one is there", () =>
    readHere({
      machineFile: json({ api, team: "inventory", principal: "tbk-worker", reference }),
      env: R.singleton("CI", "true")
    }).pipe(
      Effect.map(({ inputs, plan }) => {
        assertTrue(CachePlan.guards.Workflow(plan))
        expect(inputs.machine).toEqual(MachineFile.cases.Absent.make({ file: O.none() }))
        assertTrue(TokenReading.guards.NotAsked(inputs.reading))
      })
    )
  )

  it.effect("asks 1Password nothing for a run whose caller's mode is local", () =>
    onLiveHost({
      machineFile: json({ api, team: "inventory", principal: "tbk-worker", reference }),
      env: R.singleton("TURBO_CACHE", "local:r"),
      use: Effect.fnUntraced(function* ({
        service,
        root
      }: {
        readonly service: TurboCacheShape
        readonly root: string
      }): Effect.fn.Return<void, never, Repo> {
        const { plan } = yield* service.read(["run", "check"])
        assertTrue(CachePlan.guards.Local(plan))
        const calls = yield* opCalls(root)
        expect(calls).toBe(0)
      })
    })
  )

  it.effect("status says the reference was not read for such a run, never that the token is a value", () =>
    readHere({
      machineFile: json({ api, team: "inventory", principal: "tbk-worker", reference }),
      env: R.singleton("TURBO_CACHE", "local:r")
    }).pipe(
      Effect.flatMap(({ inputs }) => statusOf(inputs)),
      Effect.map((run) => {
        expect(run.lines).toContain("Token: not read, as this run uses no remote cache.")
        expect(A.join(run.lines, "\n")).not.toContain("passed to turbo as it is")
      })
    )
  )
})
