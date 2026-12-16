/**
 * `Xdg.layer` reads the environment through `Config`; `Xdg.layerFrom` serves
 * fixed paths; `XdgEnvError` keeps its cause.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { providedBy } from "@beep/layer-tests/ProvidedBy"
import { UnknownValue } from "@beep/schema/Wire"
import { Xdg, XdgEnvError, XdgPaths, XdgPlatform } from "@beep/xdg/Xdg"

import { FixtureFailure } from "./support/causes.ts"

const quoted = (text: string): string =>
  Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(text), identity)

const env = (vars: R.ReadonlyRecord<string, string>): Layer.Layer<Xdg, XdgEnvError> =>
  Layer.provide(Xdg.layer, ConfigProvider.layer(ConfigProvider.fromUnknown(vars)))

const built = (vars: R.ReadonlyRecord<string, string>): Effect.Effect<void, XdgEnvError> =>
  Layer.build(env(vars)).pipe(Effect.asVoid, Effect.scoped)

describe("Xdg", () => {
  describe("layer", () => {
    it.effect(
      "reads every XDG variable from the environment",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assert.strictEqual(paths.home, "/srv/ada")
          assertSome(paths.configHome, "/srv/ada/.config")
          assertSome(paths.dataHome, "/srv/ada/.local/share")
          assertSome(paths.cacheHome, "/srv/ada/.cache")
          assertSome(paths.stateHome, "/srv/ada/.local/state")
          assertSome(paths.runtimeDir, "/run/user/1000")
          assertSome(paths.appData, "C:\\Users\\ada\\AppData\\Roaming")
          assertSome(paths.localAppData, "C:\\Users\\ada\\AppData\\Local")
        },
        providedBy(
          env({
            HOME: "/srv/ada",
            XDG_CONFIG_HOME: "/srv/ada/.config",
            XDG_DATA_HOME: "/srv/ada/.local/share",
            XDG_CACHE_HOME: "/srv/ada/.cache",
            XDG_STATE_HOME: "/srv/ada/.local/state",
            XDG_RUNTIME_DIR: "/run/user/1000",
            APPDATA: "C:\\Users\\ada\\AppData\\Roaming",
            LOCALAPPDATA: "C:\\Users\\ada\\AppData\\Local"
          })
        )
      )
    )

    it.effect(
      "leaves an unset variable as Option.none()",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assertNone(paths.configHome)
          assertNone(paths.runtimeDir)
        },
        providedBy(env({ HOME: "/srv/ada" }))
      )
    )

    it.effect(
      "fails with XdgEnvError, not a raw ConfigError, when HOME is unset",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const error = yield* built({}).pipe(Effect.flip, Effect.orDie)
        assert.instanceOf(error, XdgEnvError)
        assert.strictEqual(error.variable, "HOME")
        assert.include(error.message, "HOME")
        assertTrue(error.cause instanceof Config.ConfigError, "the ConfigError is preserved structurally")
      })
    )

    for (const home of ["relative/home", "./home", " /srv/ada", "~/ada", "C:relative"]) {
      it.effect(
        `rejects a relative HOME ${quoted(home)} with XdgEnvError`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const error = yield* built({ HOME: home }).pipe(Effect.flip, Effect.orDie)
          assert.instanceOf(error, XdgEnvError)
          assert.strictEqual(error.variable, "HOME")
          assert.strictEqual(error.message, "The HOME environment variable is not set to an absolute path")
          assertTrue(error.cause instanceof Config.ConfigError)
        })
      )
    }

    for (const home of ["/srv/ada", "C:\\Users\\ada", "D:/Profiles/ada", "\\\\server\\home"]) {
      it.effect(
        `keeps an absolute HOME ${quoted(home)} verbatim`,
        Effect.fnUntraced(
          function* (): Effect.fn.Return<void, never, Xdg> {
            const paths = yield* Xdg
            assert.strictEqual(paths.home, home)
          },
          providedBy(env({ HOME: home }))
        )
      )
    }

    it.effect(
      "HOME being unset is a typed failure, never a defect",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const cause = yield* built({}).pipe(Effect.sandbox, Effect.flip, Effect.orDie)
        assertTrue(A.some(cause.reasons, Cause.isFailReason))
        assertFalse(A.some(cause.reasons, Cause.isDieReason))
      })
    )
  })

  describe("invalid environment values", () => {
    const posixDirectories = [
      ["XDG_CONFIG_HOME", "configHome"],
      ["XDG_DATA_HOME", "dataHome"],
      ["XDG_CACHE_HOME", "cacheHome"],
      ["XDG_STATE_HOME", "stateHome"],
      ["XDG_RUNTIME_DIR", "runtimeDir"]
    ] as const

    for (const [variable, field] of posixDirectories) {
      for (const value of [" ", "relative", "~/dir", " /leading-space", "C:\\Users\\ada"]) {
        it.effect(
          `ignores ${quoted(value)} in ${variable}`,
          Effect.fnUntraced(
            function* (): Effect.fn.Return<void, never, Xdg> {
              const paths = yield* Xdg
              assertNone(paths[field])
            },
            providedBy(env({ HOME: "/srv/ada", [variable]: value }))
          )
        )
      }
    }

    it.effect(
      "keeps a Windows APPDATA and LOCALAPPDATA only when they are absolute",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, XdgEnvError> {
        const absolute = yield* Xdg.useSync(identity).pipe(
          providedBy(env({ HOME: "/srv/ada", APPDATA: "\\\\server\\share", LOCALAPPDATA: "D:/Local" }))
        )
        assertSome(absolute.appData, "\\\\server\\share")
        assertSome(absolute.localAppData, "D:/Local")
        const relative = yield* Xdg.useSync(identity).pipe(
          providedBy(env({ HOME: "/srv/ada", APPDATA: "AppData\\Roaming", LOCALAPPDATA: "/usr/local" }))
        )
        assertNone(relative.appData)
        assertNone(relative.localAppData)
      })
    )

    it.effect(
      "drops relative search-path entries and defaults when none is left",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, XdgEnvError> {
        const mixed = yield* Xdg.useSync(identity).pipe(
          providedBy(env({ HOME: "/srv/ada", XDG_CONFIG_DIRS: "/a:relative:/b", XDG_DATA_DIRS: "share: /x" }))
        )
        assert.deepStrictEqual(mixed.configDirs, ["/a", "/b"])
        assert.deepStrictEqual(mixed.dataDirs, ["/usr/local/share", "/usr/share"])
      })
    )
  })

  describe("empty environment values", () => {
    const optionalDirectories = [
      ["XDG_CONFIG_HOME", "configHome"],
      ["XDG_DATA_HOME", "dataHome"],
      ["XDG_CACHE_HOME", "cacheHome"],
      ["XDG_STATE_HOME", "stateHome"],
      ["XDG_RUNTIME_DIR", "runtimeDir"],
      ["APPDATA", "appData"],
      ["LOCALAPPDATA", "localAppData"]
    ] as const

    for (const [variable, field] of optionalDirectories) {
      it.effect(
        `treats an empty ${variable} as an absent ${field}`,
        Effect.fnUntraced(
          function* (): Effect.fn.Return<void, never, Xdg> {
            const paths = yield* Xdg
            assertNone(paths[field])
          },
          providedBy(env({ HOME: "/srv/ada", [variable]: "" }))
        )
      )
    }

    it.effect(
      "an empty HOME is a typed XdgEnvError, never a defect",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const cause = yield* built({ HOME: "" }).pipe(Effect.sandbox, Effect.flip, Effect.orDie)
        assertFalse(A.some(cause.reasons, Cause.isDieReason))
        const failure = A.findFirst(cause.reasons, Cause.isFailReason)
        assertSome(
          O.map(failure, (reason) => reason.error.variable),
          "HOME"
        )
        assertSome(
          O.map(failure, (reason) => reason.error.message),
          "The HOME environment variable is not set to an absolute path"
        )
        assertTrue(failure.pipe(O.exists((reason) => reason.error.cause instanceof Config.ConfigError)))
      })
    )
  })

  it.effect("keeps the annotated XdgPlatform literal kit surface", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(XdgPlatform.literals, [
        "aix",
        "android",
        "darwin",
        "freebsd",
        "haiku",
        "linux",
        "openbsd",
        "sunos",
        "win32",
        "cygwin",
        "netbsd"
      ])
      for (const platform of XdgPlatform.literals) {
        assert.strictEqual(XdgPlatform.Enum[platform], platform)
        assertTrue(XdgPlatform.is[platform](platform))
        assertTrue(XdgPlatform.is(platform))
      }
      assertFalse(XdgPlatform.is.linux("darwin"))
      assertFalse(XdgPlatform.is("other"))
      assert.deepStrictEqual(XdgPlatform.pick(["linux", "darwin"]).literals, ["linux", "darwin"])
      assert.strictEqual(
        XdgPlatform.matchOrElse("linux", { linux: () => "selected" }, () => "other"),
        "selected"
      )
    })
  )

  it.effect(
    "preserves the XdgEnvError cause stack across encoding and decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const cause = FixtureFailure.make({ detail: "missing HOME" })
      const error = XdgEnvError.make({ variable: "HOME", cause })
      assert.strictEqual(error.cause, cause)
      const encoded = yield* XdgEnvError.encodeEffect(error)
      assertTrue(P.hasProperty(encoded.cause, "stack"))
      assert.strictEqual(encoded.cause.stack, cause.stack)
      const decoded = yield* XdgEnvError.decodeEffect(encoded)
      assert.instanceOf(decoded, XdgEnvError)
      assert.strictEqual(decoded.variable, error.variable)
      assert.strictEqual(decoded.message, error.message)
      assertTrue(P.hasProperty(decoded.cause, "stack"))
      assert.strictEqual(decoded.cause.stack, cause.stack)
    })
  )

  describe("search paths", () => {
    it.effect(
      "splits XDG_CONFIG_DIRS and XDG_DATA_DIRS on the colon",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assert.deepStrictEqual(paths.configDirs, ["/etc/xdg", "/opt/xdg"])
          assert.deepStrictEqual(paths.dataDirs, ["/opt/share", "/usr/share"])
        },
        providedBy(
          env({ HOME: "/srv/ada", XDG_CONFIG_DIRS: "/etc/xdg:/opt/xdg", XDG_DATA_DIRS: "/opt/share:/usr/share" })
        )
      )
    )

    it.effect(
      "defaults the system search paths per the spec when unset",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assert.deepStrictEqual(paths.configDirs, ["/etc/xdg"])
          assert.deepStrictEqual(paths.dataDirs, ["/usr/local/share", "/usr/share"])
        },
        providedBy(env({ HOME: "/srv/ada" }))
      )
    )

    it.effect(
      "treats an empty XDG_CONFIG_DIRS as unset, per the spec: an empty list is never no system directories",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assert.deepStrictEqual(paths.configDirs, ["/etc/xdg"])
        },
        providedBy(env({ HOME: "/srv/ada", XDG_CONFIG_DIRS: "" }))
      )
    )

    it.effect(
      "drops empty entries from a partially-empty list",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assert.deepStrictEqual(paths.configDirs, ["/a", "/b"])
        },
        providedBy(env({ HOME: "/srv/ada", XDG_CONFIG_DIRS: "/a::/b:" }))
      )
    )
  })

  describe("layerFrom", () => {
    it.effect(
      "preserves explicit empty paths instead of applying environment normalization",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assert.strictEqual(paths.home, "")
          assertSome(paths.configHome, "")
          assertSome(paths.runtimeDir, "")
        },
        providedBy(
          Xdg.layerFrom(
            XdgPaths.make({
              home: "",
              configHome: O.some(""),
              runtimeDir: O.some(""),
              configDirs: [],
              dataDirs: []
            })
          )
        )
      )
    )

    it.effect(
      "serves fixed paths without reading the environment at all",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, never, Xdg> {
          const paths = yield* Xdg
          assert.strictEqual(paths.home, "/fixture")
          assert.deepStrictEqual(paths.configDirs, ["/etc/xdg"])
        },
        providedBy(
          Xdg.layerFrom(XdgPaths.make({ home: "/fixture", configDirs: ["/etc/xdg"], dataDirs: ["/usr/share"] }))
        )
      )
    )
  })
})
