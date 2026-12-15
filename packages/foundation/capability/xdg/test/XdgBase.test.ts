/**
 * `XdgBase`: the variable of each kind, the pure resolver, the `Config`
 * readers, and agreement with frozen `systemd-path` answers.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { XdgBase, XdgBaseEnv, XdgBaseKind } from "@beep/xdg/XdgBase"

import { fixtureText } from "./support/rawModules.ts"

const home = (value: string): XdgBaseEnv => XdgBaseEnv.make({ home: O.some(value) })

describe("XdgBase", () => {
  it.effect("names the variable of every kind", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(A.map(XdgBaseKind.literals, XdgBase.variable), [
        "XDG_CONFIG_HOME",
        "XDG_DATA_HOME",
        "XDG_CACHE_HOME",
        "XDG_STATE_HOME",
        "XDG_RUNTIME_DIR"
      ])
    })
  )

  describe("resolve", () => {
    it.effect("treats a Windows HOME or value as absent, unlike Xdg.layer", () =>
      Effect.sync(() => {
        for (const windows of ["C:/x", "C:\\Users\\ada", "\\\\server\\share"]) {
          assertNone(XdgBase.resolve("State", home(windows)))
          assertSome(
            XdgBase.resolve("State", XdgBaseEnv.make({ value: O.some(windows), home: O.some("/srv/ada") })),
            "/srv/ada/.local/state"
          )
        }
      })
    )

    it.effect("uses an absolute value verbatim", () =>
      Effect.sync(() => {
        assertSome(
          XdgBase.resolve("Config", XdgBaseEnv.make({ value: O.some("/x//y/"), home: O.some("/srv/ada") })),
          "/x//y/"
        )
        assertSome(
          XdgBase.resolve("Runtime", XdgBaseEnv.make({ value: O.some("/run/user/1000"), home: O.none() })),
          "/run/user/1000"
        )
        assertSome(
          XdgBase.resolve("State", XdgBaseEnv.make({ value: O.some("/trailing "), home: O.none() })),
          "/trailing "
        )
      })
    )

    it.effect("falls back to the spec default under HOME", () =>
      Effect.sync(() => {
        const env = home("/srv/ada")
        assertSome(XdgBase.resolve("Config", env), "/srv/ada/.config")
        assertSome(XdgBase.resolve("Data", env), "/srv/ada/.local/share")
        assertSome(XdgBase.resolve("Cache", env), "/srv/ada/.cache")
        assertSome(XdgBase.resolve("State", env), "/srv/ada/.local/state")
        assertNone(XdgBase.resolve("Runtime", env))
      })
    )

    it.effect(
      "normalizes HOME the way systemd-path does, keeping inner `..` and trailing spaces, before appending the default",
      () =>
        Effect.sync(() => {
          assertSome(XdgBase.resolve("Config", home("/srv/ada//")), "/srv/ada/.config")
          assertSome(XdgBase.resolve("Config", home("/a/./b")), "/a/b/.config")
          assertSome(XdgBase.resolve("Config", home("/")), "/.config")
          assertSome(XdgBase.resolve("Config", home("/..")), "/.config")
          assertSome(XdgBase.resolve("Config", home("/a/../b")), "/a/../b/.config")
          assertSome(XdgBase.resolve("Config", home("/srv/ada ")), "/srv/ada /.config")
        })
    )

    it.effect("ignores empty, whitespace and relative values", () =>
      Effect.sync(() => {
        for (const value of ["", " ", "relative", "~/state", " /leading-space"]) {
          assertSome(
            XdgBase.resolve("State", XdgBaseEnv.make({ value: O.some(value), home: O.some("/srv/ada") })),
            "/srv/ada/.local/state"
          )
          assertNone(XdgBase.resolve("Runtime", XdgBaseEnv.make({ value: O.some(value), home: O.some("/srv/ada") })))
        }
      })
    )

    it.effect("is absent without a valid value and without an absolute HOME", () =>
      Effect.sync(() => {
        assertNone(XdgBase.resolve("Config", XdgBaseEnv.make({ value: O.none(), home: O.none() })))
        assertNone(XdgBase.resolve("Config", home("")))
        assertNone(XdgBase.resolve("Config", home("home/ada")))
        assertNone(XdgBase.resolve("Config", XdgBaseEnv.make({ value: O.some("relative"), home: O.some("relative") })))
      })
    )
  })

  describe("dir", () => {
    it.effect(
      "reads the variable and HOME from the provider",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
        const fromVariable = yield* XdgBase.dir("Data").parse(ConfigProvider.fromUnknown({ XDG_DATA_HOME: "/data" }))
        assertSome(fromVariable, "/data")
        const fromHome = yield* XdgBase.dir("Data").parse(ConfigProvider.fromUnknown({ HOME: "/srv/ada" }))
        assertSome(fromHome, "/srv/ada/.local/share")
        const relativeVariable = yield* XdgBase.dir("Data").parse(
          ConfigProvider.fromUnknown({ HOME: "/srv/ada", XDG_DATA_HOME: "data" })
        )
        assertSome(relativeVariable, "/srv/ada/.local/share")
      })
    )

    it.effect(
      "answers none instead of failing when nothing resolves",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
        const state = yield* XdgBase.dir("State").parse(ConfigProvider.fromUnknown({}))
        assertNone(state)
        const runtime = yield* XdgBase.dir("Runtime").parse(ConfigProvider.fromUnknown({ HOME: "/srv/ada" }))
        assertNone(runtime)
      })
    )
  })

  describe("require", () => {
    it.effect(
      "succeeds with the same answer as dir",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
        const state = yield* XdgBase.require("State").parse(ConfigProvider.fromUnknown({ HOME: "/h" }))
        assert.strictEqual(state, "/h/.local/state")
        const runtime = yield* XdgBase.require("Runtime").parse(
          ConfigProvider.fromUnknown({ XDG_RUNTIME_DIR: "/run/x" })
        )
        assert.strictEqual(runtime, "/run/x")
      })
    )

    it.effect(
      "fails with a ConfigError naming HOME when no default can be built",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const missing = yield* XdgBase.require("State")
          .parse(ConfigProvider.fromUnknown({}))
          .pipe(Effect.flip, Effect.orDie)
        assertTrue(missing instanceof Config.ConfigError)
        assert.include(missing.message, "HOME")
        const relative = yield* XdgBase.require("Cache")
          .parse(ConfigProvider.fromUnknown({ HOME: "home/ada" }))
          .pipe(Effect.flip, Effect.orDie)
        assert.include(relative.message, "Expected an absolute path")
      })
    )

    it.effect(
      "fails with a ConfigError naming XDG_RUNTIME_DIR for the runtime directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const missing = yield* XdgBase.require("Runtime")
          .parse(ConfigProvider.fromUnknown({ HOME: "/srv/ada" }))
          .pipe(Effect.flip, Effect.orDie)
        assert.include(missing.message, "XDG_RUNTIME_DIR")
        const relative = yield* XdgBase.require("Runtime")
          .parse(ConfigProvider.fromUnknown({ XDG_RUNTIME_DIR: "run" }))
          .pipe(Effect.flip, Effect.orDie)
        assert.include(relative.message, "Expected an absolute path")
      })
    )
  })
})

// literal-case: the frozen systemd-path golden file spells the kinds in lower case
const GoldenKind = LiteralKit(["config", "data", "cache", "state", "runtime"])

const toKind = GoldenKind.match({
  config: () => XdgBaseKind.Enum.Config,
  data: () => XdgBaseKind.Enum.Data,
  cache: () => XdgBaseKind.Enum.Cache,
  state: () => XdgBaseKind.Enum.State,
  runtime: () => XdgBaseKind.Enum.Runtime
})

const Nullable = S.OptionFromNullOr(S.String)

const Golden = S.fromJsonString(
  S.Struct({
    schemaVersion: S.Literal(1),
    systemd: S.String,
    cases: S.Array(S.Tuple([GoldenKind, Nullable, Nullable, Nullable]))
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

describe("XdgBase against frozen systemd-path answers", () => {
  it.effect(
    "matches every recorded case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const golden = yield* Golden.decodeEffect(O.getOrThrow(fixtureText("systemd-path.golden.json")))
      assertTrue(Str.startsWith("systemd ")(golden.systemd))
      assert.strictEqual(A.length(golden.cases), 900)
      const mismatches = A.filter(
        golden.cases,
        ([kind, value, home, systemd]) =>
          !Eq.equals(XdgBase.resolve(toKind(kind), XdgBaseEnv.make({ value, home })), systemd)
      )
      assert.deepStrictEqual(
        mismatches,
        [],
        "a null systemd answer is none or a passwd fallback; XdgBase is HOME-optional and answers none there"
      )
    })
  )
})
