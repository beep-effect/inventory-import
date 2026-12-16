/**
 * `AppDirs`: the five-rung precedence, the runtime directory, the search
 * paths, on-demand creation, and the namespace and override guards.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { providedBy } from "@beep/layer-tests/ProvidedBy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { HostProcessPlatform } from "@beep/utils/HostProcess"
import type { AppDirsShape, ResolvedAppDirs } from "@beep/xdg/AppDirs"
import {
  AppDirKind,
  AppDirOverrides,
  AppDirs,
  AppDirsError,
  AppDirsNamespaceError,
  AppDirsOptions,
  AppDirsOverrideError
} from "@beep/xdg/AppDirs"
import type { XdgPlatform } from "@beep/xdg/Xdg"
import type { XdgEnvError } from "@beep/xdg/Xdg"
import { Xdg, XdgPaths } from "@beep/xdg/Xdg"

import { FixtureFailure } from "./support/causes.ts"

const xdgPaths = (
  homes: Pick<XdgPaths.Encoded, "configHome" | "dataHome" | "cacheHome" | "stateHome" | "runtimeDir">
): XdgPaths =>
  XdgPaths.make({
    home: "/srv/ada",
    configHome: O.fromUndefinedOr(homes.configHome),
    dataHome: O.fromUndefinedOr(homes.dataHome),
    cacheHome: O.fromUndefinedOr(homes.cacheHome),
    stateHome: O.fromUndefinedOr(homes.stateHome),
    runtimeDir: O.fromUndefinedOr(homes.runtimeDir),
    configDirs: ["/etc/xdg"],
    dataDirs: ["/usr/share"]
  })

const plain = xdgPaths({})

const recordingFs = (recorder: {
  readonly made: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly failOn: O.Option<string>
}): Layer.Layer<FileSystem.FileSystem | MemoryFileSystem.Volume> =>
  MemoryFileSystem.layerWith(
    {},
    {
      faults: (unfaulted) => {
        const makeDirectory: FileSystem.FileSystem["makeDirectory"] = (dir, options) =>
          recorder.failOn.pipe(
            O.filter((denied) => denied === dir),
            O.match({
              onNone: () =>
                Effect.andThen(
                  Effect.sync(() => MutableRef.update(recorder.made, A.append(dir))),
                  unfaulted.makeDirectory(dir, options)
                ),
              onSome: () =>
                Effect.fail(MemoryFileSystem.failure("PermissionDenied", { method: "makeDirectory", path: dir }))
            })
          )
        return { makeDirectory }
      }
    }
  )

const base = Layer.mergeAll(Path.layer, MemoryFileSystem.layer)

const appLayer = (input: {
  readonly options: AppDirsOptions.Encoded
  readonly paths: XdgPaths
  readonly fileSystem: Layer.Layer<FileSystem.FileSystem | MemoryFileSystem.Volume>
}): Layer.Layer<AppDirs> =>
  AppDirs.layer(input.options).pipe(
    Layer.provide(Xdg.layerFrom(input.paths)),
    Layer.provide(Layer.mergeAll(Path.layer, input.fileSystem))
  )

const resolved = (input: {
  readonly options: AppDirsOptions.Encoded
  readonly paths: XdgPaths
  readonly platform: XdgPlatform
}): Effect.Effect<ResolvedAppDirs> =>
  AppDirs.useSync((appDirs) => appDirs.dirs).pipe(
    providedBy(appLayer({ options: input.options, paths: input.paths, fileSystem: MemoryFileSystem.layer })),
    Effect.provideService(HostProcessPlatform, input.platform)
  )

const build = (options: AppDirsOptions.Encoded): Effect.Effect<AppDirsShape> =>
  AppDirs.useSync((appDirs) => appDirs).pipe(
    providedBy(appLayer({ options, paths: plain, fileSystem: MemoryFileSystem.layer }))
  )

const defectOf = <A>(effect: Effect.Effect<A>): Effect.Effect<O.Option<unknown>> =>
  effect.pipe(
    Effect.exit,
    Effect.map(
      Exit.match({
        onSuccess: () => O.none(),
        onFailure: (cause) => {
          assertFalse(A.some(cause.reasons, Cause.isFailReason), "a guard is a defect, never a typed error in E")
          return A.findFirst(cause.reasons, Cause.isDieReason).pipe(O.map((die) => die.defect))
        }
      })
    )
  )

describe("AppDirs", () => {
  it.effect("keeps the annotated AppDirKind literal kit surface", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(AppDirKind.literals, ["config", "data", "cache", "state", "runtime"])
      for (const kind of AppDirKind.literals) {
        assert.strictEqual(AppDirKind.Enum[kind], kind)
        assertTrue(AppDirKind.is[kind](kind))
        assertTrue(AppDirKind.is(kind))
      }
      assertFalse(AppDirKind.is.config("cache"))
      assertFalse(AppDirKind.is("other"))
      assert.deepStrictEqual(AppDirKind.pick(["config", "runtime"]).literals, ["config", "runtime"])
      assert.strictEqual(
        AppDirKind.match("cache", {
          config: () => "config",
          data: () => "data",
          cache: () => "selected",
          state: () => "state",
          runtime: () => "runtime"
        }),
        "selected"
      )
    })
  )

  describe("input schemas", () => {
    it.effect(
      "decodes absent optional keys to Option.none() and resolves plain options",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const overrides = yield* AppDirOverrides.decodeEffect({})
        for (const kind of AppDirKind.literals) assertNone(overrides[kind])
        const options = yield* AppDirsOptions.decodeEffect({ namespace: "myapp" })
        assert.strictEqual(options.namespace, "myapp")
        assertNone(options.native)
        assertNone(options.fallbackDir)
        assertNone(options.dirs)
        const dirs = yield* resolved({ options: { namespace: "myapp" }, paths: plain, platform: "linux" })
        assert.strictEqual(dirs.config, "/srv/ada/.myapp")
      })
    )

    it.effect(
      "decodes every optional input field without changing its value",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const input = {
          namespace: "myapp",
          native: true,
          fallbackDir: ".fallback",
          dirs: { config: "/c", data: "/d", cache: "/ca", state: "/s", runtime: "/r" }
        }
        const options = yield* AppDirsOptions.decodeEffect(input)
        const optionsWire = yield* AppDirsOptions.encodeEffect(options)
        assert.deepStrictEqual(optionsWire, input)
        const overrides = yield* AppDirOverrides.decodeEffect(input.dirs)
        const overridesWire = yield* AppDirOverrides.encodeEffect(overrides)
        assert.deepStrictEqual(overridesWire, input.dirs)
      })
    )

    it.effect(
      "owns field types while namespace rejection stays at layer construction",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const optionsRefused = (input: unknown): Effect.Effect<boolean> =>
          AppDirsOptions.decodeUnknownEffect(input).pipe(Effect.isFailure)
        for (const input of [
          {},
          { namespace: 1 },
          { namespace: "myapp", native: "true" },
          { namespace: "myapp", fallbackDir: 1 },
          { namespace: "myapp", dirs: { config: 1 } }
        ]) {
          const refused = yield* optionsRefused(input)
          assertTrue(refused)
        }
        for (const kind of AppDirKind.literals) {
          const refused = yield* AppDirOverrides.decodeUnknownEffect(R.singleton<string, number>(kind, 1)).pipe(
            Effect.isFailure
          )
          assertTrue(refused)
        }
        for (const input of [{ namespace: "" }, { namespace: "my/app" }, { namespace: "myapp", native: false }]) {
          const refused = yield* optionsRefused(input)
          assertFalse(refused)
        }
      })
    )

    it.effect(
      "admits only absolute override paths, POSIX or Windows",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        for (const kind of AppDirKind.literals) {
          for (const path of ["relative", "./dir", "", " /padded", "~/dir", "C:relative"]) {
            const overrideRefused = yield* AppDirOverrides.decodeUnknownEffect(
              R.singleton<string, typeof path>(kind, path)
            ).pipe(Effect.isFailure)
            assertTrue(overrideRefused)
            const optionsRefused = yield* AppDirsOptions.decodeUnknownEffect({
              namespace: "myapp",
              dirs: R.singleton<string, typeof path>(kind, path)
            }).pipe(Effect.isFailure)
            assertTrue(optionsRefused)
          }
          for (const path of ["/abs", "C:\\Users\\ada", "D:/data", "\\\\server\\share"]) {
            const overrides = yield* AppDirOverrides.decodeUnknownEffect(R.singleton<string, typeof path>(kind, path))
            assertSome(overrides[kind], path)
          }
        }
      })
    )
  })

  it.effect(
    "empty environment bases follow the ladder without relative directories",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, XdgEnvError> {
      const environment = Layer.provide(
        Xdg.layer,
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            HOME: "/srv/ada",
            XDG_CONFIG_HOME: "",
            XDG_DATA_HOME: "",
            XDG_CACHE_HOME: "",
            XDG_STATE_HOME: "",
            XDG_RUNTIME_DIR: "",
            APPDATA: "",
            LOCALAPPDATA: ""
          })
        )
      )
      const dirsFor = (input: {
        readonly options: AppDirsOptions.Encoded
        readonly platform: XdgPlatform
      }): Effect.Effect<ResolvedAppDirs, XdgEnvError> =>
        AppDirs.useSync((app) => app.dirs).pipe(
          providedBy(Layer.provide(AppDirs.layer(input.options), Layer.mergeAll(environment, base))),
          Effect.provideService(HostProcessPlatform, input.platform)
        )
      const dirs = yield* dirsFor({ options: { namespace: "myapp" }, platform: "linux" })
      assert.strictEqual(dirs.config, "/srv/ada/.myapp")
      assert.strictEqual(dirs.data, "/srv/ada/.myapp")
      assert.strictEqual(dirs.cache, "/srv/ada/.myapp")
      assert.strictEqual(dirs.state, "/srv/ada/.myapp")
      assertNone(dirs.runtime)
      assert.deepStrictEqual(dirs.configSearchPath, ["/srv/ada/.myapp", "/etc/xdg/myapp"])
      assert.deepStrictEqual(dirs.dataSearchPath, ["/srv/ada/.myapp", "/usr/local/share/myapp", "/usr/share/myapp"])
      const nativeDirs = yield* dirsFor({ options: { namespace: "myapp", native: true }, platform: "darwin" })
      assert.strictEqual(nativeDirs.config, "/srv/ada/Library/Application Support/myapp")
      assert.strictEqual(nativeDirs.cache, "/srv/ada/Library/Caches/myapp")
      assertNone(nativeDirs.runtime)
    })
  )

  it.effect(
    "preserves the AppDirsError cause stack across encoding and decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const cause = FixtureFailure.make({ detail: "mkdir denied" })
      const error = AppDirsError.make({ directory: "cache", path: "/denied", cause })
      assert.strictEqual(error.cause, cause)
      const encoded = yield* AppDirsError.encodeEffect(error)
      assertTrue(P.hasProperty(encoded.cause, "stack"))
      assert.strictEqual(encoded.cause.stack, cause.stack)
      const decoded = yield* AppDirsError.decodeEffect(encoded)
      assert.instanceOf(decoded, AppDirsError)
      assert.strictEqual(decoded.directory, error.directory)
      assert.strictEqual(decoded.path, error.path)
      assert.strictEqual(decoded.message, error.message)
      assertTrue(P.hasProperty(decoded.cause, "stack"))
      assert.strictEqual(decoded.cause.stack, cause.stack)
    })
  )

  describe("the five-level precedence, each rung tested with every higher rung absent and every lower rung present", () => {
    it.effect(
      "1. an explicit override beats everything below it, and does not leak into another kind",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", native: true, fallbackDir: ".myapp", dirs: { config: "/explicit" } },
          paths: xdgPaths({ configHome: "/xdg", dataHome: "/xdg-data" }),
          platform: "darwin"
        })
        assert.strictEqual(dirs.config, "/explicit")
        assert.strictEqual(dirs.data, "/xdg-data/myapp")
      })
    )

    it.effect(
      "2. the XDG variable beats the native dir, the fallback and the dot-dir",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", native: true, fallbackDir: ".myapp" },
          paths: xdgPaths({ configHome: "/xdg" }),
          platform: "darwin"
        })
        assert.strictEqual(dirs.config, "/xdg/myapp")
      })
    )

    it.effect(
      "3. the native dir beats the fallback and the dot-dir",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", native: true, fallbackDir: ".myapp" },
          paths: plain,
          platform: "darwin"
        })
        assert.strictEqual(dirs.config, "/srv/ada/Library/Application Support/myapp")
        assert.strictEqual(dirs.cache, "/srv/ada/Library/Caches/myapp")
      })
    )

    it.effect(
      "3b. without native the native rung is skipped even on darwin",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", fallbackDir: ".myapp" },
          paths: plain,
          platform: "darwin"
        })
        assert.strictEqual(dirs.config, "/srv/ada/.myapp")
      })
    )

    it.effect(
      "3c. native: true on linux skips the rung rather than shadowing the one below",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", native: true, fallbackDir: ".myapp" },
          paths: plain,
          platform: "linux"
        })
        assert.strictEqual(dirs.config, "/srv/ada/.myapp")
      })
    )

    it.effect(
      "4. the fallback dir beats the dot-dir, and all four kinds collapse to it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", fallbackDir: ".fallback" },
          paths: plain,
          platform: "linux"
        })
        assert.strictEqual(dirs.config, "/srv/ada/.fallback")
        assert.strictEqual(dirs.data, "/srv/ada/.fallback")
        assert.strictEqual(dirs.cache, "/srv/ada/.fallback")
        assert.strictEqual(dirs.state, "/srv/ada/.fallback")
      })
    )

    it.effect(
      "5. $HOME/.<namespace> is the floor",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({ options: { namespace: "myapp" }, paths: plain, platform: "linux" })
        assert.strictEqual(dirs.config, "/srv/ada/.myapp")
        assert.strictEqual(dirs.state, "/srv/ada/.myapp")
      })
    )

    it.effect(
      "resolves each kind from its own XDG variable, not a shared one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp" },
          paths: xdgPaths({ configHome: "/c", dataHome: "/d", cacheHome: "/ca", stateHome: "/s" }),
          platform: "linux"
        })
        assert.strictEqual(dirs.config, "/c/myapp")
        assert.strictEqual(dirs.data, "/d/myapp")
        assert.strictEqual(dirs.cache, "/ca/myapp")
        assert.strictEqual(dirs.state, "/s/myapp")
      })
    )
  })

  describe("the runtime directory", () => {
    it.effect(
      "is absent when XDG_RUNTIME_DIR is unset: there is no fallback",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", fallbackDir: ".myapp" },
          paths: plain,
          platform: "linux"
        })
        assertNone(dirs.runtime)
      })
    )

    it.effect(
      "is namespaced under XDG_RUNTIME_DIR when set",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp" },
          paths: xdgPaths({ runtimeDir: "/run/user/1000" }),
          platform: "linux"
        })
        assertSome(dirs.runtime, "/run/user/1000/myapp")
      })
    )

    it.effect(
      "takes an explicit override over the environment",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp", dirs: { runtime: "/tmp/rt" } },
          paths: xdgPaths({ runtimeDir: "/run/user/1000" }),
          platform: "linux"
        })
        assertSome(dirs.runtime, "/tmp/rt")
      })
    )
  })

  describe("the search paths", () => {
    it.effect(
      "puts the app's own directory first, then each system dir namespaced",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const paths = XdgPaths.make({
          home: "/srv/ada",
          configHome: O.some("/srv/ada/.config"),
          configDirs: ["/a", "/b"],
          dataDirs: ["/da", "/db"]
        })
        const dirs = yield* resolved({ options: { namespace: "myapp" }, paths, platform: "linux" })
        assert.deepStrictEqual(dirs.configSearchPath, ["/srv/ada/.config/myapp", "/a/myapp", "/b/myapp"])
        assert.deepStrictEqual(
          dirs.dataSearchPath,
          ["/srv/ada/.myapp", "/da/myapp", "/db/myapp"],
          "without XDG_DATA_HOME the data search path still leads with the dot-dir floor"
        )
      })
    )

    it.effect(
      "preserves the order of XDG_CONFIG_DIRS: earlier entries win",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const dirs = yield* resolved({
          options: { namespace: "myapp" },
          paths: xdgPaths({ configHome: "/c" }),
          platform: "linux"
        })
        assert.deepStrictEqual(A.take(dirs.configSearchPath, 2), ["/c/myapp", "/etc/xdg/myapp"])
      })
    )
  })

  describe("ensure", () => {
    const recorded = (failOn: O.Option<string>) => ({
      made: MutableRef.make<ReadonlyArray<string>>([]),
      failOn
    })

    it.effect(
      "creates the config directory and returns it, and nothing is made before it runs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AppDirsError> {
        const recorder = recorded(O.none())
        const live = appLayer({ options: { namespace: "myapp" }, paths: plain, fileSystem: recordingFs(recorder) })
        const created = yield* AppDirs.use((appDirs) => appDirs.ensureConfig).pipe(providedBy(live))
        assert.strictEqual(created, "/srv/ada/.myapp")
        assert.deepStrictEqual(MutableRef.get(recorder.made), ["/srv/ada/.myapp"])
      })
    )

    it.effect(
      "ensure creates every resolved directory, and skips the absent runtime dir",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AppDirsError> {
        const recorder = recorded(O.none())
        const live = appLayer({
          options: { namespace: "myapp", dirs: { config: "/c", data: "/d", cache: "/ca", state: "/s" } },
          paths: plain,
          fileSystem: recordingFs(recorder)
        })
        const dirs = yield* AppDirs.use((appDirs) => appDirs.ensure).pipe(providedBy(live))
        assert.deepStrictEqual(MutableRef.get(recorder.made), ["/c", "/d", "/ca", "/s"])
        assert.strictEqual(dirs.config, "/c")
      })
    )

    it.effect(
      "ensure creates the runtime directory when there is one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AppDirsError> {
        const recorder = recorded(O.none())
        const live = appLayer({
          options: { namespace: "myapp" },
          paths: xdgPaths({ runtimeDir: "/run" }),
          fileSystem: recordingFs(recorder)
        })
        yield* AppDirs.use((appDirs) => appDirs.ensure).pipe(providedBy(live))
        assertTrue(recorder.made.pipe(MutableRef.get, A.contains("/run/myapp")))
      })
    )

    it.effect(
      "ensureRuntime is none, and creates nothing, when there is no runtime dir",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AppDirsError> {
        const recorder = recorded(O.none())
        const live = appLayer({ options: { namespace: "myapp" }, paths: plain, fileSystem: recordingFs(recorder) })
        const runtime = yield* AppDirs.use((appDirs) => appDirs.ensureRuntime).pipe(providedBy(live))
        assertNone(runtime)
        assert.deepStrictEqual(MutableRef.get(recorder.made), [])
      })
    )

    it.effect(
      "maps a mkdir failure to AppDirsError with the right kind and path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
        const live = appLayer({
          options: { namespace: "myapp", dirs: { cache: "/denied" } },
          paths: plain,
          fileSystem: O.some("/denied").pipe(recorded, recordingFs)
        })
        const error = yield* AppDirs.use((appDirs) => appDirs.ensureCache).pipe(providedBy(live), Effect.flip)
        assert.instanceOf(error, AppDirsError)
        assert.strictEqual(error.directory, "cache")
        assert.strictEqual(error.path, "/denied")
        assertTrue(PlatformError.isPlatformError(error.cause), "the mkdir failure is preserved, not stringified")
      })
    )
  })

  describe("the namespace guard", () => {
    const dies = (input: { readonly name: string; readonly namespace: string }) =>
      it.effect(
        input.name,
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const defect = yield* defectOf(build({ namespace: input.namespace }))
          assertTrue(O.exists(defect, AppDirsNamespaceError.is))
        })
      )

    dies({ name: "an empty namespace dies", namespace: "" })
    dies({ name: "a namespace with a forward slash dies", namespace: "my/app" })
    dies({ name: "a namespace with a backslash dies", namespace: "my\\app" })
    dies({ name: "a traversal namespace dies", namespace: ".." })
    dies({ name: "a current-directory namespace dies", namespace: "." })

    it.effect(
      "keeps the namespace messages and the control-character boundaries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const empty = yield* defectOf(build({ namespace: "" }))
        assertSome(
          empty.pipe(
            O.filter(AppDirsNamespaceError.is),
            O.map((error) => error.message)
          ),
          "AppDirs.layer: `namespace` must not be empty"
        )
        const component = yield* defectOf(build({ namespace: "my\\app" }))
        assertSome(
          component.pipe(
            O.filter(AppDirsNamespaceError.is),
            O.map((error) => error.message)
          ),
          'AppDirs.layer: `namespace` must be a single path component, received "my\\\\app"'
        )
        for (const namespace of [" ", ".\n", "..\n"]) {
          const appDirs = yield* build({ namespace })
          assert.strictEqual(appDirs.namespace, namespace)
        }
      })
    )

    it.effect(
      "a plain namespace builds fine",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const appDirs = yield* build({ namespace: "my-app.v2" })
        assert.strictEqual(appDirs.namespace, "my-app.v2")
        assert.strictEqual(appDirs.dirs.config, "/srv/ada/.my-app.v2")
      })
    )
  })

  describe("the override guard", () => {
    for (const kind of AppDirKind.literals) {
      it.effect(
        `a relative ${kind} override dies with AppDirsOverrideError`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const died = yield* defectOf(build({ namespace: "myapp", dirs: { [kind]: "relative/dir" } }))
          const defect = O.filter(died, AppDirsOverrideError.is)
          assertSome(
            O.map(defect, (error) => error.directory),
            kind
          )
          assertSome(
            O.map(defect, (error) => error.path),
            "relative/dir"
          )
          assertSome(
            O.map(defect, (error) => error.message),
            `AppDirs.layer: the ${kind} override must be an absolute path, received "relative/dir"`
          )
        })
      )
    }

    it.effect(
      "the first relative override in kind order is the one reported",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const defect = yield* defectOf(
          build({ namespace: "myapp", dirs: { config: "/abs", cache: "cache", state: "state" } })
        )
        assertSome(
          defect.pipe(
            O.filter(AppDirsOverrideError.is),
            O.map((error) => error.directory)
          ),
          "cache"
        )
      })
    )

    it.effect(
      "absolute overrides, POSIX or Windows, are used verbatim",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const appDirs = yield* build({
          namespace: "myapp",
          dirs: { config: "/abs/config", data: "D:\\data", runtime: "/run/rt" }
        })
        assert.strictEqual(appDirs.dirs.config, "/abs/config")
        assert.strictEqual(appDirs.dirs.data, "D:\\data")
        assertSome(appDirs.dirs.runtime, "/run/rt")
      })
    )
  })
})
