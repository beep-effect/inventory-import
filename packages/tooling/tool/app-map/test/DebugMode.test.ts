/**
 * A run is refused while `PWDEBUG` asks Playwright for a debug mode, before a guarded browser or `map test`'s runner
 * starts: the inspector it would open on the person's display, and the console API it would put in a page, act past
 * the guard. Every case gives the setting through a config provider and launches nothing.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { openOwnedBrowser, refuseDebugMode } from "../src/OwnedBrowser.task.ts"
import { guardedRun } from "../src/Test.command.ts"

const withDebug =
  (settings: R.ReadonlyRecord<string, string>) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    effect.pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(settings)))

// What a run said: the refusal's words, or that it went on past the check.
const said = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<string, never, R> =>
  effect.pipe(
    Effect.match({
      onFailure: (failure) => (P.isString(failure) ? failure : "failed otherwise"),
      onSuccess: () => "went on"
    })
  )

// The refusal of a debug variable, by its name, set to a value.
const refusedAs = (name: string) => (value: string) =>
  name +
  ' is set to "' +
  value +
  '": Playwright would open its inspector on your screen, or its console API in the page, past the mapping guard. Unset ' +
  name +
  " and run again."
const refusedWith = refusedAs("PWDEBUG")

it.effect(
  "refuses PWDEBUG set to open the inspector, or the console API",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const inspector = yield* said(refuseDebugMode()).pipe(withDebug({ PWDEBUG: "1" }))
    const console = yield* said(refuseDebugMode()).pipe(withDebug({ PWDEBUG: "console" }))
    expect([inspector, console]).toEqual([refusedWith("1"), refusedWith("console")])
  })
)

it.effect(
  "reads PWDEBUG's npm fallbacks in Playwright's order, and compares each value as written",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const runs = yield* Effect.forEach(
      [
        { npm_config_pwdebug: "1" },
        { npm_package_config_pwdebug: "console" },
        // The first one set wins, even when the next would open the inspector.
        { PWDEBUG: "0", npm_config_pwdebug: "1" },
        // Config reads an empty value as unset, so the next is read: refused, where Playwright would open nothing.
        { npm_config_pwdebug: "", npm_package_config_pwdebug: "1" },
        { npm_config_pwdebug: "1", npm_package_config_pwdebug: "0" },
        // Playwright does not trim: these open the inspector.
        { PWDEBUG: " 0" },
        { PWDEBUG: " " },
        { PWDEBUG: "false " }
      ],
      (settings) => said(refuseDebugMode()).pipe(withDebug(settings)),
      { concurrency: 1 }
    )
    expect(runs).toEqual([
      refusedAs("npm_config_pwdebug")("1"),
      refusedAs("npm_package_config_pwdebug")("console"),
      "went on",
      refusedAs("npm_package_config_pwdebug")("1"),
      refusedAs("npm_config_pwdebug")("1"),
      refusedWith(" 0"),
      refusedWith(" "),
      refusedWith("false ")
    ])
  })
)

it.effect(
  "lets a run on when PWDEBUG is unset, empty, 0 or false",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const runs = yield* Effect.forEach(
      [O.none(), O.some(""), O.some("0"), O.some("false")],
      (value) =>
        said(refuseDebugMode()).pipe(
          withDebug(O.match(value, { onNone: () => ({}), onSome: (setting) => ({ PWDEBUG: setting }) }))
        ),
      { concurrency: 1 }
    )
    expect(runs).toEqual(["went on", "went on", "went on", "went on"])
  })
)

layer(NodeServices.layer)("a guarded launch under PWDEBUG", (it) => {
  it.effect(
    "refuses the owned browser that map capture, map record and the sign-in browser open, before it launches",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
    > {
      const launched = yield* openOwnedBrowser({
        lock: "/nonexistent/app-map-debug-mode/lock",
        raw: "/nonexistent/app-map-debug-mode/raw",
        targetDirectory: "/nonexistent/app-map-debug-mode",
        offline: true
      }).pipe(Effect.scoped, said, withDebug({ PWDEBUG: "1" }))
      expect(launched).toBe(refusedWith("1"))
    })
  )

  it.effect(
    "refuses map test before it reads the target or starts the runner",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
    > {
      const run = yield* guardedRun({
        target: "/nonexistent/app-map-debug-mode/target.json",
        specs: O.none(),
        playwright: ["test"],
        interactive: false
      }).pipe(Effect.scoped, said, withDebug({ PWDEBUG: "1" }))
      expect(run).toBe(refusedWith("1"))
    })
  )
})
