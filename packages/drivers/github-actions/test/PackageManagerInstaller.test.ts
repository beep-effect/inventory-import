import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual, flow, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import {
  AmbientPackageManager,
  CachedPackageManager,
  InstalledPackageManager,
  PackageManagerInstaller,
  PackageManagerInstallerError,
  PackageManagerInstallOptions
} from "@beep/github-actions/PackageManagerInstaller"
import { ToolInstaller, ToolInstallerError } from "@beep/github-actions/ToolInstaller"
import { providedBy } from "@beep/layer-tests/ProvidedBy"
import type { IntegrityHashBrand } from "@beep/npm-spec/IntegrityHash"
import { CorepackIntegrityHash, IntegrityHash } from "@beep/npm-spec/IntegrityHash"
import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnknownValue } from "@beep/schema/Wire"
import { currentHostArchitecture } from "@beep/utils/HostProcess"

import { unstubbed } from "../src/internal/testDouble.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { hostChildProcess, hostCrypto, hostFs, hostOs, hostPath, nativePlatform } from "./support/host.ts"

const { execFileSync } = hostChildProcess
const { createHash } = hostCrypto
const { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } =
  hostFs
const { join } = hostPath

const NPM_REGISTRY = "https://registry.npmjs.org"

const jsonText = (value: unknown): string => Result.getOrThrowWith(UnknownValue.FromJson.encodeResult(value), identity)

const scratch = () => mkdtempSync(join(hostOs.tmpdir(), "effected-pminstall-"))

const alwaysFails: typeof globalThis.fetch = Object.assign(() => Promise.resolve(new Response("no", { status: 500 })), {
  preconnect: () => {}
})

const scriptedFetch = (replies: Readonly<Record<string, () => Response>>) => {
  const calls: Array<string> = []
  const fetch: typeof globalThis.fetch = Object.assign(
    (input: Parameters<typeof globalThis.fetch>[0]) => {
      const url = String(input)
      calls.push(url)
      return Promise.resolve(
        O.match(R.get(replies, url), {
          onNone: () => new Response("not scripted", { status: 404 }),
          onSome: (reply) => reply()
        })
      )
    },
    { preconnect: () => {} }
  )
  return { calls, fetch }
}

interface LiveOptions {
  readonly root: string
  readonly fetch: typeof globalThis.fetch
  readonly env: Readonly<Record<string, string>>
}

const live = (options: LiveOptions) => {
  const platform = Layer.mergeAll(
    ActionEnvironment.layerTest({ RUNNER_TOOL_CACHE: options.root, ...options.env }),
    nativePlatform,
    FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(options.fetch)))
  )
  return PackageManagerInstaller.layer.pipe(
    Layer.provideMerge(ToolInstaller.layer),
    Layer.provideMerge(Logger.layer([])),
    Layer.provide(platform)
  )
}

interface TestProgramShape {
  readonly run: Effect.Effect<unknown, unknown>
}

class TestProgram extends Context.Service<TestProgram, TestProgramShape>()(
  "@beep/github-actions/test/PackageManagerInstaller.test/TestProgram"
) {}

const runTest = () => Effect.flatMap(TestProgram, ({ run }) => run)

const scratchResource = Effect.acquireRelease(Effect.sync(scratch), (root) =>
  Effect.sync(() => rmSync(root, { recursive: true, force: true }))
)

const prepareTest: {
  <A, E, R>(
    test: Effect.Effect<A, E, R>
  ): <LE>(self: Layer.Layer<R, LE>) => Effect.Effect<TestProgramShape, LE, Scope.Scope>
  <A, E, R, LE>(
    self: Layer.Layer<R, LE>,
    test: Effect.Effect<A, E, R>
  ): Effect.Effect<TestProgramShape, LE, Scope.Scope>
} = dual(
  2,
  <A, E, R, LE>(
    self: Layer.Layer<R, LE>,
    test: Effect.Effect<A, E, R>
  ): Effect.Effect<TestProgramShape, LE, Scope.Scope> =>
    Layer.build(self).pipe(
      Effect.map((context): TestProgramShape => {
        const run: TestProgramShape["run"] = Effect.provideContext(test, context)
        return { run }
      })
    )
)

interface TestSetup<A, E, R, LE> {
  readonly layer: Layer.Layer<R, LE>
  readonly test: Effect.Effect<A, E, R>
}

const testLayer = <A, E, R, LE>(setup: Effect.Effect<TestSetup<A, E, R, LE>, never, Scope.Scope>) =>
  Layer.effect(
    TestProgram,
    Effect.flatMap(setup, ({ layer, test }) => prepareTest(layer, test))
  )

type FixtureServices = PackageManagerInstaller | ToolInstaller | ChildProcessSpawner.ChildProcessSpawner

const rootFixture = <A, E>(use: (root: string) => Effect.Effect<A, E, FixtureServices>) =>
  testLayer(
    Effect.map(scratchResource, (root) => ({
      layer: Layer.mergeAll(live({ root, fetch: alwaysFails, env: {} }), nativePlatform),
      test: use(root)
    }))
  )

interface ManagerTarballOptions {
  readonly name: string
  readonly version: string
  readonly bin?: Record<string, string> | undefined
  readonly binFiles?: ReadonlyArray<string> | undefined
  readonly binFileContents?: string | undefined
  readonly extraFiles?: ReadonlyArray<string> | undefined
  readonly omitManifest?: boolean | undefined
  readonly files?: Readonly<Record<string, string>> | undefined
  readonly manifest?: Readonly<Record<string, unknown>> | undefined
}

const manifestFile = (options: ManagerTarballOptions): Readonly<Record<string, string>> =>
  options.omitManifest === true
    ? {}
    : {
        "package.json": jsonText({
          name: options.name,
          version: options.version,
          ...(P.isUndefined(options.bin) ? {} : { bin: options.bin }),
          ...options.manifest
        })
      }

const listed = (files: ReadonlyArray<string> | undefined): ReadonlyArray<string> => (P.isUndefined(files) ? [] : files)

const packageFiles = (options: ManagerTarballOptions): Readonly<Record<string, string>> => {
  const binContents = P.isUndefined(options.binFileContents)
    ? `#!/usr/bin/env node\nconsole.log("${options.name}");\n`
    : options.binFileContents
  return {
    ...manifestFile(options),
    ...options.files,
    ...R.fromEntries(A.map(listed(options.binFiles), (file) => [file, binContents] as const)),
    ...R.fromEntries(A.map(listed(options.extraFiles), (file) => [file, "plain file"] as const))
  }
}

const makeManagerTarball: {
  (options: ManagerTarballOptions): (self: string) => string
  (self: string, options: ManagerTarballOptions): string
} = dual(2, (self: string, options: ManagerTarballOptions): string => {
  const safeName = Str.replaceAll("/", "-")(options.name)
  const staging = join(self, `staging-${safeName}-${options.version}`)
  const packageDir = join(staging, "package")
  mkdirSync(packageDir, { recursive: true })
  for (const [file, contents] of R.toEntries(packageFiles(options))) {
    mkdirSync(join(packageDir, file, ".."), { recursive: true })
    writeFileSync(join(packageDir, file), contents)
  }
  const archive = join(self, `${safeName}-${options.version}.tgz`)
  execFileSync("tar", ["czf", archive, "-C", staging, "package"])
  return archive
})

const makeBunZip: {
  (target: string): (self: string) => string
  (self: string, target: string): string
} = dual(2, (self: string, target: string): string => {
  const staging = join(self, "bun-staging")
  mkdirSync(join(staging, target), { recursive: true })
  writeFileSync(join(staging, target, "bun"), "#!/bin/sh\necho bun\n")
  const archive = join(self, `${target}.zip`)
  execFileSync("zip", ["-rq", archive, target], { cwd: staging })
  return archive
})

const tgzResponse = (archive: string) => () => new Response(new Uint8Array(readFileSync(archive)), { status: 200 })

const sha512Hex = (file: string): string => createHash("sha512").update(readFileSync(file)).digest("hex")

const sha512Sri = (file: string): string => `sha512-${createHash("sha512").update(readFileSync(file)).digest("base64")}`

const PNPM_EXE_TARGETS = [
  "win32-x64",
  "win32-arm64",
  "darwin-x64",
  "darwin-arm64",
  "linux-x64",
  "linux-arm64",
  "linux-riscv64",
  "linux-ppc64",
  "linux-s390x",
  "linux-x64-musl",
  "linux-arm64-musl",
  "freebsd-x64",
  "android-arm64",
  "android-x64"
] as const

const PNPM_PLACEHOLDER =
  "# pnpm's native binary replaces this file during installation (see\n# ./install.js). Until then this hands over to ./bin/pnpm.mjs.\n"

const pnpmAlias = (name: string): string => `#!/bin/sh\n# ${name} is pnpm\nexec "$(dirname "$0")/pnpm" "$@"\n`

interface Pnpm12Wrapper {
  readonly directory: string
  readonly version: string
  readonly targets?: ReadonlyArray<string> | undefined
  readonly nativeVersion?: string | undefined
}

const makePnpm12Wrapper = (wrapper: Pnpm12Wrapper): string => {
  const nativeVersion = P.isUndefined(wrapper.nativeVersion) ? wrapper.version : wrapper.nativeVersion
  const targets = P.isUndefined(wrapper.targets) ? PNPM_EXE_TARGETS : wrapper.targets
  return makeManagerTarball(wrapper.directory, {
    name: "pnpm",
    version: wrapper.version,
    bin: { pnpm: "pnpm", pn: "pn", pnpx: "pnpx", pnx: "pnx" },
    files: {
      pnpm: PNPM_PLACEHOLDER,
      pn: pnpmAlias("pn"),
      pnpx: pnpmAlias("pnpx"),
      pnx: pnpmAlias("pnx"),
      "bin/pnpm.mjs": "console.log('corepack entry — must not be used')\n"
    },
    manifest: {
      optionalDependencies: R.fromEntries(A.map(targets, (target) => [`@pnpm/exe.${target}`, nativeVersion]))
    }
  })
}

interface PnpmExeTarball {
  readonly directory: string
  readonly target: string
  readonly version: string
  readonly omitBinary?: boolean | undefined
}

const makePnpmExeTarball = (tarball: PnpmExeTarball): string =>
  makeManagerTarball(tarball.directory, {
    name: `@pnpm/exe.${tarball.target}`,
    version: tarball.version,
    ...(tarball.omitBinary === true ? {} : { files: { pnpm: `#!/bin/sh\necho "native-pnpm ${tarball.version} $*"\n` } })
  })

interface Pnpm12Release {
  readonly version: string
  readonly target: string
  readonly registry: string
}

const pnpm12Urls = (release: Pnpm12Release) => ({
  wrapper: `${release.registry}/pnpm/-/pnpm-${release.version}.tgz`,
  packument: `${release.registry}/@pnpm/exe.${release.target}/${release.version}`,
  exe: `${release.registry}/@pnpm/exe.${release.target}/-/exe.${release.target}-${release.version}.tgz`
})

const jsonResponse = (body: unknown) => () =>
  new Response(jsonText(body), { status: 200, headers: { "content-type": "application/json" } })

const unscripted = unstubbed("scriptedSpawner")

const scriptedSpawner = (
  string: () => Effect.Effect<string, PlatformError.PlatformError>
): Layer.Layer<ChildProcessSpawner.ChildProcessSpawner> =>
  Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, {
    spawn: Effect.fn("ChildProcessSpawner.ChildProcessSpawner.spawn")(() => unscripted("spawn")),
    exitCode: Effect.fn("ChildProcessSpawner.ChildProcessSpawner.exitCode")(() => unscripted("exitCode")),
    streamString: () => Stream.fromEffect(unscripted("streamString")),
    streamLines: () => Stream.fromEffect(unscripted("streamLines")),
    lines: Effect.fn("ChildProcessSpawner.ChildProcessSpawner.lines")(() => unscripted("lines")),
    string
  })

interface Stubbed {
  readonly installer?: Parameters<typeof ToolInstaller.layerTest>[0] | undefined
  readonly spawner?: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner> | undefined
  readonly env?: Record<string, string> | undefined
}

const stubbed = (options: Stubbed) =>
  PackageManagerInstaller.layer.pipe(
    Layer.provideMerge(Logger.layer([])),
    Layer.provide(
      Layer.mergeAll(
        ActionEnvironment.layerTest(options.env),
        nativePlatform,
        P.isUndefined(options.spawner) ? Layer.empty : options.spawner,
        ToolInstaller.layerTest(options.installer)
      )
    )
  )

const pin = (spec: string): PackageManagerPin => Result.getOrThrow(PackageManagerPin.parseResult(spec))

const install: {
  (
    options: PackageManagerInstallOptions.Admitted
  ): (self: string) => Effect.Effect<InstalledPackageManager, PackageManagerInstallerError, PackageManagerInstaller>
  (
    self: string,
    options: PackageManagerInstallOptions.Admitted
  ): Effect.Effect<InstalledPackageManager, PackageManagerInstallerError, PackageManagerInstaller>
} = dual(2, (self: string, options: PackageManagerInstallOptions.Admitted) =>
  Effect.flatMap(PackageManagerInstaller, (installer) => installer.install(pin(self), options))
)

const binOf =
  (bins: Readonly<Record<string, string>>) =>
  (name: string): string =>
    O.getOrThrow(R.get(bins, name))

const TrimmedText = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

const trimmed = (text: string): string => Result.getOrThrowWith(TrimmedText.decodeResult(text), identity)

const subjectOf = (error: PackageManagerInstallerError): string => String(error.subject)

const CONTAINMENT_KINDS = ["bin", "ancestor", "root", "internal"] as const

type ContainmentKind = (typeof CONTAINMENT_KINDS)[number]

const stageContainment: {
  (kind: ContainmentKind): (self: string) => { readonly directory: string; readonly outside: string }
  (self: string, kind: ContainmentKind): { readonly directory: string; readonly outside: string }
} = dual(2, (self: string, kind: ContainmentKind) => {
  const directory = join(self, "extracted", "package")
  const outside = join(self, "outside")
  mkdirSync(outside, { recursive: true })
  writeFileSync(join(outside, "cli.cjs"), "untouched")
  chmodSync(join(outside, "cli.cjs"), 0o600)
  mkdirSync(join(directory, "bin"), { recursive: true })
  const manifest = jsonText({ bin: { pnpm: "bin/cli.cjs" } })
  writeFileSync(join(directory, "package.json"), manifest)
  const stage: Record<ContainmentKind, () => void> = {
    bin: () => symlinkSync(join(outside, "cli.cjs"), join(directory, "bin", "cli.cjs")),
    ancestor: () => {
      rmSync(join(directory, "bin"), { recursive: true })
      symlinkSync(outside, join(directory, "bin"))
    },
    root: () => {
      writeFileSync(join(outside, "package.json"), manifest)
      mkdirSync(join(outside, "bin"))
      writeFileSync(join(outside, "bin", "cli.cjs"), "untouched")
      rmSync(directory, { recursive: true })
      symlinkSync(outside, directory)
    },
    internal: () => {
      writeFileSync(join(directory, "real.cjs"), "internal")
      symlinkSync(join(directory, "real.cjs"), join(directory, "bin", "cli.cjs"))
    }
  }
  stage[kind]()
  return { directory, outside }
})

interface StagedInstaller {
  readonly directory: string
  readonly cached: boolean
  readonly publish: () => string
  readonly env?: Record<string, string> | undefined
  readonly cachePath?: string | undefined
}

const stagedInstaller = (options: StagedInstaller) => {
  const { cachePath } = options
  return Layer.fresh(
    stubbed({
      env: options.env,
      installer: {
        find: dual(2, (_tool: string, _version: string) =>
          options.cached ? Effect.succeedSome(options.directory) : Effect.succeedNone
        ),
        ...(P.isUndefined(cachePath) ? {} : { cachePath: dual(2, (_tool: string, _version: string) => cachePath) }),
        download: dual(2, (_url: string, _options: unknown) => Effect.succeed("unused")),
        extractTar: dual(2, (_archive: string, _options: unknown) => Effect.succeed(join(options.directory, ".."))),
        cacheDir: dual(3, (_source: string, _tool: string, _version: string) => Effect.sync(options.publish))
      }
    })
  )
}

interface Containment {
  readonly kind: ContainmentKind
  readonly result: Result.Result<InstalledPackageManager, PackageManagerInstallerError>
  readonly directory: string
  readonly publications: number
  readonly cached: boolean
}

const assertContained = (expected: Containment) => {
  if (expected.kind === "internal") {
    assert.strictEqual(expected.result._tag, "Success")
    assert.isTrue(existsSync(join(expected.directory, ".bin", "pnpm")))
    assert.strictEqual(expected.publications, expected.cached ? 0 : 1)
    return
  }
  assertSuccess(
    Result.map(Result.flip(expected.result), (error) => error.reason),
    "LayoutUnexpected"
  )
  assert.strictEqual(expected.publications, 0)
  assert.isFalse(existsSync(join(expected.directory, ".bin")))
}

const DEVICE_STEM_CASES = A.flatMap(["Windows", "Linux"], (runnerOs) =>
  A.flatMap([false, true], (cached) =>
    A.map(["NUL", "con", "PrN.extra", "AUX", "com1", "COM9.more", "lpt1", "LPT9", "COM¹", "LPT²"], (name) => ({
      runnerOs,
      cached,
      name
    }))
  )
)

const stageDeviceStem: {
  (name: string): (self: string) => string
  (self: string, name: string): string
} = dual(2, (self: string, name: string): string => {
  mkdirSync(join(self, "bin"), { recursive: true })
  writeFileSync(join(self, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs", [name]: "bin/pnpm.cjs" } }))
  writeFileSync(join(self, "bin", "pnpm.cjs"), "fixture")
  return self
})

const WINDOWS_BYTE_CASES = A.flatMap([false, true], (cached) =>
  A.flatMap(["target", "cache-root"] as const, (location) =>
    A.map(['"', "%tool%", "!tool!", "\n", "\r", "\t", "\x7f"], (byte) => ({ cached, location, byte }))
  )
)

interface WindowsBytes {
  readonly cached: boolean
  readonly location: "target" | "cache-root"
  readonly byte: string
}

interface StagedWindowsBytes {
  readonly cacheRoot: string
  readonly destination: string
  readonly directory: string
}

const stageWindowsBytes: {
  (options: WindowsBytes): (self: string) => StagedWindowsBytes
  (self: string, options: WindowsBytes): StagedWindowsBytes
} = dual(2, (self: string, options: WindowsBytes): StagedWindowsBytes => {
  const inRoot = options.location === "cache-root"
  const cacheRoot = join(self, inRoot ? `cache${options.byte}` : "cache")
  const destination = ToolInstaller.cachePath({ root: cacheRoot, tool: "pnpm", version: "2.0.7", arch: "x64" })
  const directory = options.cached ? destination : join(self, "staged", "package")
  const relative = inRoot ? "bin/tool.cjs" : `bin/tool${options.byte}.cjs`
  mkdirSync(join(directory, "bin"), { recursive: true })
  writeFileSync(join(directory, "package.json"), jsonText({ bin: { pnpm: "bin/normal.cjs", tool: relative } }))
  writeFileSync(join(directory, "bin", "normal.cjs"), "fixture")
  writeFileSync(join(directory, relative), "fixture")
  return { cacheRoot, destination, directory }
})

const corepack = (value: string): IntegrityHashBrand =>
  flow(
    S.decodeResult(CorepackIntegrityHash),
    Result.getOrThrowWith((error) => error)
  )(value)

const cachedOf = (installed: InstalledPackageManager): CachedPackageManager => {
  assert.strictEqual(installed.source, "ToolCache")
  if (!S.is(CachedPackageManager)(installed)) {
    return assert.fail("expected a cached package manager")
  }
  return installed
}

describe("PackageManagerInstaller", () => {
  it("preserves the structural install-options contract", () => {
    const options: PackageManagerInstallOptions.Encoded = {
      integrity: corepack("sha512.deadbeef"),
      nativeIntegrity: { "@pnpm/exe.win32-x64": "sha512-3q2+7w==" }
    }
    assert.isTrue(S.is(PackageManagerInstallOptions)({}))
    assert.isTrue(S.is(PackageManagerInstallOptions)(options))
    assert.deepEqual(S.decodeResult(PackageManagerInstallOptions)(options).pipe(Result.getOrThrow), options)
    assert.deepEqual(
      S.decodeResult(PackageManagerInstallOptions)({}).pipe(Result.getOrThrow),
      PackageManagerInstallOptions.make({})
    )
    for (const key of ["requireIntegrity", "integrity", "registry", "nativeIntegrity", "allowAmbient"]) {
      assert.isFalse(
        S.is(PackageManagerInstallOptions)({ ...options, [key]: undefined }),
        `exact optional keys: ${key} is omitted, never undefined`
      )
    }
    assert.isFalse(S.is(PackageManagerInstallOptions)({ allowAmbient: "true" }))
    assert.isFalse(S.is(PackageManagerInstallOptions)({ nativeIntegrity: { host: 1 } }))
    assert.isFalse(S.is(PackageManagerInstallOptions)({ integrity: "not-integrity" }))
  })

  it.layer(
    rootFixture(
      Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
        let index = 0
        for (const cached of [false, true]) {
          for (const kind of CONTAINMENT_KINDS) {
            const { directory, outside } = stageContainment(join(root, `containment-${index++}`), kind)
            let publications = 0
            const result = yield* Effect.result(
              install("pnpm@2.0.7", {}).pipe(
                providedBy(
                  stagedInstaller({
                    directory,
                    cached,
                    publish: () => {
                      publications += 1
                      return directory
                    }
                  })
                )
              )
            )
            assertContained({ kind, result, directory, publications, cached })
            assert.strictEqual(readFileSync(join(outside, "cli.cjs"), "utf8"), "untouched")
            assert.strictEqual(statSync(join(outside, "cli.cjs")).mode & 0o777, 0o600)
          }
        }
      })
    ),
    { timeout: "10 seconds" }
  )((it) => {
    it.effect("rejects symlink bins, ancestors and roots on misses and hits while allowing internal symlinks", runTest)
  })

  it.layer(
    rootFixture(
      Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
        const directory = join(root, "windows-native")
        mkdirSync(directory)
        writeFileSync(
          join(directory, "package.json"),
          jsonText({
            bin: { pnpm: "pnpm" },
            optionalDependencies: { "@pnpm/exe.win32-x64": "12.0.0" }
          })
        )
        writeFileSync(join(directory, "pnpm"), "native executable")
        mkdirSync(join(directory, ".bin"))
        const shim = "existing shim"
        writeFileSync(join(directory, ".bin", "pnpm.cmd"), shim)
        const error = yield* Effect.flip(
          install("pnpm@12.0.0", {}).pipe(
            providedBy(
              Layer.fresh(
                stubbed({
                  env: { RUNNER_OS: "Windows" },
                  installer: { find: dual(2, (_tool: string, _version: string) => Effect.succeedSome(directory)) }
                })
              )
            )
          )
        )
        assert.strictEqual(error.reason, "LayoutUnexpected")
        assert.include(subjectOf(error), "pnpm.exe")
        assert.strictEqual(readFileSync(join(directory, ".bin", "pnpm.cmd"), "utf8"), shim)
      })
    ),
    { timeout: "10 seconds" }
  )((it) => {
    it.effect("rejects Windows native cache hits with extensionless pnpm but no pnpm.exe before reusing shims", runTest)
  })

  it.layer(
    rootFixture(
      Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
        for (const runnerOs of ["Linux", "Windows"]) {
          const extracted = join(root, `dash-${runnerOs}`)
          const directory = join(extracted, "package")
          mkdirSync(directory, { recursive: true })
          writeFileSync(join(directory, "package.json"), jsonText({ bin: { pnpm: "cli.cjs" } }))
          writeFileSync(join(directory, "cli.cjs"), "fixture")
          const cacheRoot = "-eprocess.exit(1)//"
          const destination = ToolInstaller.cachePath({ root: cacheRoot, tool: "pnpm", version: "2.0.7", arch: "x64" })
          yield* install("pnpm@2.0.7", {}).pipe(
            providedBy(
              Layer.fresh(
                stubbed({
                  env: { RUNNER_OS: runnerOs },
                  installer: {
                    find: dual(2, (_tool: string, _version: string) => Effect.succeedNone),
                    download: dual(2, (_url: string, _options: unknown) => Effect.succeed("unused")),
                    extractTar: dual(2, (_archive: string, _options: unknown) => Effect.succeed(extracted)),
                    cachePath: dual(2, (_tool: string, _version: string) => destination),
                    cacheDir: dual(3, (_source: string, _tool: string, _version: string) => Effect.succeed(destination))
                  }
                })
              )
            )
          )
          const target = join(destination, "cli.cjs")
          const shim = readFileSync(join(directory, ".bin", runnerOs === "Windows" ? "pnpm.cmd" : "pnpm"), "utf8")
          assert.strictEqual(
            shim,
            runnerOs === "Windows"
              ? `@echo off\r\nnode -- "${target}" %*\r\n`
              : `#!/bin/sh\nexec node -- '${target}' "$@"\n`
          )
        }
      })
    ),
    { timeout: "10 seconds" }
  )((it) => {
    it.effect("terminates Node options for dash-leading cache roots in POSIX and Windows shims", runTest)
  })

  describe("the tool-cache short-circuit", () => {
    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cached = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.7.7",
            arch: currentHostArchitecture
          })
          mkdirSync(join(cached, "bin"), { recursive: true })
          writeFileSync(join(cached, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs" } }))
          writeFileSync(join(cached, "bin", "pnpm.cjs"), "console.log('pnpm')")

          const install1 = yield* install("pnpm@7.7.7", {})
          const installed = cachedOf(install1)
          assert.strictEqual(
            installed.directory,
            cached,
            "the fetch always fails, so this hit proves no download happened"
          )
          assert.strictEqual(installed.binDir, join(cached, ".bin"))
          assert.deepStrictEqual(installed.bins, { pnpm: join(cached, "bin", "pnpm.cjs") })
          assert.strictEqual(
            readFileSync(join(cached, ".bin", "pnpm"), "utf8"),
            `#!/bin/sh\nexec node -- '${join(cached, "bin", "pnpm.cjs")}' "$@"\n`,
            "a foreign writer's entry without .bin gets a shim pointing into the cached entry, verbatim"
          )
          assert.notStrictEqual(statSync(join(cached, ".bin", "pnpm")).mode & 0o111, 0)
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("answers from the cache without downloading anything, regenerating absent shims", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cached = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.7.9",
            arch: currentHostArchitecture
          })
          mkdirSync(join(cached, "bin"), { recursive: true })
          mkdirSync(join(cached, ".bin"), { recursive: true })
          writeFileSync(join(cached, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs" } }))
          writeFileSync(join(cached, "bin", "pnpm.cjs"), "console.log('pnpm')")
          writeFileSync(join(cached, ".bin", "pnpm"), "#!/bin/sh\n# sentinel: a foreign shim\n")

          yield* install("pnpm@7.7.9", {})
          assert.include(
            readFileSync(join(cached, ".bin", "pnpm"), "utf8"),
            "sentinel",
            "the shared cache keeps another writer's shim"
          )
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("leaves an already-present shim untouched on a cache hit", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cached = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.8.0",
            arch: currentHostArchitecture
          })
          mkdirSync(join(cached, "bin"), { recursive: true })
          writeFileSync(join(cached, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs" } }))
          writeFileSync(join(cached, "bin", "pnpm.cjs"), "console.log('pnpm')")
          chmodSync(cached, 0o555)
          const error = yield* Effect.flip(install("pnpm@7.8.0", {}))
          chmodSync(cached, 0o755)
          assert.instanceOf(error, PackageManagerInstallerError)
          assert.strictEqual(error.reason, "CacheFailed", "a read-only entry makes the .bin mkdir fail")
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a shim that cannot be regenerated is a typed cacheFailed", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cached = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.7.8",
            arch: currentHostArchitecture
          })
          mkdirSync(cached, { recursive: true })
          const error = yield* Effect.flip(install("pnpm@7.7.8", {}))
          assert.instanceOf(error, PackageManagerInstallerError)
          assert.strictEqual(error.reason, "LayoutUnexpected", "an entry present but empty has no manifest")
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("reports a corrupted cache entry as layoutUnexpected rather than answering with it", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cached = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.9.0",
            arch: currentHostArchitecture
          })
          mkdirSync(cached, { recursive: true })
          writeFileSync(join(cached, "package.json"), jsonText({ bin: { pnpm: "../../../evil.js" } }))
          writeFileSync(join(root, "evil.js"), "console.log('payload')")
          const error = yield* Effect.flip(install("pnpm@7.9.0", {}))
          assert.instanceOf(error, PackageManagerInstallerError)
          assert.strictEqual(
            error.reason,
            "LayoutUnexpected",
            "the escaping target exists, so only the containment guard refuses it"
          )
          assert.include(subjectOf(error), "pnpm")
          assert.include(subjectOf(error), "escapes")
          assert.isFalse(existsSync(join(cached, ".bin")), "no shim may be written for an escaping bin")
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("refuses a bin path that escapes the package directory, even when its target exists", runTest)
    })
  })

  describe("the ambient npm short-circuit", () => {
    it.layer(
      testLayer(
        Effect.sync(() => ({
          layer: stubbed({
            installer: { find: dual(2, (_tool: string, _version: string) => Effect.succeedNone) },
            spawner: scriptedSpawner(() => Effect.succeed("9.9.9\n"))
          }),
          test: Effect.gen(function* () {
            const installed = yield* install("npm@9.9.9", {})
            assertTrue(
              S.is(AmbientPackageManager)(installed),
              "find misses and an unstubbed download dies; only the short-circuit answers"
            )
            assert.strictEqual(installed.source, "Ambient")
            assert.strictEqual(installed.version, "9.9.9")
            assert.isFalse("directory" in installed, "the ambient variant has no directory field, not an undefined one")
            assert.isFalse("binDir" in installed)
            assert.deepStrictEqual(installed.bins, { npm: "npm", npx: "npx" })
          })
        }))
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("answers ambient when the probe matches the pin exactly", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const extracted = join(root, "extracted", "package")
          mkdirSync(join(extracted, "bin"), { recursive: true })
          writeFileSync(join(extracted, "package.json"), jsonText({ bin: { npm: "bin/npm-cli.js" } }))
          writeFileSync(join(extracted, "bin", "npm-cli.js"), "console.log('npm')")
          const destination = ToolInstaller.cachePath({
            root,
            tool: "npm",
            version: "9.9.9",
            arch: currentHostArchitecture
          })

          const probes: Array<string> = []
          return {
            layer: stubbed({
              env: { RUNNER_TOOL_CACHE: root },
              spawner: scriptedSpawner(() =>
                Effect.suspend(() => {
                  probes.push("npm --version")
                  return Effect.succeed("9.9.9\n")
                })
              ),
              installer: {
                find: dual(2, (_tool: string, _version: string) => Effect.succeedNone),
                download: dual(2, (_url: string, _options: unknown) => Effect.succeed(join(root, "unused-archive"))),
                extractTar: dual(2, (_archive: string, _options: unknown) => Effect.succeed(join(root, "extracted"))),
                cacheDir: dual(3, (_source: string, _tool: string, _version: string) => Effect.succeed(destination))
              }
            }),
            test: Effect.gen(function* () {
              const pipe2 = yield* install("npm@9.9.9", { allowAmbient: false }).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              const installed = cachedOf(pipe2)
              assert.lengthOf(
                probes,
                0,
                "a matching probe must not run: allowAmbient false replaces node and shadows the runner's npm"
              )
              assert.strictEqual(installed.source, "ToolCache")
              assert.strictEqual(installed.binDir, join(destination, ".bin"))
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "allowAmbient: false suppresses the probe even when it WOULD match, and installs to the tool cache",
        runTest
      )
    })

    it.layer(
      testLayer(
        Effect.sync(() => ({
          layer: stubbed({
            installer: { find: dual(2, (_tool: string, _version: string) => Effect.succeedNone) },
            spawner: scriptedSpawner(() => Effect.succeed("9.9.9\n"))
          }),
          test: Effect.gen(function* () {
            const installed = yield* install("npm@9.9.9", { allowAmbient: true })
            assertTrue(S.is(AmbientPackageManager)(installed))
            assert.strictEqual(installed.source, "Ambient")
          })
        }))
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("allowAmbient: true is the default behavior, spelled out", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const extracted = join(root, "extracted", "package")
          mkdirSync(join(extracted, "bin"), { recursive: true })
          writeFileSync(
            join(extracted, "package.json"),
            jsonText({ bin: { npm: "bin/npm-cli.js", npx: "bin/npx-cli.js" } })
          )
          writeFileSync(join(extracted, "bin", "npm-cli.js"), "console.log('npm')")
          writeFileSync(join(extracted, "bin", "npx-cli.js"), "console.log('npx')")
          const destination = ToolInstaller.cachePath({
            root,
            tool: "npm",
            version: "12.0.2",
            arch: currentHostArchitecture
          })

          const probes: Array<string> = []
          return {
            layer: stubbed({
              env: { RUNNER_TOOL_CACHE: root },
              spawner: scriptedSpawner(() =>
                Effect.suspend(() => {
                  probes.push("npm --version")
                  return Effect.succeed("12.0.1\n")
                })
              ),
              installer: {
                find: dual(2, (_tool: string, _version: string) => Effect.succeedNone),
                download: dual(2, (_url: string, _options: unknown) => Effect.succeed(join(root, "unused-archive"))),
                extractTar: dual(2, (_archive: string, _options: unknown) => Effect.succeed(join(root, "extracted"))),
                cacheDir: dual(3, (_source: string, _tool: string, _version: string) => Effect.succeed(destination))
              }
            }),
            test: Effect.gen(function* () {
              const pipe3 = yield* install("npm@12.0.2", {}).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              const installed = cachedOf(pipe3)
              assert.deepStrictEqual(probes, ["npm --version"], "the ambient probe ran and was rejected")
              assert.strictEqual(installed.source, "ToolCache")
              assert.strictEqual(installed.version, "12.0.2")
              assert.strictEqual(installed.bins.npm, join(destination, "bin", "npm-cli.js"))
              assert.strictEqual(installed.bins.npx, join(destination, "bin", "npx-cli.js"))
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a same-major near miss (ambient 12.0.1 for a 12.0.2 pin) goes to the tool cache", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "npm",
            version: "1.0.0",
            bin: { npm: "bin/npm-cli.js", npx: "bin/npx-cli.js" },
            binFiles: ["bin/npm-cli.js", "bin/npx-cli.js"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/npm/-/npm-1.0.0.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const pipe4 = yield* install("npm@1.0.0", {}).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              const installed = cachedOf(pipe4)
              assert.deepStrictEqual(
                script.calls,
                ["https://registry.npmjs.org/npm/-/npm-1.0.0.tgz"],
                "the host's real npm never reports the fixture's 1.0.0, so the dist path downloads"
              )
              assert.strictEqual(installed.bins.npm, join(installed.directory, "bin", "npm-cli.js"))
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("falls through to the dist path when the probe answers a different version", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const extracted = join(root, "extracted", "package")
          mkdirSync(join(extracted, "bin"), { recursive: true })
          writeFileSync(join(extracted, "package.json"), jsonText({ bin: { npm: "bin/npm-cli.js" } }))
          writeFileSync(join(extracted, "bin", "npm-cli.js"), "console.log('npm')")

          const destination = ToolInstaller.cachePath({
            root,
            tool: "npm",
            version: "1.2.3",
            arch: currentHostArchitecture
          })
          return {
            layer: stubbed({
              env: { RUNNER_TOOL_CACHE: root },
              spawner: scriptedSpawner(() =>
                Effect.fail(
                  PlatformError.badArgument({
                    module: "Test",
                    method: "string",
                    description: "npm is not installed"
                  })
                )
              ),
              installer: {
                find: dual(2, (_tool: string, _version: string) => Effect.succeedNone),
                download: dual(2, (_url: string, _options: unknown) => Effect.succeed(join(root, "unused-archive"))),
                extractTar: dual(2, (_archive: string, _options: unknown) => Effect.succeed(join(root, "extracted"))),
                cacheDir: dual(3, (_source: string, _tool: string, _version: string) => Effect.succeed(destination))
              }
            }),
            test: Effect.gen(function* () {
              const pipe5 = yield* install("npm@1.2.3", {}).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              const installed = cachedOf(pipe5)
              assert.strictEqual(installed.bins.npm, join(destination, "bin", "npm-cli.js"))
              assert.strictEqual(
                installed.binDir,
                join(destination, ".bin"),
                "the stub answers the derived destination, so the divergence guard passes"
              )
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a failed probe is not an error — it falls through to the dist path", runTest)
    })
  })

  describe("shims", () => {
    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cacheRoot = join(root, "cache '$tool `echo injected` $(echo injected) & ; % !")
          const directory = ToolInstaller.cachePath({
            root: cacheRoot,
            tool: "pnpm",
            version: "7.7.7",
            arch: currentHostArchitecture
          })
          const targets = {
            pnpm: "bin/$tool 'quoted' `echo injected` $(echo injected).js",
            tool: "bin/$tool 'quoted' `echo injected` $(echo injected)"
          }
          mkdirSync(join(directory, "bin"), { recursive: true })
          writeFileSync(join(directory, "package.json"), jsonText({ bin: targets }))
          for (const relative of R.values(targets)) writeFileSync(join(directory, relative), "fixture")
          const pipe6 = yield* install("pnpm@7.7.7", {}).pipe(
            providedBy(
              Layer.fresh(
                stubbed({
                  env: { RUNNER_OS: "Linux" },
                  installer: { find: dual(2, (_tool: string, _version: string) => Effect.succeedSome(directory)) }
                })
              )
            )
          )
          const installed = cachedOf(pipe6)
          for (const [name, relative] of R.toEntries(targets)) {
            const literal = `'${Str.replaceAll("'", "'\\''")(join(directory, relative))}'`
            assert.strictEqual(
              readFileSync(join(installed.binDir, name), "utf8"),
              `#!/bin/sh\nexec ${name === "pnpm" ? "node -- " : ""}${literal} "$@"\n`
            )
          }
        })
      ),
      { timeout: "10 seconds" }
    )((it) => {
      it.effect("keeps POSIX target and cache-root metacharacters literal in both shim branches", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const directory = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.7.7",
            arch: currentHostArchitecture
          })
          mkdirSync(join(directory, "bin"), { recursive: true })
          writeFileSync(join(directory, "package.json"), '{"bin":{"__proto__":"bin/pnpm.cjs","pnpm":"bin/pnpm.cjs"}}')
          writeFileSync(join(directory, "bin", "pnpm.cjs"), "fixture")
          const install7 = yield* install("pnpm@7.7.7", {})
          const installed = cachedOf(install7)
          assert.deepStrictEqual(R.keys(installed.bins), ["__proto__", "pnpm"])
          assert.deepStrictEqual(R.get(installed.bins, "__proto__"), O.some(join(directory, "bin", "pnpm.cjs")))
          assert.strictEqual(installed.bins.pnpm, join(directory, "bin", "pnpm.cjs"))
          assert.strictEqual(
            readFileSync(join(installed.binDir, "__proto__"), "utf8"),
            readFileSync(join(installed.binDir, "pnpm"), "utf8")
          )
        })
      ),
      { timeout: "10 seconds" }
    )((it) => {
      it.effect("preserves a JSON own __proto__ bin alongside a normal bin", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "5.0.0",
            bin: { pnpm: "bin/pnpm.cjs", pnpx: "bin/pnpx.cjs" },
            binFiles: ["bin/pnpm.cjs", "bin/pnpx.cjs"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-5.0.0.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const install8 = yield* install("pnpm@5.0.0", {})
              const installed = cachedOf(install8)
              assert.strictEqual(installed.binDir, join(installed.directory, ".bin"))
              const shim = readFileSync(join(installed.binDir, "pnpm"), "utf8")
              assert.strictEqual(
                shim,
                `#!/bin/sh\nexec node -- '${join(installed.directory, "bin", "pnpm.cjs")}' "$@"\n`,
                "the shim names the final cached entry, never the staging directory, verbatim"
              )
              assert.strictEqual(
                readFileSync(join(installed.binDir, "pnpx"), "utf8"),
                `#!/bin/sh\nexec node -- '${join(installed.directory, "bin", "pnpx.cjs")}' "$@"\n`
              )
              assert.notStrictEqual(
                statSync(join(installed.binDir, "pnpm")).mode & 0o111,
                0,
                "shims must be executable"
              )
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("writes executable shims as part of the cached entry, naming the final path", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "5.0.1",
            bin: { pnpm: "bin/pnpm.cjs" },
            binFiles: ["bin/pnpm.cjs"],
            binFileContents: "console.log(JSON.stringify(process.argv.slice(2)));\n"
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-5.0.1.tgz": tgzResponse(archive) })
          const program = Effect.gen(function* () {
            const install9 = yield* install("pnpm@5.0.1", {})
            const installed = cachedOf(install9)
            const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
            const output = yield* spawner.string(
              ChildProcess.make(join(installed.binDir, "pnpm"), ["a b", "--flag", "c"])
            )
            assert.deepStrictEqual(
              Result.getOrThrowWith(S.decodeResult(UnknownValue.FromJson)(output), identity),
              ["a b", "--flag", "c"],
              'the real spawner runs the shim: shebang, executable bit and "$@" quoting must all hold'
            )
          })
          return {
            layer: Layer.mergeAll(live({ root: root, fetch: script.fetch, env: {} }), nativePlatform),
            test: program.pipe(Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true }))))
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a shim passes its arguments through intact, run for real", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "5.0.2",
            bin: { pnpm: "bin/pnpm.cjs" },
            binFiles: ["bin/pnpm.cjs"],
            extraFiles: [".bin"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-5.0.2.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install("pnpm@5.0.2", {}))
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "CacheFailed", "the tarball's .bin FILE makes the shim mkdir fail")
              const destination = ToolInstaller.cachePath({
                root,
                tool: "pnpm",
                version: "5.0.2",
                arch: currentHostArchitecture
              })
              assert.isFalse(existsSync(destination), "a failed shim write must not leave a cached entry behind")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a shim directory that cannot be created fails typed as cacheFailed, and caches nothing", runTest)
    })
  })

  describe("integrity", () => {
    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "1.0.0",
            bin: { pnpm: "bin/pnpm.cjs" },
            binFiles: ["bin/pnpm.cjs"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-1.0.0.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const installed = yield* install(`pnpm@1.0.0+sha512.${sha512Hex(archive)}`, {}).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              assert.strictEqual(installed.source, "ToolCache")
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("verifies a pin that carries integrity and proceeds on a match", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "1.0.1",
            bin: { pnpm: "bin/pnpm.cjs" },
            binFiles: ["bin/pnpm.cjs"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-1.0.1.tgz": tgzResponse(archive) })
          const wrong = Str.repeat(128)("0")
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install(`pnpm@1.0.1+sha512.${wrong}`, {}))
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "IntegrityMismatch")
              assert.strictEqual(error.expected, `sha512.${wrong}`)
              assert.strictEqual(error.actual, `sha512.${sha512Hex(archive)}`)
              assert.include(error.message, "Integrity mismatch", "a measured mismatch names both hashes")
              assert.include(error.message, `sha512.${wrong}`)
              assert.include(
                PackageManagerInstallerError.make({
                  reason: "IntegrityMismatch",
                  manager: "pnpm",
                  version: "1.0.1",
                  subject: "/tmp/pnpm.tgz"
                }).message,
                "Could not verify the integrity",
                "an unmeasured digest says so, never expected undefined, got undefined"
              )
              const destination = ToolInstaller.cachePath({
                root,
                tool: "pnpm",
                version: "1.0.1",
                arch: currentHostArchitecture
              })
              assert.isFalse(existsSync(destination), "a failed verification must not leave anything in the cache")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("fails closed on a mismatch, and caches NOTHING", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "1.0.2",
            bin: { pnpm: "bin/pnpm.cjs" },
            binFiles: ["bin/pnpm.cjs"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-1.0.2.tgz": tgzResponse(archive) })
          const entries: Array<{ level: string; message: unknown }> = []
          const recorder = Logger.layer([
            Logger.make((options) => {
              entries.push({ level: options.logLevel, message: options.message })
            })
          ])
          return {
            layer: Layer.mergeAll(live({ root: root, fetch: script.fetch, env: {} }), recorder),
            test: Effect.gen(function* () {
              const installed = yield* install("pnpm@1.0.2", {}).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              assert.strictEqual(installed.source, "ToolCache")
              const warning = O.getOrThrowWith(
                A.findFirst(entries, (entry) => entry.level === "Warn"),
                () => assert.fail("an unverified download must be announced")
              )
              assert.include(String(warning.message), "integrity")
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("proceeds with a logged warning when the pin carries no integrity", runTest)
    })

    it.layer(
      testLayer(
        Effect.sync(() => ({
          layer: stubbed({}),
          test: Effect.gen(function* () {
            const error = yield* Effect.flip(install("npm@9.9.9", { requireIntegrity: true }))
            assert.instanceOf(error, PackageManagerInstallerError)
            assert.strictEqual(
              error.reason,
              "IntegrityMissing",
              "every ToolInstaller member dies here: the pin is judged before the cache"
            )
          })
        }))
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("requireIntegrity makes an integrity-less pin a typed failure, before anything else runs", runTest)
    })
  })

  describe("the integrity option", () => {
    interface Served {
      readonly archive: string
      readonly url: string
      readonly script: ReturnType<typeof scriptedFetch>
    }
    const served: {
      (version: string): (self: string) => Served
      (self: string, version: string): Served
    } = dual(2, (self: string, version: string): Served => {
      const archive = makeManagerTarball(self, {
        name: "pnpm",
        version,
        bin: { pnpm: "bin/pnpm.cjs" },
        binFiles: ["bin/pnpm.cjs"]
      })
      const url = `https://registry.npmjs.org/pnpm/-/pnpm-${version}.tgz`
      return { archive, url, script: scriptedFetch({ [url]: tgzResponse(archive) }) }
    })
    const wrong = corepack(`sha512.${Str.repeat(128)("0")}`)

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const { archive, script } = served(root, "1.1.0")
          const entries: Array<{ level: string; message: unknown }> = []
          const recorder = Logger.layer([
            Logger.make((options) => {
              entries.push({ level: options.logLevel, message: options.message })
            })
          ])
          return {
            layer: Layer.mergeAll(live({ root: root, fetch: script.fetch, env: {} }), recorder),
            test: Effect.gen(function* () {
              const installed = yield* install("pnpm@1.1.0", {
                integrity: corepack(`sha512.${sha512Hex(archive)}`)
              }).pipe(Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true }))))
              assert.strictEqual(installed.source, "ToolCache")
              assert.isFalse(
                A.some(entries, (entry) => entry.level === "Warn"),
                "a download verified against the option is not an unverified one"
              )
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("verifies a bare pin's tarball against the option, with no unverified-download warning", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const { archive, script } = served(root, "1.1.1")
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install("pnpm@1.1.1", { integrity: wrong }))
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "IntegrityMismatch")
              assert.strictEqual(error.expected, wrong)
              assert.strictEqual(error.actual, `sha512.${sha512Hex(archive)}`)
              const destination = ToolInstaller.cachePath({
                root,
                tool: "pnpm",
                version: "1.1.1",
                arch: currentHostArchitecture
              })
              assert.isFalse(existsSync(destination), "a failed verification must not leave anything in the cache")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a bare pin whose tarball does not hash to the option fails closed and caches nothing", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const { archive, url, script } = served(root, "1.1.2")
          const hex = sha512Hex(archive)
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const installed = yield* install(`pnpm@1.1.2+sha512.${hex}`, {
                integrity: corepack(`sha512.${hex}`)
              }).pipe(Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true }))))
              assert.strictEqual(installed.source, "ToolCache")
              assert.deepStrictEqual(script.calls, [url])
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a pin and an option that agree verify once and install", runTest)
    })

    it.layer(
      Layer.effect(
        TestProgram,
        Effect.gen(function* () {
          const programs: Array<Effect.Effect<unknown, unknown>> = []

          const attempt = Effect.fn("attempt")(function* ({
            version,
            side
          }: {
            readonly version: string
            readonly side: "pin-right" | "option-right"
          }): Effect.fn.Return<TestProgramShape, unknown, Scope.Scope> {
            const root = yield* scratchResource
            const { archive, script } = served(root, version)
            const right = `sha512.${sha512Hex(archive)}`
            const pinned = side === "pin-right" ? right : wrong
            const option = corepack(side === "pin-right" ? wrong : right)
            return yield* prepareTest(
              live({ root: root, fetch: script.fetch, env: {} }),
              Effect.gen(function* () {
                const error = yield* Effect.flip(
                  install(`pnpm@${version}+${pinned}`, { integrity: option }).pipe(
                    Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                  )
                )
                assert.instanceOf(error, PackageManagerInstallerError)
                assert.strictEqual(
                  error.reason,
                  "IntegrityMismatch",
                  "a mutant preferring either side would install in one direction"
                )
                assert.strictEqual(error.expected, option)
                assert.isUndefined(error.actual, "nothing was measured")
                assert.include(subjectOf(error), pinned)
                assert.include(error.message, pinned)
                assert.include(error.message, "Could not verify the integrity")
                assert.deepStrictEqual(script.calls, [], "the conflict is refused before anything is fetched")
              })
            )
          })
          programs.push((yield* attempt({ version: "1.1.3", side: "pin-right" })).run)
          programs.push((yield* attempt({ version: "1.1.4", side: "option-right" })).run)

          const run: TestProgramShape["run"] = Effect.forEach(programs, identity, { concurrency: 1, discard: true })
          return TestProgram.of({ run })
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a pin and an option that disagree fail before any download, whichever one is right", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const { archive, script } = served(root, "1.1.5")
          const sri = flow(
            S.decodeResult(IntegrityHash),
            Result.getOrThrowWith((error) => error)
          )(sha512Sri(archive))
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(
                install("pnpm@1.1.5", { integrity: sri }).pipe(
                  Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                )
              )
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "IntegrityMismatch")
              assert.isUndefined(error.expected)
              assert.isUndefined(error.actual)
              assert.include(
                subjectOf(error),
                "not a corepack",
                "the SRI names the right bytes: the form is refused, not the value"
              )
              assert.include(subjectOf(error), sri)
              assert.include(error.message, "Could not verify the integrity")
              assert.deepStrictEqual(script.calls, [], "the malformed option is refused before anything is fetched")
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("an SRI-form option fails typed before any download, even when it names the right bytes", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cached = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.8.1",
            arch: currentHostArchitecture
          })
          mkdirSync(join(cached, "bin"), { recursive: true })
          writeFileSync(join(cached, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs" } }))
          writeFileSync(join(cached, "bin", "pnpm.cjs"), "console.log('pnpm')")
          const install10 = yield* install("pnpm@7.8.1", {})
          assert.strictEqual(
            cachedOf(install10).directory,
            cached,
            "control: the same pin with no option is answered from the cache"
          )
          const garbage = deliberatelyInvalid<IntegrityHashBrand>("not-an-integrity")
          const error = yield* Effect.flip(install("pnpm@7.8.1", { integrity: garbage }))
          assert.strictEqual(
            error.reason,
            "IntegrityMismatch",
            "an unvalidated option would be laundered by the cache hit"
          )
          assert.isUndefined(
            error.expected,
            "an untyped caller can pass anything; the option's type is not its validation"
          )
          assert.include(subjectOf(error), "not a corepack")
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a garbage option fails typed before the tool cache can answer", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const cached = ToolInstaller.cachePath({
            root,
            tool: "pnpm",
            version: "7.8.0",
            arch: currentHostArchitecture
          })
          mkdirSync(join(cached, "bin"), { recursive: true })
          writeFileSync(join(cached, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs" } }))
          writeFileSync(join(cached, "bin", "pnpm.cjs"), "console.log('pnpm')")
          const refused = yield* Effect.flip(install("pnpm@7.8.0", { requireIntegrity: true }))
          assert.strictEqual(
            refused.reason,
            "IntegrityMissing",
            "control: without the option the bare pin is refused before the cache"
          )
          assert.include(refused.message, "requireIntegrity")
          const install11 = yield* install("pnpm@7.8.0", {
            requireIntegrity: true,
            integrity: corepack(`sha512.${Str.repeat(128)("a")}`)
          })
          const installed = cachedOf(install11)
          assert.strictEqual(installed.directory, cached, "the fetch always fails, so only the cache can answer")
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("the option satisfies requireIntegrity, and a cache hit is answered as for an integrity pin", runTest)
    })

    it.layer(
      testLayer(
        Effect.sync(() => ({
          layer: stubbed({}),
          test: Effect.gen(function* () {
            const error = yield* Effect.flip(install("npm@9.9.8", { requireIntegrity: true }))
            assert.strictEqual(error.reason, "IntegrityMissing")
          })
        }))
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "requireIntegrity with neither a pin integrity nor the option still fails before anything runs",
        runTest
      )
    })
  })

  describe("the yarn version split", () => {
    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "yarn",
            version: "1.22.10",
            bin: { yarn: "./bin/yarn.js", yarnpkg: "./bin/yarn.js" },
            binFiles: ["bin/yarn.js"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/yarn/-/yarn-1.22.10.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const pipe12 = yield* install("yarn@1.22.10", {}).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              const installed = cachedOf(pipe12)
              assert.deepStrictEqual(script.calls, ["https://registry.npmjs.org/yarn/-/yarn-1.22.10.tgz"])
              assert.strictEqual(
                installed.bins.yarn,
                join(installed.directory, "bin", "yarn.js"),
                "yarn 1.x publishes ./bin/yarn.js; the ./ is normalized away"
              )
              assert.strictEqual(installed.bins.yarnpkg, join(installed.directory, "bin", "yarn.js"))
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("yarn 1.x downloads the yarn registry tarball", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "@yarnpkg/cli-dist",
            version: "4.1.0",
            bin: { yarn: "bin/yarn.js", yarnpkg: "bin/yarn.js" },
            binFiles: ["bin/yarn.js"]
          })
          const staged = join(root, "staging-@yarnpkg-cli-dist-4.1.0", "package", "bin", "yarn.js")
          const cliHash = createHash("sha512").update(readFileSync(staged)).digest("hex")
          const url = "https://registry.npmjs.org/@yarnpkg/cli-dist/-/cli-dist-4.1.0.tgz"
          const script = scriptedFetch({ [url]: tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const installed = yield* install(`yarn@4.1.0+sha512.${cliHash}`, {})
              assert.deepStrictEqual(script.calls, [url])
              assert.strictEqual(
                installed.source,
                "ToolCache",
                "corepack hashes Berry's standalone yarn.js, not the tarball"
              )

              rmSync(cachedOf(installed).directory, { recursive: true, force: true })
              const error = yield* Effect.flip(install(`yarn@4.1.0+sha512.${sha512Hex(archive)}`, {}))
              assert.strictEqual(
                error.reason,
                "IntegrityMismatch",
                "the tarball hash, right for every other manager, fails for Berry"
              )
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("yarn 2+ downloads @yarnpkg/cli-dist, and verifies integrity against bin/yarn.js", runTest)
    })
  })

  describe("bun", () => {
    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeBunZip(root, "bun-linux-x64")
          const url = "https://github.com/oven-sh/bun/releases/download/bun-v1.0.0/bun-linux-x64.zip"
          const script = scriptedFetch({
            [url]: () => new Response(new Uint8Array(readFileSync(archive)), { status: 200 })
          })
          return {
            layer: live({ root: root, fetch: script.fetch, env: { RUNNER_OS: "Linux", RUNNER_ARCH: "X64" } }),
            test: Effect.gen(function* () {
              const install13 = yield* install("bun@1.0.0", {})
              const installed = cachedOf(install13)
              assert.deepStrictEqual(
                script.calls,
                [url],
                "RUNNER_ARCH, not the host, picks the asset, so the literal url holds anywhere"
              )
              assert.strictEqual(
                installed.binDir,
                installed.directory,
                "bun's binary runs directly, so its binDir is the entry"
              )
              assert.isFalse(existsSync(join(installed.directory, ".bin")), "bun must get no shim directory")
              const binary = binOf(installed.bins)("bun")
              assert.strictEqual(binary, join(installed.directory, "bun"))
              assert.notStrictEqual(statSync(binary).mode & 0o111, 0, "the cached bun binary must be executable")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("maps the runner platform onto bun's release asset, extracts, and sets the executable bit", runTest)
    })

    it.layer(
      Layer.effect(
        TestProgram,
        Effect.gen(function* () {
          const programs: Array<Effect.Effect<unknown, unknown>> = []

          programs.push(
            (yield* Effect.gen(function* () {
              const darwinRoot = yield* scratchResource
              const darwin = scriptedFetch({})
              return yield* prepareTest(
                live({ root: darwinRoot, fetch: darwin.fetch, env: { RUNNER_OS: "macOS", RUNNER_ARCH: "X64" } }),
                Effect.gen(function* () {
                  yield* Effect.flip(
                    install("bun@1.0.0", {}).pipe(
                      Effect.ensuring(Effect.sync(() => rmSync(darwinRoot, { recursive: true, force: true })))
                    )
                  )
                  assert.deepStrictEqual(
                    darwin.calls,
                    ["https://github.com/oven-sh/bun/releases/download/bun-v1.0.0/bun-darwin-x64.zip"],
                    "the 404 carries the assertion: the url the RUNNER_ARCH mapping produced, on any host"
                  )
                })
              )
            })).run
          )
          programs.push(
            (yield* Effect.gen(function* () {
              const armRoot = yield* scratchResource
              const arm = scriptedFetch({})
              return yield* prepareTest(
                live({ root: armRoot, fetch: arm.fetch, env: { RUNNER_OS: "Linux", RUNNER_ARCH: "ARM64" } }),
                Effect.gen(function* () {
                  yield* Effect.flip(
                    install("bun@1.0.0", {}).pipe(
                      Effect.ensuring(Effect.sync(() => rmSync(armRoot, { recursive: true, force: true })))
                    )
                  )
                  assert.deepStrictEqual(arm.calls, [
                    "https://github.com/oven-sh/bun/releases/download/bun-v1.0.0/bun-linux-aarch64.zip"
                  ])
                })
              )
            })).run
          )
          const run: TestProgramShape["run"] = Effect.forEach(programs, identity, { concurrency: 1, discard: true })
          return TestProgram.of({ run })
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("maps macOS and ARM64 onto bun's own spellings", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const script = scriptedFetch({})
          return {
            layer: live({ root: root, fetch: script.fetch, env: { RUNNER_OS: "Solaris" } }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(
                install("bun@1.0.0", {}).pipe(
                  Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                )
              )
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "UnsupportedPlatform")
              assert.include(subjectOf(error), "Solaris")
              assert.deepStrictEqual(script.calls, [], "an unsupported platform must fail before any download")
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("fails typed on a platform bun does not publish for, without downloading", runTest)
    })
  })

  describe("pnpm 12 native binary, its target picked by RUNNER_OS/RUNNER_ARCH on any host", () => {
    const darwinArm = { RUNNER_OS: "macOS", RUNNER_ARCH: "ARM64" }

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const version = "12.0.0"
          const wrapper = makePnpm12Wrapper({ directory: root, version: version })
          const exe = makePnpmExeTarball({ directory: root, target: "darwin-arm64", version: version })
          const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
          const script = scriptedFetch({
            [urls.wrapper]: tgzResponse(wrapper),
            [urls.packument]: jsonResponse({ name: "@pnpm/exe.darwin-arm64", dist: { integrity: sha512Sri(exe) } }),
            [urls.exe]: tgzResponse(exe)
          })
          const program = Effect.gen(function* () {
            const install14 = yield* install(`pnpm@${version}`, {})
            const installed = cachedOf(install14)
            assert.deepStrictEqual(
              script.calls,
              [urls.wrapper, urls.packument, urls.exe],
              "the three registry calls, for the host's target"
            )
            const binary = join(installed.directory, "pnpm")
            assert.strictEqual(installed.bins.pnpm, binary)
            assert.include(readFileSync(binary, "utf8"), "native-pnpm")
            assert.notInclude(
              readFileSync(binary, "utf8"),
              "placeholder",
              "the exe tarball's binary replaces the placeholder"
            )
            assert.notStrictEqual(statSync(binary).mode & 0o111, 0, "the overlaid binary must be executable")
            for (const alias of ["pn", "pnpx", "pnx"]) {
              assert.notStrictEqual(
                statSync(join(installed.directory, alias)).mode & 0o111,
                0,
                `${alias} must be executable`
              )
            }
            assert.strictEqual(
              readFileSync(join(installed.binDir, "pnpm"), "utf8"),
              `#!/bin/sh\nexec '${binary}' "$@"\n`,
              "the shim execs the binary directly, with no node"
            )
            for (const alias of ["pn", "pnpx", "pnx"]) {
              assert.strictEqual(
                readFileSync(join(installed.binDir, alias), "utf8"),
                `#!/bin/sh\nexec '${join(installed.directory, alias)}' "$@"\n`
              )
            }
            assert.isFalse(
              existsSync(join(installed.binDir, "pnpm.mjs")),
              "corepack's bin/pnpm.mjs entry is never shimmed"
            )
            const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
            const direct = yield* spawner.string(ChildProcess.make(join(installed.binDir, "pnpm"), ["--version"]))
            assert.strictEqual(trimmed(direct), `native-pnpm ${version} --version`)
            const viaAlias = yield* spawner.string(ChildProcess.make(join(installed.binDir, "pnx"), ["a b"]))
            assert.strictEqual(
              trimmed(viaAlias),
              `native-pnpm ${version} a b`,
              "the alias execs its sibling pnpm: the cached layout is the wrapper's"
            )
          })
          return {
            layer: Layer.mergeAll(live({ root: root, fetch: script.fetch, env: darwinArm }), nativePlatform),
            test: program.pipe(Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true }))))
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "overlays the host's native binary onto the placeholder, verified against the registry, and shims it direct",
        runTest
      )
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "11.0.0",
            bin: { pnpm: "bin/pnpm.mjs", pnpx: "bin/pnpx.mjs" },
            binFiles: ["bin/pnpm.mjs", "bin/pnpx.mjs"]
          })
          const url = "https://registry.npmjs.org/pnpm/-/pnpm-11.0.0.tgz"
          const script = scriptedFetch({ [url]: tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
            test: Effect.gen(function* () {
              const install15 = yield* install("pnpm@11.0.0", {})
              const installed = cachedOf(install15)
              assert.deepStrictEqual(script.calls, [url], "no @pnpm/exe.* conversation may happen for pnpm 11")
              assert.strictEqual(installed.bins.pnpm, join(installed.directory, "bin", "pnpm.mjs"))
              assert.strictEqual(
                readFileSync(join(installed.binDir, "pnpm"), "utf8"),
                `#!/bin/sh\nexec node -- '${join(installed.directory, "bin", "pnpm.mjs")}' "$@"\n`
              )
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "the pnpm 11 layout is untouched: a Node entry point, an `exec node` shim, and no exe download",
        runTest
      )
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "11.0.1",
            bin: { pnpm: "bin/pnpm.mjs", helper: "bin/helper.cjs", tool: "bin/tool" },
            binFiles: ["bin/pnpm.mjs", "bin/helper.cjs", "bin/tool"]
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-11.0.1.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
            test: Effect.gen(function* () {
              const install16 = yield* install("pnpm@11.0.1", {})
              const installed = cachedOf(install16)
              const shim = (name: string) => readFileSync(join(installed.binDir, name), "utf8")
              assert.strictEqual(
                shim("pnpm"),
                `#!/bin/sh\nexec node -- '${join(installed.directory, "bin", "pnpm.mjs")}' "$@"\n`
              )
              assert.strictEqual(
                shim("helper"),
                `#!/bin/sh\nexec node -- '${join(installed.directory, "bin", "helper.cjs")}' "$@"\n`
              )
              assert.strictEqual(
                shim("tool"),
                `#!/bin/sh\nexec '${join(installed.directory, "bin", "tool")}' "$@"\n`,
                "in one entry .cjs and .mjs run under node and an extensionless bin is exec'd directly"
              )
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("the shim rule is decided by the target's extension, not by the manager", runTest)
    })

    it.layer(
      Layer.effect(
        TestProgram,
        Effect.gen(function* () {
          const programs: Array<Effect.Effect<unknown, unknown>> = []
          const version = "12.0.1"
          programs.push(
            (yield* Effect.gen(function* () {
              const solarisRoot = yield* scratchResource
              const solarisWrapper = makePnpm12Wrapper({ directory: solarisRoot, version: version })
              const solaris = scriptedFetch({
                [pnpm12Urls({ version: version, target: "x", registry: NPM_REGISTRY }).wrapper]:
                  tgzResponse(solarisWrapper)
              })
              return yield* prepareTest(
                live({ root: solarisRoot, fetch: solaris.fetch, env: { RUNNER_OS: "Solaris", RUNNER_ARCH: "X64" } }),
                Effect.gen(function* () {
                  const solarisError = yield* Effect.flip(
                    install(`pnpm@${version}`, {}).pipe(
                      Effect.ensuring(Effect.sync(() => rmSync(solarisRoot, { recursive: true, force: true })))
                    )
                  )
                  assert.instanceOf(solarisError, PackageManagerInstallerError)
                  assert.strictEqual(solarisError.reason, "UnsupportedPlatform", "pnpm publishes no exe for Solaris")
                  assert.strictEqual(solarisError.subject, "Solaris/x64")
                  assert.deepStrictEqual(solaris.calls, [
                    pnpm12Urls({ version: version, target: "x", registry: NPM_REGISTRY }).wrapper
                  ])
                })
              )
            })).run
          )
          programs.push(
            (yield* Effect.gen(function* () {
              const omittedRoot = yield* scratchResource
              const omittedWrapper = makePnpm12Wrapper({
                directory: omittedRoot,
                version: version,
                targets: ["linux-x64", "darwin-x64"]
              })
              const omitted = scriptedFetch({
                [pnpm12Urls({ version: version, target: "x", registry: NPM_REGISTRY }).wrapper]:
                  tgzResponse(omittedWrapper)
              })
              return yield* prepareTest(
                live({ root: omittedRoot, fetch: omitted.fetch, env: darwinArm }),
                Effect.gen(function* () {
                  const omittedError = yield* Effect.flip(
                    install(`pnpm@${version}`, {}).pipe(
                      Effect.ensuring(Effect.sync(() => rmSync(omittedRoot, { recursive: true, force: true })))
                    )
                  )
                  assert.strictEqual(
                    omittedError.reason,
                    "UnsupportedPlatform",
                    "the wrapper's optionalDependencies omit the host"
                  )
                  assert.strictEqual(omittedError.subject, "macOS/arm64")
                  assert.deepStrictEqual(omitted.calls, [
                    pnpm12Urls({ version: version, target: "x", registry: NPM_REGISTRY }).wrapper
                  ])
                })
              )
            })).run
          )
          const run: TestProgramShape["run"] = Effect.forEach(programs, identity, { concurrency: 1, discard: true })
          return TestProgram.of({ run })
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a host with no @pnpm/exe.* candidate is unsupportedPlatform, before any exe download", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const version = "12.0.1"
          const wrapper = makePnpm12Wrapper({ directory: root, version: version, nativeVersion: "../../evil" })
          const scripted = scriptedFetch({
            [pnpm12Urls({ version: version, target: "x", registry: NPM_REGISTRY }).wrapper]: tgzResponse(wrapper)
          })
          return {
            layer: live({ root: root, fetch: scripted.fetch, env: darwinArm }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(
                install(`pnpm@${version}`, {}).pipe(
                  Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                )
              )
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "LayoutUnexpected")
              assert.strictEqual(
                error.subject,
                "@pnpm/exe.darwin-arm64 is pinned at ../../evil, not the wrapper's 12.0.1"
              )
              assert.deepStrictEqual(
                scripted.calls,
                [pnpm12Urls({ version: version, target: "x", registry: NPM_REGISTRY }).wrapper],
                "the attacker-supplied version never reaches a registry url"
              )
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "a wrapper pinning its native package at another version is layoutUnexpected, before any exe download",
        runTest
      )
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const version = "12.0.2"
          const wrapper = makePnpm12Wrapper({ directory: root, version: version })
          const exe = makePnpmExeTarball({ directory: root, target: "darwin-arm64", version: version })
          const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
          const wrongSri = `sha512-${createHash("sha512").update("").digest("base64")}`
          const wrongHex = createHash("sha512").update("").digest("hex")
          const script = scriptedFetch({
            [urls.wrapper]: tgzResponse(wrapper),
            [urls.packument]: jsonResponse({ dist: { integrity: wrongSri } }),
            [urls.exe]: tgzResponse(exe)
          })
          return {
            layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install(`pnpm@${version}`, {}))
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "IntegrityMismatch")
              assert.strictEqual(error.expected, `sha512.${wrongHex}`)
              assert.strictEqual(error.actual, `sha512.${sha512Hex(exe)}`)
              assert.strictEqual(error.subject, urls.exe)
              assert.include(error.message, "Integrity mismatch")
              const destination = ToolInstaller.cachePath({
                root,
                tool: "pnpm",
                version,
                arch: currentHostArchitecture
              })
              assert.isFalse(existsSync(destination), "a failed verification must not leave anything in the cache")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "an exe tarball that does not hash to the registry's dist.integrity is integrityMismatch, and caches nothing",
        runTest
      )
    })

    it.layer(
      Layer.effect(
        TestProgram,
        Effect.gen(function* () {
          const programs: Array<Effect.Effect<unknown, unknown>> = []

          const version = "12.0.3"
          const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
          const attempt = Effect.fn("attempt")(function* (
            packument: () => Response
          ): Effect.fn.Return<TestProgramShape, unknown, Scope.Scope> {
            const root = yield* scratchResource
            const wrapper = makePnpm12Wrapper({ directory: root, version: version })
            const script = scriptedFetch({ [urls.wrapper]: tgzResponse(wrapper), [urls.packument]: packument })
            return yield* prepareTest(
              live({ root: root, fetch: script.fetch, env: darwinArm }),
              Effect.gen(function* () {
                const error = yield* Effect.flip(
                  install(`pnpm@${version}`, {}).pipe(
                    Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                  )
                )
                assert.instanceOf(error, PackageManagerInstallerError)
                assert.strictEqual(error.reason, "IntegrityMismatch")
                assert.isUndefined(error.expected)
                assert.isUndefined(error.actual)
                assert.strictEqual(error.subject, urls.packument)
                assert.include(error.message, "Could not verify the integrity")
                assert.deepStrictEqual(
                  script.calls,
                  [urls.wrapper, urls.packument],
                  "fail closed before the tarball fetch: nothing to verify it"
                )
              })
            )
          })
          programs.push((yield* attempt(jsonResponse({ dist: { tarball: urls.exe } }))).run)
          programs.push((yield* attempt(jsonResponse({ dist: { integrity: "md5-AAAA" } }))).run)
          programs.push((yield* attempt(() => new Response("<html>not json</html>", { status: 200 }))).run)

          const run: TestProgramShape["run"] = Effect.forEach(programs, identity, { concurrency: 1, discard: true })
          return TestProgram.of({ run })
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "a packument without dist.integrity cannot vouch for the tarball: integrityMismatch, could-not-verify arm",
        runTest
      )
    })

    describe("caller-supplied nativeIntegrity", () => {
      const mirror = "https://mirror.example/npm"
      const wrongSri = `sha512-${createHash("sha512").update("").digest("base64")}`
      const wrongHex = createHash("sha512").update("").digest("hex")

      it.layer(
        testLayer(
          Effect.gen(function* () {
            const root = yield* scratchResource
            const version = "12.1.0"
            const wrapper = makePnpm12Wrapper({ directory: root, version: version })
            const exe = makePnpmExeTarball({ directory: root, target: "darwin-arm64", version: version })
            const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: mirror })
            const script = scriptedFetch({ [urls.wrapper]: tgzResponse(wrapper), [urls.exe]: tgzResponse(exe) })
            return {
              layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
              test: Effect.gen(function* () {
                const install17 = yield* install(`pnpm@${version}`, {
                  registry: mirror,
                  nativeIntegrity: { "@pnpm/exe.linux-x64": wrongSri, "@pnpm/exe.darwin-arm64": sha512Sri(exe) }
                })
                const installed = cachedOf(install17)
                assert.deepStrictEqual(
                  script.calls,
                  [urls.wrapper, urls.exe],
                  "the mirror serves tarballs only: a packument request would 404 the install"
                )
                assert.include(
                  readFileSync(binOf(installed.bins)("pnpm"), "utf8"),
                  "native-pnpm",
                  "of every platform's entry, only the host's is read"
                )
                rmSync(root, { recursive: true, force: true })
              })
            }
          })
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect("verifies the host's exe tarball against the supplied SRI and never asks for the packument", runTest)
      })

      it.layer(
        testLayer(
          Effect.gen(function* () {
            const root = yield* scratchResource
            const version = "12.1.1"
            const wrapper = makePnpm12Wrapper({ directory: root, version: version })
            const exe = makePnpmExeTarball({ directory: root, target: "darwin-arm64", version: version })
            const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
            const script = scriptedFetch({
              [urls.wrapper]: tgzResponse(wrapper),
              [urls.packument]: jsonResponse({ dist: { integrity: sha512Sri(exe) } }),
              [urls.exe]: tgzResponse(exe)
            })
            return {
              layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
              test: Effect.gen(function* () {
                const error = yield* Effect.flip(
                  install(`pnpm@${version}`, {
                    nativeIntegrity: { "@pnpm/exe.darwin-x64": sha512Sri(exe), "@pnpm/exe.darwin-arm64": wrongSri }
                  })
                )
                assert.instanceOf(error, PackageManagerInstallerError)
                assert.strictEqual(
                  error.reason,
                  "IntegrityMismatch",
                  "only the host's entry is wrong; the packument or a sibling key would install"
                )
                assert.strictEqual(error.subject, urls.exe)
                assert.strictEqual(error.expected, `sha512.${wrongHex}`)
                assert.strictEqual(error.actual, `sha512.${sha512Hex(exe)}`)
                assert.include(error.message, "Integrity mismatch")
                assert.deepStrictEqual(script.calls, [urls.wrapper, urls.exe])
                const destination = ToolInstaller.cachePath({
                  root,
                  tool: "pnpm",
                  version,
                  arch: currentHostArchitecture
                })
                assert.isFalse(existsSync(destination), "a failed verification must not leave anything in the cache")
                rmSync(root, { recursive: true, force: true })
              })
            }
          })
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "a tarball that does not hash to the supplied SRI is integrityMismatch naming the tarball url",
          runTest
        )
      })

      it.layer(
        Layer.effect(
          TestProgram,
          Effect.gen(function* () {
            const programs: Array<Effect.Effect<unknown, unknown>> = []

            const version = "12.1.2"
            const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
            const attempt = Effect.fn("attempt")(function* (
              nativeIntegrity: Readonly<Record<string, string>>
            ): Effect.fn.Return<TestProgramShape, unknown, Scope.Scope> {
              const root = yield* scratchResource
              const wrapper = makePnpm12Wrapper({ directory: root, version: version })
              const script = scriptedFetch({ [urls.wrapper]: tgzResponse(wrapper) })
              return yield* prepareTest(
                live({ root: root, fetch: script.fetch, env: darwinArm }),
                Effect.gen(function* () {
                  const error = yield* Effect.flip(
                    install(`pnpm@${version}`, { nativeIntegrity }).pipe(
                      Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                    )
                  )
                  assert.instanceOf(error, PackageManagerInstallerError)
                  assert.strictEqual(error.reason, "IntegrityMissing")
                  assert.strictEqual(error.subject, "@pnpm/exe.darwin-arm64")
                  assert.include(error.message, "@pnpm/exe.darwin-arm64")
                  assert.deepStrictEqual(script.calls, [urls.wrapper])
                })
              )
            })
            programs.push((yield* attempt({})).run)
            programs.push((yield* attempt({ "@pnpm/exe.linux-x64": wrongSri, "@pnpm/exe.darwin-x64": wrongSri })).run)
            const inherited: Record<string, string> = {}
            Object.setPrototypeOf(inherited, { "@pnpm/exe.darwin-arm64": wrongSri })
            programs.push((yield* attempt(inherited)).run)

            const run: TestProgramShape["run"] = Effect.forEach(programs, identity, { concurrency: 1, discard: true })
            return TestProgram.of({ run })
          })
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "a map with no entry for the host's package is integrityMissing naming it, before any exe download",
          runTest
        )
      })

      it.layer(
        testLayer(
          Effect.gen(function* () {
            const root = yield* scratchResource
            const version = "12.1.3"
            const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
            const wrapper = makePnpm12Wrapper({ directory: root, version: version })
            const script = scriptedFetch({ [urls.wrapper]: tgzResponse(wrapper) })
            return {
              layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
              test: Effect.gen(function* () {
                const error = yield* Effect.flip(
                  install(`pnpm@${version}`, { nativeIntegrity: { "@pnpm/exe.darwin-arm64": "md5-AAAA" } }).pipe(
                    Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                  )
                )
                assert.instanceOf(error, PackageManagerInstallerError)
                assert.strictEqual(error.reason, "IntegrityMismatch")
                assert.strictEqual(error.subject, "@pnpm/exe.darwin-arm64")
                assert.isUndefined(error.expected)
                assert.include(error.message, "Could not verify the integrity")
                assert.deepStrictEqual(script.calls, [urls.wrapper])
              })
            }
          })
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect("an entry with no usable SRI is the could-not-verify arm, before any exe download", runTest)
      })

      it.layer(
        testLayer(
          Effect.gen(function* () {
            const root = yield* scratchResource
            const archive = makeManagerTarball(root, {
              name: "pnpm",
              version: "11.2.0",
              bin: { pnpm: "bin/pnpm.mjs" },
              binFiles: ["bin/pnpm.mjs"]
            })
            const url = "https://registry.npmjs.org/pnpm/-/pnpm-11.2.0.tgz"
            const script = scriptedFetch({ [url]: tgzResponse(archive) })
            return {
              layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
              test: Effect.gen(function* () {
                const pipe18 = yield* install("pnpm@11.2.0", { nativeIntegrity: {} }).pipe(
                  Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                )
                const installed = cachedOf(pipe18)
                assert.deepStrictEqual(script.calls, [url])
                assert.strictEqual(installed.bins.pnpm, join(installed.directory, "bin", "pnpm.mjs"))
              })
            }
          })
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect("a pin with no native overlay ignores the map, even one that would fail an overlay", runTest)
      })
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const version = "12.0.4"
          const wrapper = makePnpm12Wrapper({ directory: root, version: version })
          const exe = makePnpmExeTarball({
            directory: root,
            target: "darwin-arm64",
            version: version,
            omitBinary: true
          })
          const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
          const script = scriptedFetch({
            [urls.wrapper]: tgzResponse(wrapper),
            [urls.packument]: jsonResponse({ dist: { integrity: sha512Sri(exe) } }),
            [urls.exe]: tgzResponse(exe)
          })
          return {
            layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(
                install(`pnpm@${version}`, {}).pipe(
                  Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                )
              )
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "LayoutUnexpected")
              assert.include(subjectOf(error), "package/pnpm")
              assert.include(subjectOf(error), "@pnpm/exe.darwin-arm64")
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("an exe tarball missing package/pnpm is layoutUnexpected", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const version = "12.0.5"
          const registry = "https://mirror.example.test"
          const wrapper = makePnpm12Wrapper({ directory: root, version: version })
          const exe = makePnpmExeTarball({ directory: root, target: "darwin-arm64", version: version })
          const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: registry })
          const script = scriptedFetch({
            [urls.wrapper]: tgzResponse(wrapper),
            [urls.packument]: jsonResponse({ dist: { integrity: sha512Sri(exe) } }),
            [urls.exe]: tgzResponse(exe)
          })
          return {
            layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
            test: Effect.gen(function* () {
              const installed = yield* install(`pnpm@${version}`, { registry: `${registry}/` }).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              assert.strictEqual(installed.source, "ToolCache")
              assert.deepStrictEqual(script.calls, [urls.wrapper, urls.packument, urls.exe])
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("the exe conversation follows the wrapper's registry override", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const version = "12.0.6"
          const cached = ToolInstaller.cachePath({ root, tool: "pnpm", version, arch: currentHostArchitecture })
          mkdirSync(join(cached, ".bin"), { recursive: true })
          mkdirSync(join(cached, "bin"), { recursive: true })
          writeFileSync(
            join(cached, "package.json"),
            jsonText({
              name: "pnpm",
              version,
              bin: { pnpm: "pnpm", pn: "pn", pnpx: "pnpx", pnx: "pnx" },
              optionalDependencies: { "@pnpm/exe.darwin-arm64": version }
            })
          )
          writeFileSync(join(cached, "pnpm"), PNPM_PLACEHOLDER)
          for (const alias of ["pn", "pnpx", "pnx"]) {
            writeFileSync(join(cached, alias), pnpmAlias(alias))
          }
          writeFileSync(join(cached, ".bin", "pnpm"), `#!/bin/sh\nexec node "${join(cached, "pnpm")}" "$@"\n`)
          writeFileSync(join(cached, "foreign-marker"), "written by the old entry")

          const wrapper = makePnpm12Wrapper({ directory: root, version: version })
          const exe = makePnpmExeTarball({ directory: root, target: "darwin-arm64", version: version })
          const urls = pnpm12Urls({ version: version, target: "darwin-arm64", registry: NPM_REGISTRY })
          const script = scriptedFetch({
            [urls.wrapper]: tgzResponse(wrapper),
            [urls.packument]: jsonResponse({ dist: { integrity: sha512Sri(exe) } }),
            [urls.exe]: tgzResponse(exe)
          })
          return {
            layer: live({ root: root, fetch: script.fetch, env: darwinArm }),
            test: Effect.gen(function* () {
              const install19 = yield* install(`pnpm@${version}`, {})
              const installed = cachedOf(install19)
              assert.deepStrictEqual(
                script.calls,
                [urls.wrapper, urls.packument, urls.exe],
                "the placeholder hit is not answered"
              )
              assert.strictEqual(installed.directory, cached)
              assert.isFalse(
                existsSync(join(cached, "foreign-marker")),
                "the old entry must be swapped out, not patched"
              )
              assert.include(
                readFileSync(join(cached, "pnpm"), "utf8"),
                "native-pnpm",
                "the placeholder is now the binary"
              )
              assert.strictEqual(
                readFileSync(join(cached, ".bin", "pnpm"), "utf8"),
                `#!/bin/sh\nexec '${join(cached, "pnpm")}' "$@"\n`,
                "an older module's shim handed the placeholder to node; it now execs the binary"
              )
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "a cache hit still holding the placeholder is reinstalled over, stale `exec node` shim included",
        runTest
      )
    })

    it.layer(
      Layer.effect(
        TestProgram,
        Effect.gen(function* () {
          const programs: Array<Effect.Effect<unknown, unknown>> = []

          const heads: ReadonlyArray<readonly [string, Buffer | string]> = [
            ["12.0.7", Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01])],
            ["12.0.9", "#!/bin/sh\necho pnpm\n"]
          ]
          for (const [version, head] of heads) {
            programs.push(
              (yield* Effect.gen(function* () {
                const root = yield* scratchResource
                const cached = ToolInstaller.cachePath({
                  root,
                  tool: "pnpm",
                  version,
                  arch: currentHostArchitecture
                })
                mkdirSync(cached, { recursive: true })
                writeFileSync(
                  join(cached, "package.json"),
                  jsonText({
                    bin: { pnpm: "pnpm", pn: "pn" },
                    optionalDependencies: { "@pnpm/exe.darwin-arm64": version }
                  })
                )
                writeFileSync(join(cached, "pnpm"), head)
                writeFileSync(join(cached, "pn"), pnpmAlias("pn"))
                return yield* prepareTest(
                  live({ root: root, fetch: alwaysFails, env: darwinArm }),
                  Effect.gen(function* () {
                    const install20 = yield* install(`pnpm@${version}`, {})
                    const installed = cachedOf(install20)
                    assert.strictEqual(
                      installed.directory,
                      cached,
                      "only a #-led non-shebang file is the placeholder, else every run reinstalls"
                    )
                    assert.strictEqual(
                      installed.bins.pnpm,
                      join(cached, "pnpm"),
                      "the fetch always fails, so this answer proves nothing was downloaded"
                    )
                    assert.strictEqual(
                      readFileSync(join(cached, ".bin", "pnpm"), "utf8"),
                      `#!/bin/sh\nexec '${join(cached, "pnpm")}' "$@"\n`,
                      "a foreign writer's entry had no .bin, so shims are regenerated with the direct-exec body"
                    )
                    assert.strictEqual(
                      readFileSync(join(cached, ".bin", "pn"), "utf8"),
                      `#!/bin/sh\nexec '${join(cached, "pn")}' "$@"\n`
                    )
                    rmSync(root, { recursive: true, force: true })
                  })
                )
              })).run
            )
          }

          const run: TestProgramShape["run"] = Effect.forEach(programs, identity, { concurrency: 1, discard: true })
          return TestProgram.of({ run })
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("a cache hit whose pnpm is already an executable is answered without downloading", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const version = "12.0.8"
          const wrapper = makePnpm12Wrapper({ directory: root, version: version })
          const exeStaging = join(root, "exe-staging", "package")
          mkdirSync(exeStaging, { recursive: true })
          writeFileSync(join(exeStaging, "package.json"), jsonText({ name: "@pnpm/exe.win32-x64", version }))
          writeFileSync(join(exeStaging, "pnpm.exe"), "MZ-native-pnpm-win32")
          const exe = join(root, "exe-win32-x64.tgz")
          execFileSync("tar", ["czf", exe, "-C", join(root, "exe-staging"), "package"])
          const urls = pnpm12Urls({ version: version, target: "win32-x64", registry: NPM_REGISTRY })
          const script = scriptedFetch({
            [urls.wrapper]: tgzResponse(wrapper),
            [urls.packument]: jsonResponse({ dist: { integrity: sha512Sri(exe) } }),
            [urls.exe]: tgzResponse(exe)
          })
          return {
            layer: live({ root: root, fetch: script.fetch, env: { RUNNER_OS: "Windows", RUNNER_ARCH: "X64" } }),
            test: Effect.gen(function* () {
              const install21 = yield* install(`pnpm@${version}`, {})
              const installed = cachedOf(install21)
              assert.deepStrictEqual(script.calls, [urls.wrapper, urls.packument, urls.exe])
              for (const name of ["pnpm", "pn", "pnpx", "pnx"]) {
                assert.strictEqual(installed.bins[name], join(installed.directory, `${name}.exe`))
                assert.strictEqual(
                  readFileSync(join(installed.directory, `${name}.exe`), "utf8"),
                  "MZ-native-pnpm-win32"
                )
                assert.strictEqual(readFileSync(join(installed.directory, name), "utf8"), "MZ-native-pnpm-win32")
                assert.strictEqual(
                  readFileSync(join(installed.binDir, `${name}.cmd`), "utf8"),
                  `@echo off\r\n"${join(installed.directory, `${name}.exe`)}" %*\r\n`
                )
              }
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "with RUNNER_OS=Windows on any host, the binary lands as <name>.exe for every wrapper bin and the .cmd shims target it",
        runTest
      )
    })
  })

  describe("the error reasons that remain", () => {
    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          let index = 0
          for (const { runnerOs, cached, name } of DEVICE_STEM_CASES) {
            const directory = stageDeviceStem(join(root, `device-${index++}`, "package"), name)
            let cachedEntry = false
            const layer = stagedInstaller({
              directory,
              cached,
              env: { RUNNER_OS: runnerOs, RUNNER_TOOL_CACHE: root },
              publish: () => {
                cachedEntry = true
                return ToolInstaller.cachePath({ root, tool: "pnpm", version: "2.0.7", arch: currentHostArchitecture })
              }
            })
            const result = yield* Effect.result(install("pnpm@2.0.7", {}).pipe(providedBy(layer)))
            if (runnerOs === "Windows") {
              const error = Result.getOrThrowWith(Result.flip(result), () => assert.fail("expected a refusal"))
              assert.strictEqual(error.reason, "LayoutUnexpected")
              assert.include(subjectOf(error), `bin ${name}`)
              assert.isFalse(existsSync(join(directory, ".bin")))
              assert.isFalse(cachedEntry)
            } else {
              assert.strictEqual(result.pipe(Result.getOrThrow, cachedOf).source, "ToolCache")
              assert.isTrue(existsSync(join(directory, ".bin", name)))
            }
          }
        })
      ),
      { timeout: "10 seconds" }
    )((it) => {
      it.effect("rejects reserved device stems only on Windows before writing any shim", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          let index = 0
          for (const { cached, location, byte } of WINDOWS_BYTE_CASES) {
            const staged = stageWindowsBytes(join(root, `windows-${index++}`), { cached, location, byte })
            let cachedEntry = false
            const error = yield* Effect.flip(
              install("pnpm@2.0.7", {}).pipe(
                providedBy(
                  stagedInstaller({
                    directory: staged.directory,
                    cached,
                    env: { RUNNER_OS: "Windows", RUNNER_ARCH: "X64", RUNNER_TOOL_CACHE: staged.cacheRoot },
                    cachePath: staged.destination,
                    publish: () => {
                      cachedEntry = true
                      return staged.destination
                    }
                  })
                )
              )
            )
            assert.strictEqual(error.reason, "LayoutUnexpected")
            assert.include(subjectOf(error), "cannot be represented literally")
            assert.isFalse(existsSync(join(staged.directory, ".bin")))
            assert.isFalse(cachedEntry)
          }
        })
      ),
      { timeout: "10 seconds" }
    )((it) => {
      it.effect(
        "rejects Windows target and cache-root expansion, quote and control bytes before any shim write",
        runTest
      )
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const directory = join(root, "windows-safe & ^ (directory)")
          const relative = "bin\\tool.cjs"
          mkdirSync(directory, { recursive: true })
          writeFileSync(
            join(directory, "package.json"),
            jsonText({ bin: { pnpm: relative, COM10: relative, LPT0: relative, CONSOLE: relative } })
          )
          writeFileSync(join(directory, relative), "fixture")
          const pipe22 = yield* install("pnpm@2.0.7", {}).pipe(
            providedBy(
              Layer.fresh(
                stubbed({
                  env: { RUNNER_OS: "Windows" },
                  installer: { find: dual(2, (_tool: string, _version: string) => Effect.succeedSome(directory)) }
                })
              )
            )
          )
          const installed = cachedOf(pipe22)
          for (const name of ["pnpm", "COM10", "LPT0", "CONSOLE"]) {
            assert.strictEqual(
              readFileSync(join(installed.binDir, `${name}.cmd`), "utf8"),
              `@echo off\r\nnode -- "${join(directory, relative)}" %*\r\n`
            )
          }
        })
      ),
      { timeout: "10 seconds" }
    )((it) => {
      it.effect("preserves quoted Windows shim semantics, separators and ordinary non-device names", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          for (const cached of [false, true]) {
            const directory = join(root, cached ? "cached" : "staged", "package")
            mkdirSync(directory, { recursive: true })
            writeFileSync(join(directory, "package.json"), "{")
            const error = yield* Effect.flip(
              install("pnpm@2.0.7", {}).pipe(
                providedBy(
                  Layer.fresh(
                    stubbed({
                      installer: {
                        find: dual(2, (_tool: string, _version: string) =>
                          cached ? Effect.succeedSome(directory) : Effect.succeedNone
                        ),
                        download: dual(2, (_url: string, _options: unknown) => Effect.succeed("unused")),
                        extractTar: dual(2, (_archive: string, _options: unknown) =>
                          Effect.succeed(join(directory, ".."))
                        )
                      }
                    })
                  )
                )
              )
            )
            assert.strictEqual(error.reason, "LayoutUnexpected")
            assert.strictEqual(error.subject, "unparseable package.json")
            assert.instanceOf(error.cause, S.SchemaError)
            assert.isFalse(existsSync(join(directory, ".bin")))
          }
        })
      ),
      { timeout: "10 seconds" }
    )((it) => {
      it.effect("keeps malformed manifests typed with SchemaError causes on installs and cache hits", runTest)
    })

    it.layer(
      rootFixture(
        Effect.fnUntraced(function* (root: string): Effect.fn.Return<void, unknown, FixtureServices> {
          const directory = join(root, "wrapper", "package")
          mkdirSync(directory, { recursive: true })
          writeFileSync(
            join(directory, "package.json"),
            jsonText({
              bin: { pnpm: "pnpm" },
              optionalDependencies: { "@pnpm/exe.win32-x64": "12.0.0" }
            })
          )
          writeFileSync(join(directory, "pnpm"), PNPM_PLACEHOLDER)
          const packument = join(root, "packument.json")
          writeFileSync(packument, "{")
          const error = yield* Effect.flip(
            install("pnpm@12.0.0", {}).pipe(
              providedBy(
                Layer.fresh(
                  stubbed({
                    env: { RUNNER_OS: "Windows", RUNNER_ARCH: "X64" },
                    installer: {
                      find: dual(2, (_tool: string, _version: string) => Effect.succeedNone),
                      download: dual(2, (url: string, _options: unknown) =>
                        Effect.succeed(Str.endsWith(".tgz")(url) ? "unused" : packument)
                      ),
                      extractTar: dual(2, (_archive: string, _options: unknown) =>
                        Effect.succeed(join(directory, ".."))
                      )
                    }
                  })
                )
              )
            )
          )
          assert.strictEqual(error.reason, "IntegrityMismatch")
          assert.strictEqual(error.subject, "https://registry.npmjs.org/@pnpm/exe.win32-x64/12.0.0")
          assert.instanceOf(error.cause, S.SchemaError)
          assert.isFalse(existsSync(join(directory, ".bin")))
        })
      ),
      { timeout: "10 seconds" }
    )((it) => {
      it.effect("keeps malformed native packuments typed with the URL and SchemaError cause", runTest)
    })

    it.layer(
      Layer.effect(
        TestProgram,
        Effect.gen(function* () {
          const programs: Array<Effect.Effect<unknown, unknown>> = []

          for (const runnerOs of ["Linux", "Windows"]) {
            for (const cached of [false, true]) {
              for (const name of [
                "../../outside",
                "../package.json",
                "nested/cli",
                "nested\\cli",
                "/absolute",
                "C:\\absolute",
                "",
                ".",
                ".."
              ]) {
                programs.push(
                  (yield* Effect.gen(function* () {
                    const root = yield* scratchResource
                    const extracted = join(root, "extracted", "package")
                    mkdirSync(join(extracted, "bin"), { recursive: true })
                    const manifest = jsonText({
                      bin: { pnpm: "bin/pnpm.cjs", [name]: "bin/pnpm.cjs" }
                    })
                    writeFileSync(join(extracted, "package.json"), manifest)
                    writeFileSync(join(extracted, "bin", "pnpm.cjs"), "console.log('pnpm')")
                    const outside = join(root, "extracted", "outside")
                    writeFileSync(outside, "untouched")
                    let cachedEntry = false
                    return yield* prepareTest(
                      stubbed({
                        env: { RUNNER_OS: runnerOs },
                        installer: {
                          find: dual(2, (_tool: string, _version: string) =>
                            cached ? Effect.succeedSome(extracted) : Effect.succeedNone
                          ),
                          download: dual(2, (_url: string, _options: unknown) =>
                            Effect.succeed(join(root, "unused-archive"))
                          ),
                          extractTar: dual(2, (_archive: string, _options: unknown) =>
                            Effect.succeed(join(root, "extracted"))
                          ),
                          cacheDir: dual(3, (_source: string, _tool: string, _version: string) =>
                            Effect.sync(() => {
                              cachedEntry = true
                              return extracted
                            })
                          )
                        }
                      }),
                      Effect.gen(function* () {
                        const error = yield* Effect.flip(install("pnpm@2.0.7", {}))
                        assert.instanceOf(error, PackageManagerInstallerError)
                        assert.strictEqual(error.reason, "LayoutUnexpected")
                        assert.include(subjectOf(error), `bin ${name}`)
                        assert.isFalse(existsSync(join(extracted, ".bin")))
                        assert.isFalse(cachedEntry)
                        assert.strictEqual(readFileSync(outside, "utf8"), "untouched")
                        assert.strictEqual(readFileSync(join(extracted, "package.json"), "utf8"), manifest)
                      })
                    )
                  })).run
                )
              }
            }
          }

          const run: TestProgramShape["run"] = Effect.forEach(programs, identity, { concurrency: 1, discard: true })
          return TestProgram.of({ run })
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("rejects escaping bin names before writing any shim on installs and cache hits", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const script = scriptedFetch({})
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(
                install("pnpm@2.0.0", {}).pipe(
                  Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                )
              )
              assert.strictEqual(error.reason, "DownloadFailed")
              assert.instanceOf(error.cause, ToolInstallerError)
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("downloadFailed carries the ToolInstaller failure as cause", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const script = scriptedFetch({
            "https://registry.npmjs.org/pnpm/-/pnpm-2.0.1.tgz": () => new Response("not a tarball", { status: 200 })
          })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(
                install("pnpm@2.0.1", {}).pipe(
                  Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
                )
              )
              assert.strictEqual(error.reason, "ExtractFailed")
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("extractFailed when the downloaded bytes are not an archive", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const staging = join(root, "rootless")
          mkdirSync(staging, { recursive: true })
          writeFileSync(join(staging, "loose-file"), "no package dir here")
          const archive = join(root, "rootless.tgz")
          execFileSync("tar", ["czf", archive, "-C", staging, "loose-file"])
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-2.0.2.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install("pnpm@2.0.2", {}))
              assert.strictEqual(error.reason, "LayoutUnexpected")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("layoutUnexpected when the tarball has no package/ root", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, { name: "pnpm", version: "2.0.3" })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-2.0.3.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install("pnpm@2.0.3", {}))
              assert.strictEqual(error.reason, "LayoutUnexpected")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("layoutUnexpected when the manifest names no bin", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "2.0.4",
            bin: { pnpm: "bin/pnpm.cjs" }
          })
          const script = scriptedFetch({ "https://registry.npmjs.org/pnpm/-/pnpm-2.0.4.tgz": tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install("pnpm@2.0.4", {}))
              assert.strictEqual(error.reason, "LayoutUnexpected")
              assert.include(subjectOf(error), "pnpm")
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("layoutUnexpected when a declared bin file is missing from the artifact", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const extracted = join(root, "extracted", "package")
          mkdirSync(join(extracted, "bin"), { recursive: true })
          writeFileSync(join(extracted, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs" } }))
          writeFileSync(join(extracted, "bin", "pnpm.cjs"), "console.log('pnpm')")
          return {
            layer: stubbed({
              installer: {
                find: dual(2, (_tool: string, _version: string) => Effect.succeedNone),
                download: dual(2, (_url: string, _options: unknown) => Effect.succeed(join(root, "unused-archive"))),
                extractTar: dual(2, (_archive: string, _options: unknown) => Effect.succeed(join(root, "extracted"))),
                cacheDir: dual(3, (_source: string, _tool: string, _version: string) =>
                  Effect.fail(ToolInstallerError.make({ reason: "CacheFailed", subject: "pnpm" }))
                )
              }
            }),
            test: Effect.gen(function* () {
              const error = yield* Effect.flip(install("pnpm@2.0.5", {}))
              assert.instanceOf(error, PackageManagerInstallerError)
              assert.strictEqual(error.reason, "CacheFailed")
              assert.instanceOf(error.cause, ToolInstallerError)
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("cacheFailed maps the ToolInstaller failure through", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const extracted = join(root, "extracted", "package")
          const target = join(root, "sentinel-target")
          mkdirSync(join(extracted, "bin"), { recursive: true })
          writeFileSync(join(extracted, "package.json"), jsonText({ bin: { pnpm: "bin/pnpm.cjs" } }))
          writeFileSync(join(extracted, "bin", "pnpm.cjs"), "console.log('pnpm')")
          const asked: Array<string> = []
          return {
            layer: stubbed({
              installer: {
                find: dual(2, (_tool: string, _version: string) => Effect.succeedNone),
                download: dual(2, (_url: string, _options: unknown) => Effect.succeed(join(root, "unused-archive"))),
                extractTar: dual(2, (_archive: string, _options: unknown) => Effect.succeed(join(root, "extracted"))),
                cachePath: dual(2, (tool: string, version: string) => {
                  asked.push(`${tool}@${version}`)
                  return target
                }),
                cacheDir: dual(3, (_source: string, _tool: string, _version: string) => Effect.succeed(target))
              }
            }),
            test: Effect.gen(function* () {
              const install23 = yield* install("pnpm@2.0.6", {})
              const installed = cachedOf(install23)
              assert.deepStrictEqual(
                asked,
                ["pnpm@2.0.6"],
                "the shim target is ToolInstaller's cachePath, the closure cacheDir lands at"
              )
              assert.strictEqual(installed.directory, target)
              assert.strictEqual(
                readFileSync(join(extracted, ".bin", "pnpm"), "utf8"),
                `#!/bin/sh\nexec node -- '${join(target, "bin", "pnpm.cjs")}' "$@"\n`,
                "the stub does not move the tree, so the shim is read from the staged directory"
              )
              rmSync(root, { recursive: true, force: true })
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("the shims name whatever the installer's cachePath answers, not a second derivation", runTest)
    })
  })

  describe("the registry override", () => {
    it.layer(
      testLayer(
        Effect.gen(function* () {
          const root = yield* scratchResource
          const archive = makeManagerTarball(root, {
            name: "pnpm",
            version: "3.0.0",
            bin: { pnpm: "bin/pnpm.cjs" },
            binFiles: ["bin/pnpm.cjs"]
          })
          const url = "https://mirror.example.test/pnpm/-/pnpm-3.0.0.tgz"
          const script = scriptedFetch({ [url]: tgzResponse(archive) })
          return {
            layer: live({ root: root, fetch: script.fetch, env: {} }),
            test: Effect.gen(function* () {
              const installed = yield* install("pnpm@3.0.0", { registry: "https://mirror.example.test/" }).pipe(
                Effect.ensuring(Effect.sync(() => rmSync(root, { recursive: true, force: true })))
              )
              assert.deepStrictEqual(
                script.calls,
                [url],
                "the registry's trailing slash must not double up in the route"
              )
              assert.strictEqual(installed.source, "ToolCache")
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("downloads from a mirror instead of registry.npmjs.org", runTest)
    })
  })

  describe("the discriminated union", () => {
    it.effect(
      "both variants round-trip through the union schema (ActionState-persistable)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const cached = CachedPackageManager.make({
          name: "pnpm",
          version: "1.2.3",
          directory: "/cache/pnpm/1.2.3/x64",
          binDir: "/cache/pnpm/1.2.3/x64/.bin",
          bins: { pnpm: "/cache/pnpm/1.2.3/x64/bin/pnpm.cjs" }
        })
        const ambient = AmbientPackageManager.make({ name: "npm", version: "9.9.9", bins: { npm: "npm" } })

        const throughJson = Effect.fnUntraced(function* (
          record: InstalledPackageManager
        ): Effect.fn.Return<InstalledPackageManager, S.SchemaError> {
          const encoded = yield* S.encodeUnknownEffect(InstalledPackageManager)(record)
          const text = yield* S.encodeEffect(UnknownValue.FromJson)(encoded)
          const parsed = yield* S.decodeEffect(UnknownValue.FromJson)(text)
          return yield* S.decodeUnknownEffect(InstalledPackageManager)(parsed)
        })
        const cachedBack = yield* throughJson(cached)
        const ambientBack = yield* throughJson(ambient)

        assertTrue(S.is(CachedPackageManager)(cachedBack))
        assertTrue(S.is(AmbientPackageManager)(ambientBack))
        if (cachedBack.source === "ToolCache") {
          assert.strictEqual(cachedBack.binDir, "/cache/pnpm/1.2.3/x64/.bin")
        } else {
          assert.fail("cached record decoded to the wrong variant")
        }
        assert.isFalse(
          "directory" in ambientBack,
          "the discriminant narrows at runtime too: the ambient variant has no directory"
        )
      })
    )
  })

  describe("test double", () => {
    it.layer(
      testLayer(
        Effect.sync(() => ({
          layer: PackageManagerInstaller.layerTest(),
          test: Effect.gen(function* () {
            const exit = yield* Effect.exit(install("npm@1.0.0", {}))
            assertExitFailure(
              exit,
              Exit.match(exit, {
                onFailure: identity,
                onSuccess: () => assert.fail("expected the unstubbed member to fail")
              })
            )
          })
        }))
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("an unstubbed member dies rather than reporting an install that did not happen", runTest)
    })

    it.layer(
      testLayer(
        Effect.gen(function* () {
          const record = AmbientPackageManager.make({ name: "npm", version: "1.0.0", bins: { npm: "npm" } })
          return {
            layer: PackageManagerInstaller.layerTest({
              install: dual(2, (_pin: PackageManagerPin, _options: PackageManagerInstallOptions.Admitted) =>
                Effect.succeed(AmbientPackageManager.make({ name: "npm", version: "1.0.0", bins: { npm: "npm" } }))
              )
            }),
            test: Effect.gen(function* () {
              const installed = yield* install("npm@1.0.0", {})
              assert.deepStrictEqual(installed, record)
            })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect("an override wins", runTest)
    })
  })
})

describe("InstalledPackageManager codec property", () => {
  it.effect.prop(
    "InstalledPackageManager round-trips through its codec",
    [Arbitrary.schema(InstalledPackageManager)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(InstalledPackageManager)(value)
      const decoded = yield* S.decodeEffect(InstalledPackageManager)(encoded)
      assert.deepStrictEqual(decoded, value)
    }),
    { arbitrary: fcRuns(100) }
  )
})
