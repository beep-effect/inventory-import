/**
 * The pffexport engine runs a bash stand-in for the pffexport program, publishes its output under the export root, assembles EML
 * artifacts and JSONL records, and maps every process, sandbox, quota and filesystem failure to an operation error.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, vi } from "@effect/vitest"
import { assertFalse, assertSome, assertSuccess, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as Base64 from "effect/encoding/Base64"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import type { TestContext } from "vitest"

import {
  ArtifactId,
  ArtifactLocator,
  ContentDigest,
  OperationId,
  SourceArtifact
} from "@beep/file-processing/Artifact/Artifact"
import type { ArchiveExportResult } from "@beep/file-processing/Extraction/Extraction"
import { ExportArchiveOperation, ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import { PosInt } from "@beep/file-processing/PosInt/PosInt"
import { StrategyPreference } from "@beep/file-processing/Strategy/Strategy"
import { PFFEXPORT_MESSAGES_SUFFIX, PffexportMessageRecord } from "@beep/libpff/LibpffMessages"
import { PffexportEngineConfig, makePffexportFileProcessingEngine } from "@beep/libpff/LibpffPffexport"
import { PosixPath } from "@beep/schema/PosixPath"

import { fcRuns } from "./support/fcRuns.ts"

const TestServices = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)

/** What one case of a table-driven test can fail with: the fixture's writes and decodes, or an export that succeeded. */
type CaseFailure = PlatformError.PlatformError | S.SchemaError | ArchiveExportResult

type TestRequirements =
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope

const decodePffexportEngineConfig = S.decodeUnknownEffect(PffexportEngineConfig)
const decodePosixPath = S.decodeEffect(PosixPath)
const decodeMessageRecord = S.decodeUnknownEffect(S.fromJsonString(PffexportMessageRecord))
const isPosixPath = S.is(PosixPath)
const fixtureDigestHex = "166df44db090f14dbb3ec7730fc17e78c170477163a6c913e5485d075c4b92d0"

const stubVersionBanner = 'if [ "$1" = "-V" ]; then printf "pffexport 20260608\\n\\nCopyright (C) test\\n"; exit 0; fi'

const stubPffexport = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
mode="items"
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  if [ "$prev" = "-m" ]; then mode="$arg"; fi
  prev="$arg"
done
source="\${@: -1}"
[ -f "$source" ] || exit 2
case "$mode" in
  recovered) bases="$target.orphans $target.recovered" ;;
  all) bases="$target.export $target.orphans $target.recovered" ;;
  *) bases="$target.export" ;;
esac
for base in $bases; do [ -e "$base" ] && exit 1; done
for base in $bases; do
  inbox="$base/Top of Personal Folders/Inbox/Message00001"
  sent="$base/Top of Personal Folders/Sent Items/Message00001"
  mkdir -p "$inbox/Attachments" "$sent"
  printf 'Subject:\\tQuarterly report\\nSender name:\\tAda Lovelace\\nSender email address:\\tada@example.com\\nClient submit time:\\tJan 02, 2026 03:04:05.000000000 UTC\\n' > "$inbox/OutlookHeaders.txt"
  printf 'From: Ada Lovelace <ada@example.com>\\r\\nTo: grace@example.com\\r\\nSubject: Quarterly report\\r\\nMIME-Version: 1.0\\r\\nContent-Type: multipart/mixed;\\r\\n\\tboundary="orig-boundary"\\r\\nContent-Transfer-Encoding: 7bit\\r\\n\\r\\n' > "$inbox/InternetHeaders.txt"
  printf 'hello body' > "$inbox/Message.txt"
  printf 'pdfbytes' > "$inbox/Attachments/report.pdf"
  printf 'Subject:\\tRe: hello\\nSender name:\\tGrace Hopper\\nSender email address:\\tgrace@example.com\\n' > "$sent/OutlookHeaders.txt"
  printf 'sent body' > "$sent/Message.txt"
done
exit 0
`

const backslashNameStub = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  prev="$arg"
done
item="$target.export/folder\\\\part/Message00001"
mkdir -p "$item/Attachments"
printf 'Subject: synthetic\\n' > "$item/OutlookHeaders.txt"
printf 'synthetic body' > "$item/Message.txt"
printf 'original' > "$item/Attachments/a\\\\b.pdf"
exit 0
`

const backslashCollisionStub = Str.replace(
  "printf 'original'",
  `printf 'preserved' > "$item/Attachments/a%5Cb.pdf"
printf 'original'`
)(backslashNameStub)

const unevenBudgetStub = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  prev="$arg"
done
inbox="$target.export/Top of Personal Folders/Inbox"
large="$inbox/Message00001"
small="$inbox/Message00002"
mkdir -p "$large" "$small"
printf 'Subject:\tlarge\n' > "$large/OutlookHeaders.txt"
printf 'Subject:\tsmall\n' > "$small/OutlookHeaders.txt"
printf 'x%.0s' {1..2048} > "$large/Message.txt"
printf 'ok' > "$small/Message.txt"
exit 0
`

const overlongHtmlBodyLineStub = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  prev="$arg"
done
item="$target.export/Top of Personal Folders/Inbox/Message00001"
mkdir -p "$item"
printf 'Subject:\\toverlong body\\n' > "$item/OutlookHeaders.txt"
long=$(printf 'x%.0s' $(seq 1 1200))
printf '<p>%s</p>' "$long" > "$item/Message.html"
exit 0
`

const engineOwnedMessageEmlStub = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  prev="$arg"
done
item="$target.export/Top of Personal Folders/Inbox/Message00001"
mkdir -p "$item"
printf 'Subject:\\tcollision\\n' > "$item/OutlookHeaders.txt"
printf 'body text' > "$item/Message.txt"
printf 'engine-owned eml bytes' > "$item/Message.eml"
exit 0
`

const segfaultAfterVersionProbeStub = `#!/usr/bin/env bash
${stubVersionBanner}
kill -SEGV $$
`

/** Waits, without a clock, until the stub has written a file: the fiber yields between two looks. */
const awaitFile = Effect.fnUntraced(function* (
  file: string
): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  let written = yield* fs.exists(file)
  while (!written) {
    yield* Effect.yieldNow
    written = yield* fs.exists(file)
  }
})

// Keep both ends open so the read blocks until TERM, even when the runner pauses after seeing ready.
// Bash can handle TERM in its own read immediately. A foreground sleep delays the trap until sleep exits.
const blockedStub = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  prev="$arg"
done
mkfifo "$target.wait" || exit 1
exec 3<> "$target.wait"
trap 'printf terminated > "$target.cancelled"; exit 143' TERM
printf ready > "$target.ready"
read -r -t 30 <&3
printf 'late write' > "$target.late"
`

const symlinkOutputStub = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  prev="$arg"
done
mkdir -p "$target.export"
ln -s /etc/passwd "$target.export/escaped"
exit 0
`

const failingStub = `#!/usr/bin/env bash
exit 2
`

const emptyOutputStub = `#!/usr/bin/env bash
${stubVersionBanner}
exit 0
`

const headersOnlyStub = `#!/usr/bin/env bash
${stubVersionBanner}
target=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-t" ]; then target="$arg"; fi
  prev="$arg"
done
item="$target.export/Top of Personal Folders/Inbox/Message00001"
mkdir -p "$item"
printf 'Subject:\theaders only\n' > "$item/OutlookHeaders.txt"
exit 0
`

const corruptFailingStub = `#!/usr/bin/env bash
${stubVersionBanner}
printf 'input archive is corrupt\n' >&2
exit 2
`

const bwrapStub = `#!/usr/bin/env bash
set -eu
mount_hosts=()
mount_targets=()
required_bind="$(dirname "$0")/interpreter"
required_bind_seen=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --ro-bind|--bind)
      [ "$1" != "--ro-bind" ] || [ "$2" != "/" ] || [ "$3" != "/" ] || exit 98
      mount_hosts+=("$2")
      mount_targets+=("$3")
      if [ "$1" = "--ro-bind" ] && [ "$2" = "$required_bind" ] && [ "$3" = "$required_bind" ]; then
        required_bind_seen=1
      fi
      shift 3
      ;;
    --)
      shift
      break
      ;;
    *)
      shift
      ;;
  esac
done
[ ! -d "$required_bind" ] || [ "$required_bind_seen" -eq 1 ] || exit 97
command="$1"
shift
mapped_command="$command"
for index in "\${!mount_targets[@]}"; do
  target="\${mount_targets[$index]}"
  host="\${mount_hosts[$index]}"
  if [ "$command" = "$target" ]; then mapped_command="$host"; fi
done
mapped=()
for argument in "$@"; do
  mapped_argument="$argument"
  for index in "\${!mount_targets[@]}"; do
    target="\${mount_targets[$index]}"
    host="\${mount_hosts[$index]}"
    if [ "$argument" = "$target" ]; then
      mapped_argument="$host"
    elif [[ "$argument" = "$target/"* ]]; then
      mapped_argument="$host\${argument#$target}"
    fi
  done
  mapped+=("$mapped_argument")
done
exec "$mapped_command" "\${mapped[@]}"
`

const passThroughSystemdRunStub = `#!/usr/bin/env bash
set -eu
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--" ]; then shift; break; fi
  shift
done
exec "$@"
`

const makeMissingBinaryEngine = (exportRoot: string) =>
  makePffexportFileProcessingEngine(
    PffexportEngineConfig.make({ exportRoot, pffexportPath: "/nonexistent/pffexport-missing" })
  )

const fixture = Effect.fnUntraced(function* (
  stubScript: string
): Effect.fn.Return<
  { readonly exportRoot: string; readonly operation: ExportArchiveOperation; readonly stubPath: string },
  PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const dir = yield* fs.makeTempDirectoryScoped({ prefix: "libpff-pffexport-test-" })
  const stubPath = path.join(dir, "pffexport-stub")
  yield* fs.writeFileString(stubPath, stubScript)
  yield* fs.chmod(stubPath, 0o755)
  const sourcePath = path.join(dir, "mailbox.pst")
  const sourceBytes = new TextEncoder().encode("not a real pst")
  yield* fs.writeFile(sourcePath, sourceBytes)

  const artifactId = yield* S.decodeEffect(ArtifactId)(`artifact:${fixtureDigestHex}`)
  const digest = yield* S.decodeEffect(ContentDigest)(`sha256:${fixtureDigestHex}`)
  const operationId = yield* S.decodeEffect(OperationId)(`operation:${fixtureDigestHex}`)
  const locatorValue = yield* decodePosixPath(sourcePath)
  const relativePath = yield* decodePosixPath("mailbox.pst")

  const operation = ExportArchiveOperation.make({
    format: "Pst",
    operationId,
    operationKind: "ExportArchive",
    preference: StrategyPreference.make({ engine: "Libpff" }),
    source: SourceArtifact.make({
      bytes: sourceBytes,
      digest,
      extension: "pst",
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "File", value: locatorValue }),
      name: "mailbox.pst",
      relativePath,
      sizeBytes: S.Natural.make(sourceBytes.length)
    })
  })

  return { exportRoot: path.join(dir, "out"), operation, stubPath }
})

const writeExecutable = Effect.fnUntraced(function* (file: {
  readonly contents: string
  readonly path: string
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs.writeFileString(file.path, file.contents)
  yield* fs.chmod(file.path, 0o755)
})

const readExported = Effect.fnUntraced(function* (exported: {
  readonly exportRoot: string
  readonly relativePath: string
}): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* fs.readFileString(path.join(exported.exportRoot, exported.relativePath))
})

const messagesJsonlName = (operation: ExportArchiveOperation): string =>
  `${operation.source.id}${PFFEXPORT_MESSAGES_SUFFIX}`

const inboxEmlPath = (operation: ExportArchiveOperation): string =>
  `${operation.source.id}.export/Top of Personal Folders/Inbox/Message00001/Message.eml`

const readMessageRecords = Effect.fnUntraced(function* (exported: {
  readonly exportRoot: string
  readonly operation: ExportArchiveOperation
}): Effect.fn.Return<
  ReadonlyArray<PffexportMessageRecord>,
  PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path
> {
  const jsonl = yield* readExported({
    exportRoot: exported.exportRoot,
    relativePath: messagesJsonlName(exported.operation)
  })
  return yield* Effect.forEach(A.filter(Str.split(jsonl, "\n"), Str.isNonEmpty), (line) => decodeMessageRecord(line), {
    concurrency: 1
  })
})

const withoutSourceBytes = (operation: ExportArchiveOperation): ExportArchiveOperation =>
  ExportArchiveOperation.make(
    Struct.assign(operation, { source: SourceArtifact.make(Struct.omit(operation.source, ["bytes"])) })
  )

const relativePathEndsWith = (suffix: string) => (child: { readonly relativePath: string }) =>
  pipe(child.relativePath, Str.endsWith(suffix))

const relativePathIncludes = (fragment: string) => (child: { readonly relativePath: string }) =>
  pipe(child.relativePath, Str.includes(fragment))

const FailurePoints = [
  "makeDirectory",
  "exists",
  "readDirectory",
  "realPath",
  "stat",
  "readFileString",
  "readFile",
  "writeFile",
  "writeMessagesJsonl",
  "sourceSnapshot"
] as const

type FailurePoint = (typeof FailurePoints)[number]

const writeFailureSuffixes: ReadonlyArray<readonly [FailurePoint, string]> = [
  ["writeFile", "Message.eml"],
  ["writeMessagesJsonl", PFFEXPORT_MESSAGES_SUFFIX],
  ["sourceSnapshot", "source.pst"]
]

const failingFileSystemAt = Effect.fnUntraced(function* (injection: {
  readonly exportRoot: string
  readonly failurePoint: FailurePoint
}): Effect.fn.Return<FileSystem.FileSystem, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { exportRoot, failurePoint } = injection
  const injectedFailure = fs.stat(path.join(path.dirname(exportRoot), "missing-for-injected-failure"))

  const exists: FileSystem.FileSystem["exists"] = (candidate) =>
    failurePoint === "exists" && pipe(candidate, Str.endsWith(".export"))
      ? injectedFailure.pipe(Effect.as(false))
      : fs.exists(candidate)
  const makeDirectory: FileSystem.FileSystem["makeDirectory"] = (candidate, options) =>
    failurePoint === "makeDirectory" && candidate === exportRoot
      ? injectedFailure.pipe(Effect.asVoid)
      : fs.makeDirectory(candidate, options)
  const readDirectory: FileSystem.FileSystem["readDirectory"] = (candidate, options) =>
    failurePoint === "readDirectory" && pipe(candidate, Str.endsWith(".export"))
      ? injectedFailure.pipe(Effect.as(A.empty<string>()))
      : fs.readDirectory(candidate, options)
  const readFile: FileSystem.FileSystem["readFile"] = (candidate) =>
    failurePoint === "readFile" && pipe(candidate, Str.endsWith("report.pdf"))
      ? injectedFailure.pipe(Effect.as(new Uint8Array()))
      : fs.readFile(candidate)
  const readFileString: FileSystem.FileSystem["readFileString"] = (candidate, encoding) =>
    failurePoint === "readFileString" && pipe(candidate, Str.endsWith("OutlookHeaders.txt"))
      ? injectedFailure.pipe(Effect.as(Str.empty))
      : fs.readFileString(candidate, encoding)
  const realPath: FileSystem.FileSystem["realPath"] = (candidate) =>
    failurePoint === "realPath" && candidate === exportRoot
      ? injectedFailure.pipe(Effect.as(candidate))
      : fs.realPath(candidate)
  const stat: FileSystem.FileSystem["stat"] = (candidate) =>
    failurePoint === "stat" && pipe(candidate, Str.includes(".export/")) ? injectedFailure : fs.stat(candidate)
  const writeFile: FileSystem.FileSystem["writeFile"] = (candidate, data, options) =>
    A.some(writeFailureSuffixes, ([point, suffix]) => point === failurePoint && pipe(candidate, Str.endsWith(suffix)))
      ? injectedFailure.pipe(Effect.asVoid)
      : fs.writeFile(candidate, data, options)

  return FileSystem.FileSystem.of(
    Struct.assign(fs, { exists, makeDirectory, readDirectory, readFile, readFileString, realPath, stat, writeFile })
  )
})

const ShebangCases = [
  ["env-without-command", "#!/usr/bin/env -S", "ArchiveExportFailed"],
  ["missing-env-command", "#!/usr/bin/env beep-missing-sandbox-runtime", "EngineUnavailable"],
  ["missing-direct-interpreter", "#!/beep/missing/sandbox-runtime", "EngineUnavailable"],
  ["directory-interpreter", "#!$FIXTURE_ROOT", "EngineUnavailable"]
] as const

const DiagnosticCases = [
  ["archive is password encrypted", "Password"],
  ["unsupported code page", "Codepage"]
] as const

describe("makePffexportFileProcessingEngine", { concurrent: false }, () => {
  it.effect.prop(
    "round-trips schema-derived message records through the JSONL string codec",
    [Arbitrary.schema(PffexportMessageRecord)],
    Effect.fnUntraced(function* ([record]): Effect.fn.Return<void, S.SchemaError> {
      const json = yield* PffexportMessageRecord.encodeJson(record)
      const decoded = yield* decodeMessageRecord(json)
      const reencoded = yield* PffexportMessageRecord.encodeJson(decoded)
      strictEqual(reencoded, json)
    }),
    { arbitrary: fcRuns(25) }
  )

  it.layer(TestServices, { timeout: 30_000 })("portable engine names", (it) => {
    it.effect(
      "escapes backslash files and folders while preserving EML display names",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(backslashNameStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )
        const result = yield* engine.exportArchive(operation)
        deepStrictEqual(result.warnings, [])
        yield* Effect.forEach(
          result.children,
          Effect.fnUntraced(function* (child): Effect.fn.Return<void, PlatformError.PlatformError> {
            assertTrue(isPosixPath(child.relativePath))
            const childPath = path.join(exportRoot, child.relativePath)
            const exists = yield* fs.exists(childPath)
            assertTrue(exists)
            const realPath = yield* fs.realPath(childPath)
            strictEqual(realPath, childPath)
          }),
          { concurrency: 1, discard: true }
        )
        const item = path.join(exportRoot, `${operation.source.id}.export`, "folder%5Cpart", "Message00001")
        const attachment = yield* fs.readFileString(path.join(item, "Attachments", "a%5Cb.pdf"))
        strictEqual(attachment, "original")
        const eml = yield* fs.readFileString(path.join(item, "Message.eml"))
        expect(eml).toContain('filename="a\\\\b.pdf"')
      })
    )

    it.effect(
      "refuses backslash escape collisions without renaming or overwriting",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(backslashCollisionStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )
        const result = yield* engine.exportArchive(operation)
        assertTrue(A.some(result.warnings, Str.includes("non-portable path")))
        const root = path.join(
          exportRoot,
          `${operation.source.id}.export`,
          "folder%5Cpart",
          "Message00001",
          "Attachments"
        )
        const original = yield* fs.readFileString(path.join(root, "a\\b.pdf"))
        strictEqual(original, "original")
        const preserved = yield* fs.readFileString(path.join(root, "a%5Cb.pdf"))
        strictEqual(preserved, "preserved")
      })
    )
  })

  it.layer(TestServices)("exports directly from a file locator when the caller omits source bytes", (it) => {
    it.effect(
      "exports directly from a file locator when the caller omits source bytes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const config = yield* decodePffexportEngineConfig({ exportRoot, pffexportPath: stubPath })
        const engine = yield* makePffexportFileProcessingEngine(config)

        const result = yield* engine.exportArchive(withoutSourceBytes(operation))

        assertTrue(A.isReadonlyArrayNonEmpty(result.children))
        strictEqual(result.sourceArtifactId, operation.source.id)
      })
    )
  })

  it.layer(TestServices, { excludeTestServices: true })(
    "isolates a file-locator export inside bubblewrap when configured",
    (it) => {
      it.effect(
        "isolates a file-locator export inside bubblewrap when configured",
        Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, unknown, TestRequirements> {
          const fs = yield* FileSystem.FileSystem
          const bwrapPath = "/usr/bin/bwrap"
          const bwrapPresent = yield* fs.exists(bwrapPath)
          if (!bwrapPresent) {
            return yield* Effect.sync(() => context.skip("bubblewrap binary is absent at /usr/bin/bwrap"))
          }
          const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ bwrapPath: O.some(bwrapPath), exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(withoutSourceBytes(operation))

          assertTrue(A.isReadonlyArrayNonEmpty(result.children))
          deepStrictEqual(result.warnings, [])
        })
      )
    }
  )

  it.layer(TestServices)("binds an external shebang interpreter prefix into the sandbox", (it) => {
    it.effect(
      "binds an external shebang interpreter prefix into the sandbox",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const fixtureRoot = path.dirname(stubPath)
        const interpreterPath = path.join(fixtureRoot, "interpreter", "bin", "bash")
        const launcherPath = path.join(fixtureRoot, "launcher", "bin", "pffexport")
        const bwrapPath = path.join(fixtureRoot, "bwrap-stub")
        yield* fs.makeDirectory(path.dirname(interpreterPath), { recursive: true })
        yield* fs.makeDirectory(path.dirname(launcherPath), { recursive: true })
        yield* fs.symlink("/bin/bash", interpreterPath)
        yield* writeExecutable({
          contents: pipe(stubPffexport, Str.replace("#!/usr/bin/env bash", `#!${interpreterPath}`)),
          path: launcherPath
        })
        yield* writeExecutable({ contents: bwrapStub, path: bwrapPath })
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ bwrapPath: O.some(bwrapPath), exportRoot, pffexportPath: launcherPath })
        )

        const result = yield* engine.exportArchive(withoutSourceBytes(operation))

        assertTrue(A.isReadonlyArrayNonEmpty(result.children))
      })
    )
  })

  it.layer(TestServices, { excludeTestServices: true, timeout: 30_000 })(
    "uses a standard-root env interpreter without an additional runtime bind",
    (it) => {
      it.effect(
        "uses a standard-root env interpreter without an additional runtime bind",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
          const bwrapPath = path.join(path.dirname(stubPath), "standard-env-bwrap")
          const bwrapArgumentsPath = path.join(path.dirname(stubPath), "standard-env-bwrap-arguments")
          // The engine runs env by its canonical path, which is another file where /usr/bin/env is a link.
          const envPath = yield* fs.realPath("/usr/bin/env")
          yield* Effect.acquireRelease(
            Effect.sync(() => vi.stubEnv("PATH", "/usr/bin:/bin")),
            () => Effect.sync(() => vi.unstubAllEnvs())
          )
          yield* writeExecutable({
            contents: pipe(
              stubPffexport,
              Str.replace("#!/usr/bin/env bash", "#!/usr/bin/env -S -a pffexport -u BEEP_UNUSED bash")
            ),
            path: stubPath
          })
          yield* writeExecutable({
            contents: pipe(
              bwrapStub,
              Str.replace("set -eu", `set -eu\nprintf '%s\\n' "$@" > ${bwrapArgumentsPath}`),
              Str.replace(
                'exec "$mapped_command" "${mapped[@]}"',
                `if [ "$mapped_command" = "${envPath}" ] && [ "\${mapped[0]}" = "-S" ]; then
  exec /bin/bash "\${mapped[2]}" "\${mapped[@]:3}"
fi
exec "$mapped_command" "\${mapped[@]}"`
              )
            ),
            path: bwrapPath
          })
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ bwrapPath: O.some(bwrapPath), exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(withoutSourceBytes(operation))

          assertTrue(A.isReadonlyArrayNonEmpty(result.children))
          const bwrapArguments = yield* fs.readFileString(bwrapArgumentsPath)
          expect(bwrapArguments).toContain("--setenv\nPATH\n/usr/bin:/bin\n")
          expect(
            bwrapArguments,
            "the env interpreter comes from the standard roots, never a non-standard bash such as a nix-store one first on the host PATH"
          ).toContain(`--\n${envPath}\n-S\n-a pffexport -u BEEP_UNUSED bash\n${stubPath}\n`)
          expect(bwrapArguments).not.toContain("--ro-bind\n/\n/\n")
        }),
        { concurrent: false }
      )
    }
  )

  it.layer(TestServices)("fails closed when a sandboxed executable cannot be resolved", (it) => {
    it.effect(
      "fails closed when a sandboxed executable cannot be resolved",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const bwrapPath = path.join(path.dirname(stubPath), "unresolved-command-bwrap")
        yield* writeExecutable({ contents: bwrapStub, path: bwrapPath })
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({
            bwrapPath: O.some(bwrapPath),
            exportRoot,
            pffexportPath: "beep-definitely-missing-pffexport"
          })
        )

        const error = yield* engine.exportArchive(withoutSourceBytes(operation)).pipe(Effect.flip)

        strictEqual(error.reason, "EngineUnavailable")
      })
    )
  })

  it.layer(TestServices)("binds an external canonical target reached through a covered shebang symlink", (it) => {
    it.effect(
      "binds an external canonical target reached through a covered shebang symlink",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const fixtureRoot = path.dirname(stubPath)
        const interpreterPath = path.join(fixtureRoot, "interpreter", "bin", "bash")
        const coveredInterpreterPath = path.join("/var/tmp", `${path.basename(fixtureRoot)}-bash`)
        const launcherPath = path.join(fixtureRoot, "launcher", "bin", "pffexport")
        const bwrapPath = path.join(fixtureRoot, "bwrap-stub")
        yield* fs.makeDirectory(path.dirname(interpreterPath), { recursive: true })
        yield* fs.makeDirectory(path.dirname(launcherPath), { recursive: true })
        yield* fs.copy("/bin/bash", interpreterPath)
        yield* fs.chmod(interpreterPath, 0o755)
        yield* Effect.acquireRelease(fs.symlink(interpreterPath, coveredInterpreterPath), () =>
          fs
            .remove(coveredInterpreterPath)
            .pipe(Effect.ignore({ log: "Warn", message: "the covered interpreter link was not removed" }))
        )
        yield* writeExecutable({
          contents: pipe(stubPffexport, Str.replace("#!/usr/bin/env bash", `#!${coveredInterpreterPath}`)),
          path: launcherPath
        })
        yield* writeExecutable({ contents: bwrapStub, path: bwrapPath })
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ bwrapPath: O.some(bwrapPath), exportRoot, pffexportPath: launcherPath })
        )

        const result = yield* engine.exportArchive(withoutSourceBytes(operation))

        assertTrue(A.isReadonlyArrayNonEmpty(result.children))
      })
    )
  })

  it.layer(TestServices, { excludeTestServices: true })(
    "invokes an env-selected interpreter through its canonical path-sensitive prefix",
    (it) => {
      it.effect(
        "invokes an env-selected interpreter through its canonical path-sensitive prefix",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
          const fixtureRoot = path.dirname(stubPath)
          const interpreterPrefix = path.join(fixtureRoot, "interpreter")
          const commandName = `${path.basename(fixtureRoot)} bash`
          const interpreterPath = path.join(interpreterPrefix, "bin", commandName)
          const commandPath = path.join(path.dirname(process.execPath), commandName)
          const launcherPath = path.join(fixtureRoot, "launcher", "bin", "pffexport")
          const bwrapPath = path.join(fixtureRoot, "bwrap-stub")
          const bwrapArgumentsPath = path.join(fixtureRoot, "bwrap-arguments")
          const envPath = yield* fs.realPath("/usr/bin/env")
          yield* fs.makeDirectory(path.dirname(interpreterPath), { recursive: true })
          yield* fs.makeDirectory(path.dirname(launcherPath), { recursive: true })
          yield* fs.copy("/bin/bash", interpreterPath)
          yield* fs.chmod(interpreterPath, 0o755)
          yield* Effect.acquireRelease(fs.symlink(interpreterPath, commandPath), () =>
            fs
              .remove(commandPath)
              .pipe(Effect.ignore({ log: "Warn", message: "the interpreter command link was not removed" }))
          )
          const splitString = `'${commandName}' -c 'exec /bin/bash "$0" "$@"'`
          yield* writeExecutable({
            contents: pipe(stubPffexport, Str.replace("#!/usr/bin/env bash", `#!/usr/bin/env -S ${splitString}`)),
            path: launcherPath
          })
          yield* writeExecutable({
            contents: pipe(bwrapStub, Str.replace("set -eu", `set -eu\nprintf '%s\\n' "$@" > ${bwrapArgumentsPath}`)),
            path: bwrapPath
          })
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ bwrapPath: O.some(bwrapPath), exportRoot, pffexportPath: launcherPath })
          )

          const result = yield* engine.exportArchive(withoutSourceBytes(operation))

          assertTrue(A.isReadonlyArrayNonEmpty(result.children))
          const bwrapArguments = yield* fs.readFileString(bwrapArgumentsPath)
          expect(bwrapArguments).toContain(`--ro-bind\n${interpreterPrefix}\n${interpreterPrefix}\n`)
          expect(bwrapArguments).toContain("--setenv\nPATH\n")
          expect(bwrapArguments).toContain(":/usr/bin:/bin\n")
          expect(bwrapArguments).toContain(`--\n${envPath}\n-S\n${splitString}\n${launcherPath}\n`)
          expect(bwrapArguments).not.toContain(`--\n${interpreterPath}\n`)
          expect(bwrapArguments).not.toContain(`/usr/bin/${commandName}`)
        })
      )
    }
  )

  it.layer(TestServices)("rejects malformed or unavailable sandbox shebang interpreters", (it) => {
    it.effect(
      "rejects malformed or unavailable sandbox shebang interpreters",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        yield* Effect.forEach(
          ShebangCases,
          Effect.fnUntraced(function* ([name, shebang, expectedReason]): Effect.fn.Return<
            void,
            CaseFailure,
            TestRequirements
          > {
            const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
            const fixtureRoot = path.dirname(stubPath)
            const launcherPath = path.join(fixtureRoot, `${name}-pffexport`)
            const bwrapPath = path.join(fixtureRoot, `${name}-bwrap`)
            yield* writeExecutable({ contents: stubPffexport, path: launcherPath })
            yield* writeExecutable({ contents: bwrapStub, path: bwrapPath })
            const engine = yield* makePffexportFileProcessingEngine(
              PffexportEngineConfig.make({ bwrapPath: O.some(bwrapPath), exportRoot, pffexportPath: launcherPath })
            )
            yield* fs.writeFileString(
              launcherPath,
              pipe(
                stubPffexport,
                Str.replace("#!/usr/bin/env bash", Str.replace("$FIXTURE_ROOT", fixtureRoot)(shebang))
              )
            )
            yield* fs.chmod(launcherPath, 0o755)

            const error = yield* engine.exportArchive(withoutSourceBytes(operation)).pipe(Effect.flip)

            strictEqual(error.reason, expectedReason, name)
          }),
          { concurrency: 1, discard: true }
        )
      })
    )
  })

  it.layer(TestServices)("rejects non-file sources without bytes and direct extraction", (it) => {
    it.effect(
      "rejects non-file sources without bytes and direct extraction",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )
        const syntheticSource = SourceArtifact.make(
          Struct.assign(Struct.omit(operation.source, ["bytes"]), {
            locator: ArtifactLocator.make({ kind: "Synthetic", value: operation.source.relativePath })
          })
        )
        const exportError = yield* engine
          .exportArchive(ExportArchiveOperation.make(Struct.assign(operation, { source: syntheticSource })))
          .pipe(Effect.flip)
        const extractError = yield* engine
          .extract(
            ExtractFileOperation.make({
              format: "Pst",
              operationId: operation.operationId,
              operationKind: "Extract",
              preference: StrategyPreference.make({ engine: "Libpff" }),
              source: operation.source
            })
          )
          .pipe(Effect.flip)

        strictEqual(exportError.reason, "ArchiveExportFailed")
        strictEqual(extractError.reason, "UnsupportedFileFormat")
      })
    )
  })

  it.layer(TestServices)("reports a successful pffexport run that produces no children", (it) => {
    it.effect(
      "reports a successful pffexport run that produces no children",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(emptyOutputStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )

        const result = yield* engine.exportArchive(operation)

        deepStrictEqual(result.children, [])
        expect(result.warnings).toContain("pffexport produced no exported children for this archive.")
      })
    )
  })

  it.layer(TestServices, { timeout: 30_000 })("assembles a headers-only message without an exported body", (it) => {
    it.effect(
      "assembles a headers-only message without an exported body",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(headersOnlyStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )

        const result = yield* engine.exportArchive(operation)

        assertFalse(A.some(result.children, relativePathEndsWith("/Message.eml")))
      })
    )
  })

  it.layer(TestServices)("maps filesystem failures at each export traversal boundary", (it) => {
    it.effect(
      "maps filesystem failures at each export traversal boundary",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, TestRequirements> {
        yield* Effect.forEach(
          FailurePoints,
          Effect.fnUntraced(function* (failurePoint): Effect.fn.Return<void, CaseFailure, TestRequirements> {
            const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
            const failingFileSystem = yield* failingFileSystemAt({ exportRoot, failurePoint })
            const engine = yield* makePffexportFileProcessingEngine(
              PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
            ).pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem))

            const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

            strictEqual(error.reason, "ArchiveExportFailed", failurePoint)
          }),
          { concurrency: 1, discard: true }
        )
      })
    )
  })

  it.layer(TestServices)("resolves and binds a bare pffexport executable outside sandbox runtime roots", (it) => {
    it.effect(
      "resolves and binds a bare pffexport executable outside sandbox runtime roots",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const bwrapPath = path.join(path.dirname(stubPath), "bwrap-stub")
        yield* writeExecutable({ contents: bwrapStub, path: bwrapPath })
        const commandName = path.basename(path.dirname(stubPath))
        const commandPath = path.resolve(import.meta.dirname, "../../../..", "node_modules", ".bin", commandName)
        yield* Effect.acquireRelease(fs.symlink(stubPath, commandPath), () =>
          fs
            .remove(commandPath)
            .pipe(Effect.ignore({ log: "Warn", message: "the bare pffexport command link was not removed" }))
        )
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ bwrapPath: O.some(bwrapPath), exportRoot, pffexportPath: commandName })
        )

        const result = yield* engine.exportArchive(withoutSourceBytes(operation))

        assertTrue(A.isReadonlyArrayNonEmpty(result.children))
      })
    )
  })

  it.layer(TestServices, { timeout: 30_000 })(
    "exports children, assembles EML artifacts, and writes JSONL metadata records",
    (it) => {
      it.effect(
        "exports children, assembles EML artifacts, and writes JSONL metadata records",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
          )

          strictEqual(engine.descriptor.version, "20260608")

          const result = yield* engine.exportArchive(operation)

          strictEqual(result.engine, "libpff")
          strictEqual(result.sourceArtifactId, operation.source.id)

          const relativePaths = A.map(result.children, (child) => child.relativePath)
          deepStrictEqual(relativePaths, A.sort(relativePaths, Str.Order))
          assertTrue(A.every(result.children, (child) => pipe(child.id, Str.startsWith("artifact:"))))

          const emlChildren = A.filter(result.children, relativePathEndsWith("/Message.eml"))
          expect(emlChildren).toHaveLength(2)
          assertTrue(A.every(emlChildren, (child) => child.mediaType === "message/rfc822"))

          expect(relativePaths).toContain(messagesJsonlName(operation))
          assertTrue(A.some(result.children, relativePathEndsWith("Attachments/report.pdf")))
          expect(result.children).toHaveLength(9)

          const inboxEml = yield* readExported({ exportRoot, relativePath: inboxEmlPath(operation) })
          expect(inboxEml).toContain("From: Ada Lovelace <ada@example.com>")
          expect(inboxEml).toContain("To: grace@example.com")
          expect(inboxEml).toContain('Content-Type: multipart/mixed; boundary="=_beep-')
          expect(inboxEml).not.toContain("orig-boundary")
          expect(inboxEml).not.toContain("7bit")
          expect(inboxEml).toContain("hello body")
          expect(inboxEml).toContain('filename="report.pdf"')
          expect(inboxEml).toContain("cGRmYnl0ZXM=")

          const sentEml = yield* readExported({
            exportRoot,
            relativePath: `${operation.source.id}.export/Top of Personal Folders/Sent Items/Message00001/Message.eml`
          })
          expect(sentEml).toContain('From: "Grace Hopper" <grace@example.com>')
          expect(sentEml).toContain("Subject: Re: hello")
          expect(sentEml).toContain("Content-Type: text/plain; charset=utf-8")
          expect(sentEml).toContain("sent body")

          const records = yield* readMessageRecords({ exportRoot, operation })
          expect(records).toHaveLength(2)

          const inboxRecord = yield* Effect.fromOption(A.get(records, 0))
          strictEqual(inboxRecord.folderPath, "Top of Personal Folders/Inbox")
          assertTrue(pipe(inboxRecord.messagePath, Str.endsWith("Inbox/Message00001")))
          assertSome(R.get(inboxRecord.headers, "Subject"), "Quarterly report")
          assertSome(O.map(O.fromUndefinedOr(inboxRecord.body), relativePathEndsWith("Message.txt")), true)
          assertSome(O.map(O.fromUndefinedOr(inboxRecord.eml), relativePathEndsWith("Message.eml")), true)
          expect(inboxRecord.attachments).toHaveLength(1)
          assertSome(O.map(A.head(inboxRecord.attachments), relativePathEndsWith("Attachments/report.pdf")), true)

          const sentRecord = yield* Effect.fromOption(A.get(records, 1))
          strictEqual(sentRecord.folderPath, "Top of Personal Folders/Sent Items")
          expect(sentRecord.attachments).toHaveLength(0)
          assertSome(O.map(O.fromUndefinedOr(sentRecord.eml), relativePathEndsWith("Message.eml")), true)
        })
      )
    }
  )

  it.layer(TestServices, { timeout: 30_000 })(
    "walks both recovered target trees when the export mode selects them",
    (it) => {
      it.effect(
        "walks both recovered target trees when the export mode selects them",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ exportMode: "recovered", exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(operation)

          assertTrue(A.isReadonlyArrayNonEmpty(result.children))
          assertTrue(A.some(result.children, relativePathIncludes(".orphans/")))
          assertTrue(A.some(result.children, relativePathIncludes(".recovered/")))
          assertFalse(A.some(result.children, relativePathIncludes(".export/")))
          assertTrue(A.some(result.children, relativePathEndsWith("/Message.eml")))
        })
      )
    }
  )

  it.layer(TestServices, { timeout: 30_000 })("walks all three target trees under the all export mode", (it) => {
    it.effect(
      "walks all three target trees under the all export mode",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportMode: "all", exportRoot, pffexportPath: stubPath })
        )

        const result = yield* engine.exportArchive(operation)

        assertTrue(A.some(result.children, relativePathIncludes(".export/")))
        assertTrue(A.some(result.children, relativePathIncludes(".orphans/")))
        assertTrue(A.some(result.children, relativePathIncludes(".recovered/")))
      })
    )
  })

  it.layer(TestServices, { timeout: 30_000 })(
    "re-encodes an over-long body line as base64 in the assembled EML",
    (it) => {
      it.effect(
        "re-encodes an over-long body line as base64 in the assembled EML",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const { exportRoot, operation, stubPath } = yield* fixture(overlongHtmlBodyLineStub)
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(operation)

          assertTrue(A.some(result.children, relativePathEndsWith("/Message.eml")))

          const eml = yield* readExported({ exportRoot, relativePath: inboxEmlPath(operation) })
          expect(eml).toContain("Content-Type: text/html; charset=utf-8")
          expect(eml).toContain("Content-Transfer-Encoding: base64")

          const payload = pipe(
            eml,
            Str.indexOf("\r\n\r\n"),
            O.match({
              onNone: () => pipe(eml, Str.slice(3)),
              onSome: (separator) => pipe(eml, Str.slice(separator + 4))
            })
          )
          const payloadLines = Str.split(payload, "\r\n")
          assertTrue(A.every(payloadLines, (line) => line.length <= 76))
          assertSuccess(Base64.decodeString(A.join(payloadLines, "")), `<p>${pipe("x", Str.repeat(1200))}</p>`)
        })
      )
    }
  )

  it.layer(TestServices, { timeout: 30_000 })(
    "never overwrites an engine-owned Message.eml and keeps children unique",
    (it) => {
      it.effect(
        "never overwrites an engine-owned Message.eml and keeps children unique",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const { exportRoot, operation, stubPath } = yield* fixture(engineOwnedMessageEmlStub)
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(operation)

          assertTrue(A.some(result.warnings, Str.includes("already contains Message.eml")))
          const relativePaths = A.map(result.children, (child) => child.relativePath)
          deepStrictEqual(A.dedupe(relativePaths), relativePaths)

          const engineEml = yield* readExported({ exportRoot, relativePath: inboxEmlPath(operation) })
          strictEqual(engineEml, "engine-owned eml bytes")

          const records = yield* readMessageRecords({ exportRoot, operation })
          const record = yield* Effect.fromOption(A.head(records))
          assertTrue(P.isUndefined(record.eml))
          assertSome(O.map(O.fromUndefinedOr(record.body), relativePathEndsWith("Message.txt")), true)
        })
      )
    }
  )

  it.layer(TestServices)("maps a signal-killed pffexport process to archive-export-failed", (it) => {
    it.effect(
      "maps a signal-killed pffexport process to archive-export-failed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(segfaultAfterVersionProbeStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )

        strictEqual(engine.descriptor.version, "20260608")

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

        strictEqual(error.reason, "ArchiveExportFailed")
      })
    )
  })

  it.layer(TestServices)(
    "maps a hung pffexport process to operation-timed-out once the clock passes its timeout",
    (it) => {
      it.effect(
        "maps a hung pffexport process to operation-timed-out once the clock passes its timeout",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const { exportRoot, operation, stubPath } = yield* fixture(blockedStub)
          const config = yield* decodePffexportEngineConfig({
            exportRoot,
            pffexportPath: stubPath,
            timeoutMillis: 250
          })
          const engine = yield* makePffexportFileProcessingEngine(config)

          const exporting = yield* engine.exportArchive(operation).pipe(Effect.flip, Effect.forkChild)
          yield* awaitFile(path.join(exportRoot, `${operation.source.id}.ready`))
          const cancellation = path.join(exportRoot, `${operation.source.id}.cancelled`)
          yield* TestClock.adjust("249 millis")
          const cancelledEarly = yield* fs.exists(cancellation)
          assertFalse(cancelledEarly)
          yield* TestClock.adjust("1 milli")
          const error = yield* Fiber.join(exporting)

          strictEqual(error.reason, "OperationTimedOut")
          const ready = yield* fs.readFileString(path.join(exportRoot, `${operation.source.id}.ready`))
          strictEqual(ready, "ready", "the child observed the export start")
          const cancelled = yield* fs.readFileString(cancellation)
          strictEqual(cancelled, "terminated", "the child observed the cancellation")
          const late = yield* fs.exists(path.join(exportRoot, `${operation.source.id}.late`))
          assertFalse(late)
        })
      )
    }
  )

  it.layer(TestServices, { timeout: 30_000 })(
    "skips EML assembly with warnings when the materialization budget is exceeded",
    (it) => {
      it.effect(
        "skips EML assembly with warnings when the materialization budget is exceeded",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(
            ExportArchiveOperation.make(Struct.assign(operation, { maxMaterializedBytes: 1 }))
          )

          assertFalse(A.some(result.children, relativePathEndsWith("/Message.eml")))
          expect(A.filter(result.warnings, Str.includes("materialization budget was exceeded"))).toHaveLength(2)

          const records = yield* readMessageRecords({ exportRoot, operation })
          const record = yield* Effect.fromOption(A.head(records))
          assertTrue(P.isUndefined(record.eml))
          assertSome(O.map(O.fromUndefinedOr(record.body), relativePathEndsWith("Message.txt")), true)
        })
      )
    }
  )

  it.layer(TestServices, { timeout: 30_000 })(
    "continues evaluating later messages after an oversized item exceeds the budget",
    (it) => {
      it.effect(
        "continues evaluating later messages after an oversized item exceeds the budget",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const { exportRoot, operation, stubPath } = yield* fixture(unevenBudgetStub)
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(
            ExportArchiveOperation.make(Struct.assign(operation, { maxMaterializedBytes: 1024 }))
          )
          const emlChildren = A.filter(result.children, relativePathEndsWith("/Message.eml"))

          expect(emlChildren).toHaveLength(1)
          assertSome(O.map(A.head(emlChildren), relativePathIncludes("Message00002/Message.eml")), true)
          expect(A.filter(result.warnings, Str.includes("materialization budget was exceeded"))).toHaveLength(1)
        })
      )
    }
  )

  it.layer(TestServices)("requires the quota sandbox and retains no output when a ceiling is configured", (it) => {
    it.effect(
      "requires the quota sandbox and retains no output when a ceiling is configured",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const config = yield* decodePffexportEngineConfig({ exportRoot, maxOutputBytes: 1, pffexportPath: stubPath })
        const engine = yield* makePffexportFileProcessingEngine(config)

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

        strictEqual(error.reason, "ArchiveExportFailed")
        const entries = yield* fs.readDirectory(exportRoot)
        deepStrictEqual(entries, [])
      })
    )
  })

  it.layer(TestServices)("maps quota exhaustion before host publication to an output-limit failure", (it) => {
    it.effect(
      "maps quota exhaustion before host publication to an output-limit failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const fixtureRoot = path.dirname(stubPath)
        const bwrapPath = path.join(fixtureRoot, "quota-bwrap-stub")
        const systemdRunPath = path.join(fixtureRoot, "systemd-run-stub")
        const argumentsPath = path.join(fixtureRoot, "quota-bwrap-arguments")
        yield* writeExecutable({
          contents: `#!/usr/bin/env bash
printf '%s\n' "$@" > ${argumentsPath}
exit 97
`,
          path: bwrapPath
        })
        yield* writeExecutable({ contents: passThroughSystemdRunStub, path: systemdRunPath })
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({
            bwrapPath: O.some(bwrapPath),
            exportRoot,
            maxOutputBytes: PosInt.makeOption(1),
            pffexportPath: stubPath,
            systemdRunPath
          })
        )

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)
        const sandboxArguments = yield* fs.readFileString(argumentsPath)

        strictEqual(error.reason, "OutputLimitExceeded")
        expect(sandboxArguments).toContain("--size\n1\n--tmpfs\n/output\n")
        expect(sandboxArguments).not.toContain(`${exportRoot}\n/output\n`)
        const entries = yield* fs.readDirectory(exportRoot)
        deepStrictEqual(entries, [])
      })
    )
  })

  it.layer(TestServices)("publishes repeated validated quota handoffs after each sandbox exits", (it) => {
    it.effect(
      "publishes repeated validated quota handoffs after each sandbox exits",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const fixtureRoot = path.dirname(stubPath)
        const handoffSource = path.join(fixtureRoot, "quota-handoff-source")
        const itemDirectory = path.join(
          handoffSource,
          `${operation.source.id}.export`,
          "Top of Personal Folders",
          "Inbox",
          "Message00001"
        )
        const bwrapPath = path.join(fixtureRoot, "successful-quota-bwrap-stub")
        const systemdRunPath = path.join(fixtureRoot, "successful-systemd-run-stub")
        yield* fs.makeDirectory(itemDirectory, { recursive: true })
        yield* fs.writeFileString(path.join(itemDirectory, "OutlookHeaders.txt"), "Subject:\tquota handoff\n")
        yield* fs.writeFileString(path.join(itemDirectory, "Message.txt"), "bounded body")
        yield* writeExecutable({
          contents: `#!/usr/bin/env bash
exec /usr/bin/tar -C ${handoffSource} -cf - .
`,
          path: bwrapPath
        })
        yield* writeExecutable({ contents: passThroughSystemdRunStub, path: systemdRunPath })
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({
            bwrapPath: O.some(bwrapPath),
            existingExportPolicy: "Replace",
            exportRoot,
            maxOutputBytes: PosInt.makeOption(1_000_000),
            pffexportPath: stubPath,
            systemdRunPath
          })
        )

        const firstResult = yield* engine.exportArchive(operation)
        const secondResult = yield* engine.exportArchive(operation)

        assertTrue(A.isReadonlyArrayNonEmpty(firstResult.children))
        strictEqual(secondResult.children.length, firstResult.children.length)
        const exported = yield* fs.exists(path.join(exportRoot, `${operation.source.id}.export`))
        assertTrue(exported)
        const entries = yield* fs.readDirectory(exportRoot)
        assertFalse(A.some(entries, Str.startsWith(".pffexport-quota-")))
      })
    )
  })

  it.layer(TestServices, { timeout: 30_000 })("portable quota handoff", (it) => {
    it.effect(
      "validates raw backslash folders before escaping a bounded quota handoff",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        const fixtureRoot = path.dirname(stubPath)
        const handoffSource = path.join(fixtureRoot, "quota-handoff-source")
        const item = path.join(handoffSource, `${operation.source.id}.export`, "folder\\part", "Message00001")
        const bwrapPath = path.join(fixtureRoot, "successful-quota-bwrap-stub")
        const systemdRunPath = path.join(fixtureRoot, "successful-systemd-run-stub")
        yield* fs.makeDirectory(path.join(item, "Attachments"), { recursive: true })
        yield* fs.writeFileString(path.join(item, "OutlookHeaders.txt"), "Subject: synthetic\n")
        yield* fs.writeFileString(path.join(item, "Message.txt"), "synthetic body")
        yield* fs.writeFileString(path.join(item, "Attachments", "a\\b.pdf"), "original")
        yield* writeExecutable({
          contents: `#!/usr/bin/env bash
exec /usr/bin/tar -C "${handoffSource}" -cf - .
`,
          path: bwrapPath
        })
        yield* writeExecutable({ contents: passThroughSystemdRunStub, path: systemdRunPath })
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({
            bwrapPath: O.some(bwrapPath),
            exportRoot,
            maxOutputBytes: PosInt.makeOption(1_000_000),
            pffexportPath: stubPath,
            systemdRunPath
          })
        )
        const result = yield* engine.exportArchive(operation)
        deepStrictEqual(result.warnings, [])
        strictEqual(result.children.length, 5)
        yield* Effect.forEach(
          result.children,
          Effect.fnUntraced(function* (child): Effect.fn.Return<void, PlatformError.PlatformError> {
            assertTrue(isPosixPath(child.relativePath))
            const exists = yield* fs.exists(path.join(exportRoot, child.relativePath))
            assertTrue(exists)
          }),
          { concurrency: 1, discard: true }
        )
        const escapedItem = path.join(exportRoot, `${operation.source.id}.export`, "folder%5Cpart", "Message00001")
        const attachment = yield* fs.readFileString(path.join(escapedItem, "Attachments", "a%5Cb.pdf"))
        strictEqual(attachment, "original")
        const eml = yield* fs.readFileString(path.join(escapedItem, "Message.eml"))
        expect(eml).toContain('filename="a\\\\b.pdf"')
        yield* fs.symlink("/etc/passwd", path.join(item, "Attachments", "unsafe\\link"))
        const unsafeEngine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({
            bwrapPath: O.some(bwrapPath),
            existingExportPolicy: "Replace",
            exportRoot,
            maxOutputBytes: PosInt.makeOption(1_000_000),
            pffexportPath: stubPath,
            systemdRunPath
          })
        )
        const unsafeError = yield* unsafeEngine.exportArchive(operation).pipe(Effect.flip)
        strictEqual(unsafeError.reason, "ArchiveExportFailed")
      })
    )
  })

  it.layer(TestServices)("rejects symbolic links in untrusted pffexport output", (it) => {
    it.effect(
      "rejects symbolic links in untrusted pffexport output",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(symlinkOutputStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

        strictEqual(error.reason, "ArchiveExportFailed")
      })
    )
  })

  it.layer(TestServices)("fails on stale export outputs under the default existing-export policy", (it) => {
    it.effect(
      "fails on stale export outputs under the default existing-export policy",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
        yield* fs.makeDirectory(path.join(exportRoot, `${operation.source.id}.recovered`), { recursive: true })
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

        strictEqual(error.reason, "ArchiveExportFailed")
        assertTrue(P.isUndefined(error.details))
      })
    )
  })

  A.forEach(["Fail", "Replace"] as const, (existingExportPolicy) =>
    it.layer(TestServices)(
      `fails while another export claims the same target under the ${existingExportPolicy} policy`,
      (it) => {
        it.effect(
          `fails while another export claims the same target under the ${existingExportPolicy} policy`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
            const fs = yield* FileSystem.FileSystem
            const path = yield* Path.Path
            const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
            yield* fs.makeDirectory(path.join(exportRoot, `${operation.source.id}.claim`), { recursive: true })
            const engine = yield* makePffexportFileProcessingEngine(
              PffexportEngineConfig.make({ existingExportPolicy, exportRoot, pffexportPath: stubPath })
            )

            const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

            strictEqual(error.reason, "ArchiveExportFailed")
          })
        )
      }
    )
  )

  it.layer(TestServices, { timeout: 30_000 })(
    "replaces stale export outputs when configured and releases the claim",
    (it) => {
      it.effect(
        "replaces stale export outputs when configured and releases the claim",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const { exportRoot, operation, stubPath } = yield* fixture(stubPffexport)
          const staleTree = path.join(exportRoot, `${operation.source.id}.export`)
          yield* fs.makeDirectory(staleTree, { recursive: true })
          yield* fs.writeFileString(path.join(staleTree, "stale-junk.txt"), "stale")
          yield* fs.makeDirectory(path.join(exportRoot, `${operation.source.id}.recovered`), { recursive: true })
          const engine = yield* makePffexportFileProcessingEngine(
            PffexportEngineConfig.make({ existingExportPolicy: "Replace", exportRoot, pffexportPath: stubPath })
          )

          const result = yield* engine.exportArchive(operation)

          assertTrue(A.isReadonlyArrayNonEmpty(result.children))
          assertFalse(A.some(result.children, relativePathIncludes("stale-junk")))
          const claimed = yield* fs.exists(path.join(exportRoot, `${operation.source.id}.claim`))
          assertFalse(claimed)
        })
      )
    }
  )

  it.layer(TestServices)("maps non-zero pffexport exits to archive-export-failed", (it) => {
    it.effect(
      "maps non-zero pffexport exits to archive-export-failed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(failingStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )

        assertTrue(P.isUndefined(engine.descriptor.version))

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

        strictEqual(error.reason, "ArchiveExportFailed")
        deepStrictEqual(error.details, { exitCode: "2" })
      })
    )
  })

  it.layer(TestServices)("maps a missing pffexport binary to engine-unavailable", (it) => {
    it.effect(
      "maps a missing pffexport binary to engine-unavailable",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation } = yield* fixture(stubPffexport)
        const engine = yield* makeMissingBinaryEngine(exportRoot)

        assertTrue(P.isUndefined(engine.descriptor.version))

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

        strictEqual(error.reason, "EngineUnavailable")
      })
    )
  })

  it.layer(TestServices)("classifies bounded process diagnostics without retaining raw stderr", (it) => {
    it.effect(
      "classifies bounded process diagnostics without retaining raw stderr",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation, stubPath } = yield* fixture(corruptFailingStub)
        const engine = yield* makePffexportFileProcessingEngine(
          PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
        )

        const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

        deepStrictEqual(error.details, { exitCode: "2", processClassification: "Corrupt" })
        expect(error.message).not.toContain("input archive is corrupt")
      })
    )
  })

  it.layer(TestServices)("classifies password and codepage process diagnostics", (it) => {
    it.effect(
      "classifies password and codepage process diagnostics",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, TestRequirements> {
        yield* Effect.forEach(
          DiagnosticCases,
          Effect.fnUntraced(function* ([diagnostic, expectedClassification]): Effect.fn.Return<
            void,
            CaseFailure,
            TestRequirements
          > {
            const { exportRoot, operation, stubPath } = yield* fixture(
              `#!/usr/bin/env bash\n${stubVersionBanner}\nprintf '${diagnostic}\\n' >&2\nexit 2\n`
            )
            const engine = yield* makePffexportFileProcessingEngine(
              PffexportEngineConfig.make({ exportRoot, pffexportPath: stubPath })
            )

            const error = yield* engine.exportArchive(operation).pipe(Effect.flip)

            deepStrictEqual(error.details, { exitCode: "2", processClassification: expectedClassification })
          }),
          { concurrency: 1, discard: true }
        )
      })
    )
  })

  it.layer(TestServices)("rejects non-pst formats without spawning", (it) => {
    it.effect(
      "rejects non-pst formats without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { exportRoot, operation } = yield* fixture(stubPffexport)
        const engine = yield* makeMissingBinaryEngine(exportRoot)

        const error = yield* engine
          .exportArchive(ExportArchiveOperation.make(Struct.assign(operation, { format: "Docx" as const })))
          .pipe(Effect.flip)

        strictEqual(error.reason, "UnsupportedFileFormat")
      })
    )
  })
})
