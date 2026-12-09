/**
 * The named app launcher keeps its routes and child arguments scoped to the checkout.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"

import { RouteStore } from "portless"

import type { AppShape, ToolAnswer } from "../src/App.service.ts"
import { App } from "../src/App.service.ts"
import { CommandFailed } from "../src/Cli.errors.ts"
import { devCommand } from "../src/commands/Dev/Dev.command.ts"
import { localProxy } from "../src/commands/Dev/LocalProxy.service.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const dev = cliOf(devCommand)

// portless 0.19 stamps each route with `registeredAt`; the launcher's claim is its host, port and owner.
const owned = (routes: RouteStore) => A.map(routes.loadRoutes(), ({ hostname, pid, port }) => ({ hostname, port, pid }))

const localHome = <A, E, R>(self: Effect.Effect<A, E, R>) =>
  Effect.flatMap(App, (app) =>
    self.pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: app.dir })))
  )

describe("named local apps", () => {
  it.effect(
    "publishes the bound port and releases only the launcher's route",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never> {
      const check = yield* ranIn({
        tree: {},
        run: localHome(
          Effect.gen(function* () {
            const proxy = yield* localProxy
            const routes = new RouteStore(proxy.env.PORTLESS_STATE_DIR)
            yield* Effect.promise(() =>
              routes.register({ hostnames: ["neighbor.localhost"], port: 49004, pid: process.pid })
            )
            yield* Effect.scoped(
              Effect.gen(function* () {
                yield* proxy.lease({ service: "taxonomy", upstream: 49006 })
                expect(owned(routes)).toContainEqual({
                  hostname: `${proxy.name("taxonomy")}.localhost`,
                  port: 49006,
                  pid: process.pid
                })
                const duplicate = yield* Effect.result(proxy.free("taxonomy"))
                assertFailure(
                  duplicate,
                  CommandFailed.make({ message: `A process already owns ${proxy.origin("taxonomy")}.` })
                )
              })
            )
            const free = yield* Effect.result(proxy.free("taxonomy"))
            assertSuccess(free, undefined)
            expect(owned(routes)).toEqual([{ hostname: "neighbor.localhost", port: 49004, pid: process.pid }])
          })
        )
      })
      assertSuccess(check.result, undefined)
    })
  )

  it.effect(
    "passes Vite options through the per-route lock",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never> {
      const check = yield* ranIn({
        tree: {},
        run: localHome(dev(["dev", "local", "taxonomy", "--", "--mode", "staging", "--port", "49006"])),
        tools: Effect.fnUntraced(function* (root): Effect.fn.Return<Partial<AppShape>, never, FileSystem.FileSystem> {
          const fs = yield* FileSystem.FileSystem
          const capture: AppShape["capture"] = Effect.fnUntraced(function* (tool): Effect.fn.Return<ToolAnswer, never> {
            if (tool.command === "flock")
              yield* fs.writeFileString(`${root}/.local/state/inventory-portless/proxy.port`, "2443").pipe(Effect.orDie)
            return { code: 0, stdout: "1", stderr: "" }
          })
          const attach: AppShape["attach"] = (tool) =>
            Effect.sync(() => {
              expect(tool.command).toBe("flock")
              expect(tool.args).toContain("--nonblock")
              expect(tool.args).toEqual(
                expect.arrayContaining(["taxonomy", "--", "--mode", "staging", "--port", "49006"])
              )
              expect(O.fromUndefinedOr(tool.env["INVENTORY_LOCAL_LOCK"])).toEqual(
                O.some(expect.stringContaining("taxonomy"))
              )
              return 0
            })
          return { capture, attach, installed: () => Effect.succeed("portless") }
        })
      })
      assertSuccess(check.result, undefined)
    })
  )

  it.effect(
    "refuses another listener even when the saved proxy port agrees",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never> {
      const check = yield* ranIn({
        tree: { ".local/state/inventory-portless/proxy.port": "2443" },
        run: localHome(dev(["dev", "local", "taxonomy"])),
        tools: () =>
          Effect.succeed({
            installed: () => Effect.succeed("portless"),
            attach: () => expect.unreachable("the app must wait until the proxy is verified"),
            capture: ({ args }) =>
              Effect.succeed({ code: A.contains(args, "--cacert") ? 60 : 0, stdout: "1", stderr: "" })
          })
      })
      assertFailure(
        check.result,
        CommandFailed.make({
          message: "Port 2443 does not answer with this repository’s Portless certificate and proxy marker."
        })
      )
    })
  )
})
