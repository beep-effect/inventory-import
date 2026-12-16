import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import type {
  InstalledPackageManager,
  PackageManagerInstallerReason
} from "@beep/github-actions/PackageManagerInstaller"
import { PackageManagerInstaller, PackageManagerInstallerError } from "@beep/github-actions/PackageManagerInstaller"
import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
import { UnknownValue } from "@beep/schema/Wire"

import { unstubbed } from "../src/internal/testDouble.ts"

const refused = PlatformError.badArgument({ module: "FileSystem", method: "fixture", description: "refused" })
const pin = (spec: string) => Result.getOrThrow(PackageManagerPin.parseResult(spec))
const jsonText = (value: unknown): string => Result.getOrThrowWith(UnknownValue.FromJson.encodeResult(value), identity)
const nativeDependencies = { "@pnpm/exe.linux-x64": "12.0.0", "@pnpm/exe.win32-x64": "12.0.0" }

it("an expected hash without a measured hash reports unverifiable integrity", () => {
  const error = PackageManagerInstallerError.make({
    reason: "IntegrityMismatch",
    manager: "pnpm",
    version: "12.0.0",
    expected: "sha512.expected",
    subject: "/archive"
  })
  assert.strictEqual(error.message, "Could not verify the integrity of pnpm@12.0.0 (/archive)")
})

/** What one installer run starts from: the staged files, the runner, and how the file system misbehaves. */
interface Fixture {
  readonly cached: boolean
  readonly env: Readonly<Record<string, string>>
  readonly files: Readonly<Record<string, string>>
  readonly manifest: unknown
  readonly mutate: (fs: FileSystem.FileSystem) => FileSystem.FileSystem
  readonly packument: unknown
  readonly spec: string
}

const fixture = (given: Partial<Fixture>): Fixture => ({
  cached: false,
  env: { RUNNER_OS: "Linux", RUNNER_ARCH: "X64" },
  files: { "bin/pnpm.cjs": "console.log('pnpm')" },
  manifest: { bin: { pnpm: "bin/pnpm.cjs" } },
  mutate: identity,
  packument: { dist: { integrity: "md5-AAAA" } },
  spec: "pnpm@12.0.0",
  ...given
})

const runtime = (options: Fixture) => {
  const fsLayer = Layer.effect(
    FileSystem.FileSystem,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory("/stage/package/bin", { recursive: true })
      yield* fs.makeDirectory("/native/package", { recursive: true })
      yield* fs.makeDirectory("/bun/bun-linux-x64", { recursive: true })
      yield* fs.makeDirectory("/bun/bun-windows-x64", { recursive: true })
      yield* fs.writeFileString("/archive", "archive")
      yield* fs.writeFileString("/native-archive", "archive")
      yield* fs.writeFileString("/packument", jsonText(options.packument))
      yield* fs.writeFileString("/stage/package/package.json", jsonText(options.manifest))
      for (const [file, contents] of R.toEntries(options.files)) {
        yield* fs.writeFileString(`/stage/package/${file}`, contents)
      }
      yield* fs.writeFileString("/native/package/pnpm", "native")
      yield* fs.writeFileString("/native/package/pnpm.exe", "native")
      yield* fs.writeFileString("/bun/bun-linux-x64/bun", "bun")
      yield* fs.writeFileString("/bun/bun-windows-x64/bun.exe", "bun")
      return options.mutate(fs)
    })
  ).pipe(Layer.provide(MemoryFileSystem.layer))
  const dependencies = Layer.mergeAll(
    fsLayer,
    Path.layer,
    Logger.layer([]),
    ActionEnvironment.layerTest(options.env),
    Layer.succeed(
      ChildProcessSpawner.ChildProcessSpawner,
      ChildProcessSpawner.make(() => unstubbed("ChildProcessSpawner")("spawn"))
    ),
    ToolInstaller.layerTest({
      find: dual(2, (_tool: string, _version: string) =>
        Effect.succeed(
          options.cached
            ? O.some(Str.startsWith("bun")(options.spec) ? "/bun/bun-linux-x64" : "/stage/package")
            : O.none()
        )
      ),
      download: dual(2, (url: string, _options: unknown) =>
        Effect.succeed(
          Str.includes("/-/exe.")(url)
            ? "/native-archive"
            : Str.endsWith(".tgz")(url) || Str.endsWith(".zip")(url)
              ? "/archive"
              : "/packument"
        )
      ),
      extractTar: dual(2, (archive: string, _options: unknown) =>
        Effect.succeed(archive === "/native-archive" ? "/native" : "/stage")
      ),
      extractZip: dual(2, (_archive: string, _options: unknown) => Effect.succeed("/bun")),
      cachePath: dual(2, (_tool: string, _version: string) => "/stage/package"),
      cacheDir: dual(3, (directory: string, _tool: string, _version: string) => Effect.succeed(directory)),
      cacheFile: dual(4, (file: string, _name: string, _tool: string, _version: string) =>
        Effect.succeed(Str.includes("bun-windows")(file) ? "/bun/bun-windows-x64" : "/bun/bun-linux-x64")
      )
    })
  )
  return Layer.merge(fsLayer, PackageManagerInstaller.layer.pipe(Layer.provide(dependencies)))
}

/** A fixture whose install must fail, with the reason it fails for and a part of the subject it names. */
interface Refusal {
  readonly name: string
  readonly fixture: Fixture
  readonly reason: PackageManagerInstallerReason
  readonly subject: string
}

const fails = (refusal: Refusal): void => {
  it.layer(runtime(refusal.fixture), { timeout: "5 seconds" })((it) => {
    it.effect(
      refusal.name,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, InstalledPackageManager, PackageManagerInstaller> {
        const installer = yield* PackageManagerInstaller
        const error = yield* Effect.flip(installer.install(pin(refusal.fixture.spec), {}))
        assert.strictEqual(error.reason, refusal.reason)
        assert.isTrue(
          O.exists(O.fromUndefinedOr(error.subject), Str.includes(refusal.subject)),
          `the subject names ${refusal.subject}`
        )
      })
    )
  })
}

/** The path of a recorded bin, which the installed record names. */
const binOf =
  (record: InstalledPackageManager) =>
  (name: string): string =>
    O.getOrThrow(R.get(record.bins, name))

const nativeManifest = { bin: { pnpm: "pnpm" }, optionalDependencies: nativeDependencies }
const nativeFiles = { pnpm: "#!native" }
fails({
  name: "missing manifest is a layout error",
  fixture: fixture({ mutate: (fs) => ({ ...fs, readFileString: () => Effect.fail(refused) }) }),
  reason: "LayoutUnexpected",
  subject: "no package.json"
})
fails({
  name: "invalid manifest JSON is a layout error",
  fixture: fixture({ mutate: (fs) => ({ ...fs, readFileString: () => Effect.succeed("{") }) }),
  reason: "LayoutUnexpected",
  subject: "unparseable package.json"
})
for (const bin of [42, {}, { pnpm: 42 }]) {
  fails({
    name: `invalid bin declaration ${jsonText(bin)}`,
    fixture: fixture({ manifest: { bin } }),
    reason: "LayoutUnexpected",
    subject: "names no bin"
  })
}
fails({
  name: "missing bin property is refused",
  fixture: fixture({ manifest: {} }),
  reason: "LayoutUnexpected",
  subject: "names no bin"
})
fails({
  name: "unreadable integrity input fails closed",
  fixture: fixture({
    spec: `pnpm@12.0.0+sha512.${Str.repeat(128)("a")}`,
    mutate: (fs) => ({ ...fs, stream: () => Stream.fail(refused) })
  }),
  reason: "IntegrityMismatch",
  subject: "/archive"
})
fails({
  name: "shim writes report the failed path",
  fixture: fixture({ mutate: (fs) => ({ ...fs, writeFileString: () => Effect.fail(refused) }) }),
  reason: "CacheFailed",
  subject: "/stage/package/.bin/pnpm"
})
fails({
  name: "shim chmod reports the failed path",
  fixture: fixture({ mutate: (fs) => ({ ...fs, chmod: () => Effect.fail(refused) }) }),
  reason: "CacheFailed",
  subject: "/stage/package/.bin/pnpm"
})
fails({
  name: "bun chmod reports the binary",
  fixture: fixture({ spec: "bun@1.0.0", mutate: (fs) => ({ ...fs, chmod: () => Effect.fail(refused) }) }),
  reason: "CacheFailed",
  subject: "/bun/bun-linux-x64/bun"
})
fails({
  name: "native manifest must name the manager bin",
  fixture: fixture({
    manifest: { bin: { pn: "pn" }, optionalDependencies: nativeDependencies },
    files: { pn: "#!alias" }
  }),
  reason: "LayoutUnexpected",
  subject: "no pnpm bin"
})
for (const packument of [{}, { dist: {} }, { dist: { integrity: 42 } }]) {
  fails({
    name: `native integrity fails closed for ${jsonText(packument)}`,
    fixture: fixture({ manifest: nativeManifest, files: nativeFiles, packument }),
    reason: "IntegrityMismatch",
    subject: "@pnpm/exe.linux-x64/12.0.0"
  })
}
fails({
  name: "unknown platform names the fallback",
  fixture: fixture({ manifest: nativeManifest, files: nativeFiles, env: { RUNNER_OS: "", RUNNER_ARCH: "riscv64" } }),
  reason: "UnsupportedPlatform",
  subject: "unknown/riscv64"
})
fails({
  name: "unknown bun platform names the fallback",
  fixture: fixture({ spec: "bun@1.0.0", env: { RUNNER_OS: "", RUNNER_ARCH: "riscv64" } }),
  reason: "UnsupportedPlatform",
  subject: "unknown/riscv64"
})
for (const given of [
  { cached: true, spec: "bun@1.0.0" },
  {
    cached: true,
    manifest: { bin: "./bin/pnpm.cjs", optionalDependencies: { unrelated: "1", "@pnpm/exe.linux-x64": 42 } }
  },
  { cached: true, manifest: { bin: { pn: "pn" }, optionalDependencies: nativeDependencies }, files: { pn: "#!alias" } },
  {
    cached: true,
    env: { RUNNER_OS: "Windows", RUNNER_ARCH: "X64" },
    manifest: { bin: { pnpm: "pnpm", extra: "extra.js" }, optionalDependencies: nativeDependencies },
    files: { pnpm: "#!native", "pnpm.exe": "native", "extra.js": "console.log('extra')" }
  }
] satisfies ReadonlyArray<Partial<Fixture>>) {
  const options = fixture(given)
  it.layer(runtime(options), { timeout: "5 seconds" })((it) => {
    it.effect(
      `cache reuse preserves manager bins ${jsonText(given)}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageManagerInstallerError | PlatformError.PlatformError,
        PackageManagerInstaller | FileSystem.FileSystem
      > {
        const installer = yield* PackageManagerInstaller
        const record = yield* installer.install(pin(options.spec), {})
        assert.strictEqual(record.source, "ToolCache")
        const fs = yield* FileSystem.FileSystem
        for (const file of R.values(record.bins)) {
          const exists1 = yield* fs.exists(file)
          assert.isTrue(exists1)
        }
        if (options.spec === "bun@1.0.0") assert.strictEqual(binOf(record)("bun"), "/bun/bun-linux-x64/bun")
        if (options.env["RUNNER_OS"] === "Windows") {
          assert.strictEqual(binOf(record)("pnpm"), "/stage/package/pnpm.exe")
          const readFileString1 = yield* fs.readFileString("/stage/package/.bin/extra.cmd")
          assert.strictEqual(readFileString1, '@echo off\r\nnode -- "/stage/package/extra.js" %*\r\n')
        }
      })
    )
  })
}

const verifiedPackument = {
  dist: {
    integrity: "sha512-sRU36Ok1DOcSWqYvA3z8E7szGJ0jPd3ewR+Oo3NRdlDSb053ZXua6gAZX/g3UdaiFCZ0yyF+PzssiRO+IXhDRA=="
  }
}
for (const runnerOs of ["Linux", "Windows"]) {
  fails({
    name: `native copy failure on ${runnerOs} identifies its destination`,
    fixture: fixture({
      env: { RUNNER_OS: runnerOs, RUNNER_ARCH: "X64" },
      manifest: nativeManifest,
      files: nativeFiles,
      packument: verifiedPackument,
      mutate: (fs) => ({ ...fs, copyFile: () => Effect.fail(refused) })
    }),
    reason: "CacheFailed",
    subject: "/stage/package/pnpm"
  })
}
fails({
  name: "native chmod failure identifies its destination",
  fixture: fixture({
    manifest: nativeManifest,
    files: nativeFiles,
    packument: verifiedPackument,
    mutate: (fs) => ({ ...fs, chmod: () => Effect.fail(refused) })
  }),
  reason: "CacheFailed",
  subject: "/stage/package/pnpm"
})
for (const runnerOs of ["Linux", "Windows"]) {
  it.layer(
    runtime(
      fixture({
        env: { RUNNER_OS: runnerOs, RUNNER_ARCH: "X64" },
        manifest: { ...nativeManifest, bin: { pnpm: "pnpm", extra: "extra.js" } },
        files: { ...nativeFiles, "extra.js": "console.log('extra')" },
        packument: verifiedPackument
      })
    ),
    { timeout: "5 seconds" }
  )((it) => {
    it.effect(
      `native overlay on ${runnerOs} retains non-native bins and tolerates absent aliases`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageManagerInstallerError | PlatformError.PlatformError,
        PackageManagerInstaller | FileSystem.FileSystem
      > {
        const installer = yield* PackageManagerInstaller
        const record = yield* installer.install(pin("pnpm@12.0.0"), {})
        const fs = yield* FileSystem.FileSystem
        const readFileString2 = yield* fs.readFileString(binOf(record)("pnpm"))
        assert.strictEqual(readFileString2, "native")
        const readFileString3 = yield* fs.readFileString(binOf(record)("extra"))
        assert.strictEqual(readFileString3, "console.log('extra')")
      })
    )
  })
}
for (const unreadable of [false, true]) {
  it.layer(
    runtime(
      fixture({
        cached: true,
        manifest: nativeManifest,
        files: { pnpm: "" },
        ...(unreadable ? { mutate: (fs: FileSystem.FileSystem) => ({ ...fs, open: () => Effect.fail(refused) }) } : {})
      })
    ),
    { timeout: "5 seconds" }
  )((it) => {
    it.effect(
      `empty or unreadable placeholder probe leaves cache layout checks authoritative: ${unreadable}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageManagerInstallerError | PlatformError.PlatformError,
        PackageManagerInstaller | FileSystem.FileSystem
      > {
        const installer = yield* PackageManagerInstaller
        const record = yield* installer.install(pin("pnpm@12.0.0"), {})
        assert.strictEqual(binOf(record)("pnpm"), "/stage/package/pnpm")
        const fs = yield* FileSystem.FileSystem
        const readFileString4 = yield* fs.readFileString("/stage/package/.bin/pnpm")
        assert.strictEqual(readFileString4, "#!/bin/sh\nexec '/stage/package/pnpm' \"$@\"\n")
      })
    )
  })
}

for (const env of [
  { RUNNER_OS: "Linux", RUNNER_ARCH: "" },
  { RUNNER_OS: "Windows", RUNNER_ARCH: "X64" }
]) {
  it.layer(runtime(fixture({ spec: "bun@1.0.0", env })), { timeout: "5 seconds" })((it) => {
    it.effect(
      `bun installs an executable for the resolved platform ${jsonText(env)}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageManagerInstallerError | PlatformError.PlatformError,
        PackageManagerInstaller | FileSystem.FileSystem
      > {
        const installer = yield* PackageManagerInstaller
        const record = yield* installer.install(pin("bun@1.0.0"), {})
        const fs = yield* FileSystem.FileSystem
        const readFileString5 = yield* fs.readFileString(binOf(record)("bun"))
        assert.strictEqual(readFileString5, "bun")
        assert.strictEqual(
          binOf(record)("bun"),
          env.RUNNER_OS === "Windows" ? "/bun/bun-windows-x64/bun.exe" : "/bun/bun-linux-x64/bun"
        )
      })
    )
  })
}

fails({
  name: "package root realpath faults remain typed",
  fixture: fixture({
    mutate: (fs) => ({
      ...fs,
      realPath: Effect.fnUntraced(function* (): Effect.fn.Return<string, PlatformError.PlatformError> {
        return yield* refused
      })
    })
  }),
  reason: "LayoutUnexpected",
  subject: "/stage/package"
})
fails({
  name: "bin realpath faults remain typed",
  fixture: fixture({
    mutate: (fs) => ({
      ...fs,
      realPath: Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError> {
        return file === "/stage/package/bin/pnpm.cjs" ? yield* refused : yield* fs.realPath(file)
      })
    })
  }),
  reason: "LayoutUnexpected",
  subject: "/stage/package/bin/pnpm.cjs"
})
fails({
  name: "dangling bin links fail before shim publication",
  fixture: fixture({
    mutate: (fs) => ({
      ...fs,
      realPath: Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError> {
        return yield* fs.realPath(file === "/stage/package/bin/pnpm.cjs" ? "/missing-bin" : file)
      }),
      readLink: Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError> {
        return file === "/stage/package/bin/pnpm.cjs" ? "/missing-bin" : yield* fs.readLink(file)
      })
    })
  }),
  reason: "LayoutUnexpected",
  subject: "/stage/package/bin/pnpm.cjs"
})
