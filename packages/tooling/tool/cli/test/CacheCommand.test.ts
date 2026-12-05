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
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestConsole from "effect/testing/TestConsole"

import { vi } from "vitest"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { cacheEnroll, cacheProbe, cacheStatus } from "../src/commands/Cache/Cache.command.ts"
import { CacheEnrollment, CacheEnrollmentJson } from "../src/commands/Cache/CacheEnrollment.schema.ts"
import type { CacheWorkerShape } from "../src/commands/Cache/CacheWorker.service.ts"
import { CacheWorker } from "../src/commands/Cache/CacheWorker.service.ts"
import {
  CacheEnvironment,
  CacheInputs,
  CachePlan,
  MachineFile,
  RuntimePin,
  TokenReading
} from "../src/commands/Cache/TurboCache.schema.ts"
import { TurboCache } from "../src/commands/Cache/TurboCache.service.ts"
import { inTree, json } from "./support/tree.ts"

const api = "https://cache.test"
const reference = "op://test/cache/token"
const secret = "the-token-itself"

/** One request as the fake Worker saw it. */
type Seen = { readonly method: string; readonly url: string; readonly headers: Readonly<Record<string, string>> }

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
const inputsOf = (input: { readonly machine: MachineFile; readonly home: string }) =>
  CacheInputs.make({
    environment: CacheEnvironment.make({
      ci: false,
      turboCache: O.none(),
      turboCacheDir: O.none(),
      api: O.none(),
      team: O.none(),
      token: O.none(),
      home: O.some(input.home),
      configHome: O.none()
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
                inputs: inputsOf({ machine: MachineFile.cases.Absent.make({ file: O.some(file) }), home: "/h" }),
                reading: TokenReading.cases.Read.make({ token: Redacted.make(secret) })
              })
            ),
            Effect.provideService(CacheWorker, worker)
          )
        )
        expect(S.is(RepoError)(refused) && refused.message).toMatch(/1Password reference.*Nothing was written\.$/s)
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
                inputs: inputsOf({ machine: MachineFile.cases.Absent.make({ file: O.some(file) }), home: "/h" }),
                reading: TokenReading.cases.Read.make({ token: Redacted.make(secret) })
              })
            ),
            Effect.provideService(CacheWorker, worker)
          )
        )
        expect(S.is(RepoError)(refused) && refused.message).toMatch(/answered 401\. Nothing was written\.$/)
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
                inputs: inputsOf({ machine: MachineFile.cases.Absent.make({ file: O.some(file) }), home: "/h" }),
                reading: TokenReading.cases.Unread.make({ why: "op read failed" })
              })
            ),
            Effect.provideService(CacheWorker, worker)
          )
        )
        expect(S.is(RepoError)(refused) && refused.message).toContain("(op read failed). Nothing was written.")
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
                inputs: inputsOf({ machine: MachineFile.cases.Absent.make({ file: O.some(file) }), home: "/h" }),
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

  it.effect("says a read token reads and cannot write, and passes when the plan only reads", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const offPins = CacheInputs.make({
          ...inputsOf({ machine: enrolledAt("/h/f.json"), home: "/h" }),
          pins: [RuntimePin.make({ runtime: "Bun", pinned: O.some("1.4.4"), found: O.some("1.4.2") })]
        })
        const run = yield* probed({ inputs: offPins, readOnly: true })
        assertSuccess(run.result, undefined)
        expect(run.lines[1]).toMatch(/answered 403: reads, cannot write\.$/)
        expect(run.lines[2]).toMatch(/answered 404: the token may read/)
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

/** The live service over a tree with the pins, a stand-in `op` and a HOME of its own, read for `turbo run check`. */
const readHere = (input: { readonly machineFile?: string; readonly env?: Readonly<Record<string, string>> }) =>
  inTree(
    {
      ".tool-versions": "node 22.23.4\n",
      ".bun-version": "1.4.4\n",
      "bin/op": `#!/bin/sh\n[ "$1/$2/$3" = "read/--no-newline/${reference}" ] || exit 1\nprintf resolved`,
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
          service
            .read(["run", "check"])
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
    readHere({ env: { CI: "true" } }).pipe(
      Effect.map(({ inputs, plan }) => {
        assertTrue(CachePlan.guards.Workflow(plan))
        expect(inputs.pins).toEqual([])
      })
    )
  )
})
