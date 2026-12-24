/**
 * `beep vendor alchemy check` on a small pin written to a temporary repository, and the refusing proxy on loopback.
 * The check: a consistent pin says the script's one sentence on standard error; a file the pin does not list is said
 * as `  wrong: …` and the run fails with the count. The proxy: a `CONNECT` to the registry and a plain request are
 * refused with a 403, a `CONNECT` to another host is tunnelled (to an echo server here), and each is remembered.
 *
 * @packageDocumentation
 */

import * as BunSocket from "@effect/platform-bun/BunSocket"
import * as BunSocketServer from "@effect/platform-bun/BunSocketServer"
import { expect, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as NetAddress from "effect/net/NetAddress"
import type * as Socket from "effect/socket/Socket"
import type * as SocketServer from "effect/socket/SocketServer"
import * as TestConsole from "effect/testing/TestConsole"

import { RepoError } from "../src/Cli.errors.ts"
import { alchemyCommand } from "../src/commands/Alchemy/Alchemy.command.ts"
import { Pin, PinnedPackage, ProxyAsked } from "../src/commands/Alchemy/Alchemy.schema.ts"
import { integrityOf } from "../src/commands/Alchemy/AlchemyCheck.check.ts"
import { section } from "../src/commands/Alchemy/AlchemyPin.rules.ts"
import { AlchemyRegistry } from "../src/commands/Alchemy/AlchemyRegistry.service.ts"
import { Deflate } from "../src/commands/Alchemy/Deflate.service.ts"
import { RefusingProxy } from "../src/commands/Alchemy/RefusingProxy.service.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const kept = new TextEncoder().encode("x")
const file = "alchemy.run-sql-449ba5c.tgz"

/** A repository whose pin is consistent, its file's hashes worked out first; `extra` is added beside it. */
const pinned = Effect.fn("pinned")(function* (extra: Tree): Effect.fn.Return<Tree, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const sha256 = yield* digest.digestHex(Digest.sha256, kept)
  const integrity = yield* integrityOf(kept)
  const source = PinnedPackage.make({
    package: "@alchemy.run/sql",
    version: "2.0.0",
    license: "Apache-2.0",
    file,
    bytes: 1,
    sha256,
    registryAddress: `https://pkg.alchemy.run/@alchemy.run/sql/-/${sha256}.tgz`,
    registryBytes: 1,
    addressesRewritten: 1
  })
  const pin = Pin.make({ commit: "449ba5c", pinnedOn: DateTime.makeUnsafe("2026-11-29"), packages: [source] })
  return {
    "package.json": json({
      name: "root",
      workspaces: ["packages/*"],
      overrides: { "@alchemy.run/sql": `file:vendor/alchemy/${file}` }
    }),
    "packages/a/package.json": json({ name: "a", dependencies: { "@alchemy.run/sql": "2.0.0-449ba5c" } }),
    "bun.lock": `["@alchemy.run/sql@vendor/alchemy/${file}", {}, "${integrity}"]\n`,
    "vendor/alchemy/sources.json": yield* Pin.FromJson.encodeEffect(pin).pipe(Effect.orDie),
    [`vendor/alchemy/${file}`]: "x",
    "vendor/alchemy/README.md": `<!-- pin:start -->\n${section(pin)}<!-- pin:end -->\n`,
    ...extra
  }
})

/** `beep vendor alchemy check` in such a repository: how it ended, and what it said on standard error. */
const checked = (extra: Tree) =>
  Effect.flatMap(pinned(extra), (tree) =>
    inTree(
      tree,
      Effect.gen(function* () {
        yield* onMain()
        const services = yield* Layer.build(TestConsole.layer.pipe(Layer.fresh))
        const exit = yield* Command.runWith(Command.make("beep").pipe(Command.withSubcommands([alchemyCommand])), {
          version: "0.0.0"
        })(["alchemy", "check"]).pipe(Effect.provideContext(services), Effect.result)
        const lines = yield* TestConsole.errorLines.pipe(Effect.provideContext(services))
        return { exit, said: A.map(lines, (line) => `${line}`) }
      })
    )
  )

/** What `vendor alchemy` runs with: the live layers, of which the check uses none but the digest. */
const services = Layer.mergeAll(
  Digest.layerWebCrypto,
  RefusingProxy.layer,
  Deflate.layer,
  AlchemyRegistry.layer.pipe(Layer.provide(FetchHttpClient.layer))
)

layer(services)("vendor alchemy check", (it) => {
  it.effect(
    "checks the workspace pin independently of the scratchpad’s own install",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError,
      AlchemyRegistry | Deflate | Digest.Digest | RefusingProxy
    > {
      const { exit, said } = yield* checked({
        "scratchpad/package.json": json({
          name: "scratch",
          dependencies: { "@alchemy.run/sql": "file:vendor/sql.tgz" }
        })
      })
      assertSuccess(exit, undefined)
      expect(said).toEqual([
        "  1 files of commit 449ba5c match sources.json; the overrides, the workspaces and the README agree; bun.lock names 1 of them by its file's hash and nothing by pkg.alchemy.run."
      ])
    })
  )

  it.effect(
    "says each problem and fails with their count",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError,
      AlchemyRegistry | Deflate | Digest.Digest | RefusingProxy
    > {
      const { exit, said } = yield* checked({
        "vendor/alchemy/stray.tgz": "y",
        "packages/a/package.json": json({ name: "a", dependencies: { "@alchemy.run/sql": "1.0.0" } })
      })
      assertFailure(
        exit,
        RepoError.make({ path: "vendor/alchemy", message: "The pin is not consistent: 2 thing(s) wrong." })
      )
      expect(said).toEqual([
        "  wrong: vendor/alchemy/stray.tgz: a file sources.json does not list",
        "  wrong: packages/a/package.json: asks for @alchemy.run/sql 1.0.0, not 2.0.0-449ba5c"
      ])
    })
  )
})

const ascii = new TextDecoder()

/** What a socket read, as text. */
const textOf = (chunks: ReadonlyArray<Uint8Array | string>): string =>
  A.join(
    A.map(chunks, (chunk) => (Str.isString(chunk) ? chunk : ascii.decode(chunk))),
    ""
  )

/** Sends one request through the proxy and reads its first answer. */
const through = Effect.fn("through")(function* ({
  port,
  request
}: {
  readonly port: number
  readonly request: string
}): Effect.fn.Return<string, Socket.SocketError, Scope.Scope> {
  const socket = yield* BunSocket.makeNet({ host: "127.0.0.1", port })
  const reader = yield* socket.reader
  const writer = yield* socket.writer
  yield* writer.write(request)
  const answer = yield* reader.pull
  return textOf(answer)
}, Effect.scoped)

layer(RefusingProxy.layer)("the refusing proxy", (it) => {
  it.effect(
    "refuses the registry and plain HTTP, tunnels the rest, and remembers each",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SocketServer.SocketServerError | Socket.SocketError | RepoError,
      RefusingProxy | Scope.Scope
    > {
      const echo = yield* BunSocketServer.make({ port: 0, host: "127.0.0.1" })
      const echoPort = NetAddress.isInetAddress(echo.address) ? echo.address.port : 0
      yield* Effect.forkScoped(
        echo.run(
          Effect.fnUntraced(
            function* (socket: Socket.Socket): Effect.fn.Return<void, Socket.SocketError, Scope.Scope> {
              const reader = yield* socket.reader
              const writer = yield* socket.writer
              const chunks = yield* reader.pull
              yield* writer.writeAll(chunks)
            },
            Effect.scoped,
            Effect.ignore({ log: "Debug", message: "the echo server's connection ended" })
          )
        )
      )
      const proxy = yield* RefusingProxy.use((service) => service.open)
      const refused = yield* through({ port: proxy.port, request: "CONNECT pkg.alchemy.run:443 HTTP/1.1\r\n\r\n" })
      const plain = yield* through({ port: proxy.port, request: "GET http://example.test/ HTTP/1.1\r\n\r\n" })
      const tunnel = yield* Effect.scoped(
        Effect.gen(function* () {
          const socket = yield* BunSocket.makeNet({ host: "127.0.0.1", port: proxy.port })
          const reader = yield* socket.reader
          const writer = yield* socket.writer
          yield* writer.write(`CONNECT 127.0.0.1:${echoPort} HTTP/1.1\r\n\r\n`)
          const established = yield* reader.pull
          yield* writer.write("ping")
          const echoed = yield* reader.pull
          return { established: textOf(established), echoed: textOf(echoed) }
        })
      )
      expect(refused).toBe("HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n")
      expect(plain).toBe("HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n")
      expect(tunnel).toEqual({ established: "HTTP/1.1 200 Connection Established\r\n\r\n", echoed: "ping" })
      const asked = yield* proxy.asked
      expect(asked).toEqual([
        ProxyAsked.make({ verdict: "Refused", host: "pkg.alchemy.run" }),
        ProxyAsked.make({ verdict: "RefusedPlainHttp", host: "http://example.test/" }),
        ProxyAsked.make({ verdict: "Reached", host: "127.0.0.1" })
      ])
    }, Effect.scoped)
  )
})
