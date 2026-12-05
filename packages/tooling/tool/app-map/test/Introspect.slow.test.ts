/**
 * `map introspect` against the records fixture: one dated answer kept, a second run refused before any request, and a
 * refusal kept so that no later run sends anything either.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpServerError from "effect/http/HttpServerError"

import { introspectCommand } from "../src/Introspect.command.ts"
import { IntrospectError, introspect } from "../src/Introspect.task.ts"
import { clientSchema } from "../src/Introspection.rules.ts"
import { IntrospectionFile, IntrospectionRecord } from "../src/Introspection.schema.ts"
import { makeRawFolder } from "../src/RawFolder.task.ts"
import { SecretReader, SecretReaderError } from "../src/SecretReader.service.ts"
import { Target } from "../src/Target.schema.ts"
import { recordsServer } from "./fixtures/Records.fixture.ts"

type Failure =
  | string
  | S.SchemaError
  | PlatformError.PlatformError
  | HttpServerError.ServeError
  | IntrospectError
  | CliError.CliError
type Needs = Scope.Scope | Command.Environment | HttpClient.HttpClient | SecretReader

const reference = "op://fixture-vault/fixture-item/token"
const token = "fixture-bearer-value"
const run = Command.runWith(introspectCommand, { version: "0.0.0" })
const fails = (args: ReadonlyArray<string>) => run(args).pipe(Effect.result, Effect.map(Result.isFailure))

/** A served fixture, an owner-only raw folder outside the repository and a target file inside it. */
const trial = Effect.fnUntraced(function* (
  mode: Parameters<typeof recordsServer>[0]["introspection"]
): Effect.fn.Return<
  {
    readonly origin: string
    readonly arrivals: ReadonlyArray<{ readonly body: string; readonly authorization: string }>
    readonly target: Target
    readonly file: string
    readonly raw: string
  },
  Failure,
  Scope.Scope | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const { origin, arrivals } = yield* recordsServer({ introspection: mode })
  const raw = yield* Effect.acquireRelease(
    makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
    (owned) => fs.remove(owned, { recursive: true }).pipe(Effect.orDie)
  )
  const host = new URL(origin).host
  const target = Target.make({
    id: "records-fixture",
    hosts: [host],
    apiHost: host,
    graphqlPaths: ["/graphql"],
    denyPaths: [],
    rules: [],
    pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
    capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
    components: [],
    secrets: [reference],
    folders: { raw, lock: paths.join(raw, "lock"), map: paths.join(raw, "map") }
  })
  const file = paths.join(raw, "target.json")
  const encoded = yield* S.encodeEffect(S.fromJsonString(Target))(target)
  yield* fs.writeFileString(file, encoded)
  return { origin, arrivals, target, file, raw }
})

const kept = Effect.fnUntraced(function* (
  raw: string
): Effect.fn.Return<{ readonly text: string; readonly record: IntrospectionRecord }, Failure, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const text: IntrospectionFile.Encoded = yield* fs.readFileString(raw + "/introspection.json")
  const record = yield* S.decodeEffect(IntrospectionFile)(text)
  return { text, record }
})

const dated = (record: IntrospectionRecord) => O.isSome(DateTime.make(record.date))

const fakeReader = Layer.succeed(SecretReader)(
  SecretReader.of({
    read: Effect.fn("SecretReader.read")(function* (
      asked: string
    ): Effect.fn.Return<Redacted.Redacted<string>, SecretReaderError> {
      if (asked !== reference) return yield* SecretReaderError.make({ message: "The test lists no other reference" })
      return Redacted.make(token)
    })
  })
)

layer(Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer, fakeReader))("map introspect", (it) => {
  it.effect(
    "keeps one dated schema and refuses a second request without sending it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const { origin, arrivals, file, raw } = yield* trial("Open")
      const endpoint = origin + "/graphql"
      yield* run(["--target", file, "--endpoint", endpoint])
      expect(arrivals).toHaveLength(1)
      expect(A.map(arrivals, (arrival) => Str.includes("__schema")(arrival.body))).toEqual([true])
      const first = yield* kept(raw)
      assertTrue(IntrospectionRecord.guards.Kept(first.record))
      expect(first.record.endpoint).toBe(endpoint)
      expect(dated(first.record)).toBe(true)
      if (IntrospectionRecord.guards.Kept(first.record)) {
        const schema = yield* Effect.fromResult(clientSchema(first.record.schema))
        expect(schema.getType("Record")?.name).toBe("Record")
      }

      const second = yield* fails(["--target", file, "--endpoint", endpoint])
      expect(second).toBe(true)
      expect(arrivals).toHaveLength(1)
      const after = yield* kept(raw)
      expect(after.text).toBe(first.text)
    }),
    { timeout: 15000 }
  )

  for (const mode of ["Unauthorized", "Disabled"] as const)
    it.effect(
      "keeps a refusal (" + mode + ") with its date and sends nothing afterwards",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const { origin, arrivals, file, raw } = yield* trial(mode)
        const endpoint = origin + "/graphql"
        const refused = yield* fails(["--target", file, "--endpoint", endpoint])
        expect(refused).toBe(true)
        expect(arrivals).toHaveLength(1)
        const first = yield* kept(raw)
        assertTrue(IntrospectionRecord.guards.Refused(first.record))
        expect(dated(first.record)).toBe(true)
        if (IntrospectionRecord.guards.Refused(first.record)) {
          expect(first.record.status).toBe(mode === "Unauthorized" ? 401 : 200)
          expect(first.record.errors).toEqual(mode === "Unauthorized" ? [] : ["Introspection is not allowed"])
        }

        const again = yield* fails(["--target", file, "--endpoint", endpoint])
        expect(again).toBe(true)
        expect(arrivals).toHaveLength(1)
        const after = yield* kept(raw)
        expect(after.text).toBe(first.text)
      }),
      { timeout: 15000 }
    )

  it.effect(
    "sends a token read through a listed reference as the bearer and keeps it nowhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const { origin, arrivals, target, raw, file } = yield* trial("Open")
      const paths = yield* Path.Path
      const unlisted = yield* introspect({
        target,
        targetDirectory: paths.dirname(file),
        endpoint: O.some(origin + "/graphql"),
        token: O.some("op://fixture-vault/other-item/token")
      }).pipe(
        Effect.flip,
        Effect.mapError(() => "The unlisted reference was accepted")
      )
      assertTrue(S.is(IntrospectError)(unlisted))
      const said: IntrospectError.Encoded = yield* S.encodeEffect(IntrospectError)(unlisted)
      expect(said.message).toContain("not one of the target's secrets")
      expect(arrivals).toHaveLength(0)

      const result = yield* introspect({
        target,
        targetDirectory: paths.dirname(file),
        endpoint: O.some(origin + "/graphql"),
        token: O.some(reference)
      })
      assertTrue(IntrospectionRecord.guards.Kept(result.record))
      expect(A.map(arrivals, (arrival) => arrival.authorization)).toEqual(["Bearer " + token])
      const { text } = yield* kept(raw)
      expect(Str.includes(token)(text)).toBe(false)
    }),
    { timeout: 15000 }
  )
})
