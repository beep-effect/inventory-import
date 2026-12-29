/**
 * Builds the prebuilt hook file from the clone's shared hook checkout. The file lies in the git common dir, outside
 * every checkout, so it can never make the shared checkout look changed and stop its refresh. The one thing not to
 * break: the file is written under another name and renamed into place, so a hook never starts half of one.
 *
 * **Details**
 *
 * The timed refresh also restarts the shared type server here when a source or package it loads has changed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { isolatedGit } from "../../internal/isolatedGit.ts"
import { nominatedSources } from "./LatestEdit.task.ts"
import { QuickStamp } from "./Quick.schema.ts"
import { digestOf, isCurrent, stamped } from "./Quick.task.ts"

const entry = "commands/Hook/Quick.main.ts"
const typeEntry = "commands/Check/TypeServer.command.ts"
const typeUnit = "inventory-type-check.service"

/** The size past which the record is moved aside, looked at when the file is built. */
const recordLimit = ByteSize.mebibytes(2)

/**
 * The part of Bun's build report the stamp is made from
 *
 * @see {@link BuildReport.Encoded} for the `inputs` field
 * @category models
 */
class BuildReport extends S.Opaque<BuildReport, { readonly brand: unique symbol }>()(
  S.Struct({
    inputs: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Every file in the bundle, by its path from the folder of the build" })
    )
  }).pipe($I.annotate("BuildReport", { description: "The part of Bun's build report the stamp is made from" }))
) {
  static readonly FromJson = S.fromJsonString(BuildReport).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

declare namespace BuildReport {
  /**
   * The report as Bun writes it.
   *
   * @see {@link BuildReport} for the schema that checks the `inputs` field
   * @category models
   */
  export interface Encoded {
    readonly inputs: { readonly [file: string]: unknown }
  }
}

/**
 * The file that tells whether a bundled one changed: itself, or for a file of an installed package that package's
 * `package.json`, since a package's files change only with its version and reading a hundred of them at each start
 * costs more than the answer.
 */
const witness = Str.replace(/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\/.*$/, "$1/package.json")

/**
 * The packages that hold the native compiler, when the files given load the one that starts it. An install can replace
 * them after it, and no source imports them.
 */
const compilers = Effect.fnUntraced(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const starter = A.findFirst(files, Str.endsWith("/node_modules/tsrs/package.json"))
  if (O.isNone(starter)) return []
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const folder = repo.join(repo.dirname(repo.dirname(starter.value)), "@tsrs")
  const names = yield* fs.readDirectory(folder)
  return A.map(names, (name) => repo.join(folder, name, "package.json"))
})

type BuildFailure = RepoError | PlatformError.PlatformError | S.SchemaError
type BuildServices = Repo | FileSystem.FileSystem | Digest.Digest

const tool = Effect.fn("BuildQuick.tool")(function* (input: {
  readonly name: string
  readonly args: ReadonlyArray<string>
  readonly cwd: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* isolatedGit(repo).run(input.name, input.args, { cwd: input.cwd })
  if (answer.code !== 0)
    return yield* RepoError.make({
      path: input.name,
      message: `${input.name} ${A.join(input.args, " ")} failed. ${Str.trim(answer.stderr)}`
    })
  return Str.trim(answer.stdout)
})

interface Bundling {
  readonly dir: string
  readonly entry: string
  readonly folder: string
}

/** Bundles the entry into `folder` and answers the bundle with the files that tell whether it is still current. */
const bundled = Effect.fn("BuildQuick.bundled")(function* (
  input: Bundling
): Effect.fn.Return<
  { readonly bundle: string; readonly inputs: A.NonEmptyReadonlyArray<string> },
  BuildFailure,
  BuildServices
> {
  const repo = yield* Repo
  const out = repo.join(input.folder, "bundle.js")
  const report = repo.join(input.folder, "report.json")
  const args = ["build", input.entry, "--target=bun", "--minify", `--outfile=${out}`, `--metafile=${report}`]
  yield* tool({ name: "bun", args, cwd: input.dir })
  const text = yield* repo.text(report)
  const { inputs } = yield* BuildReport.FromJson.decodeEffect(text)
  const files = A.map(R.keys(inputs), (file) => witness(repo.join(input.dir, file)))
  const native = yield* compilers(files)
  const bundle = yield* repo.text(out)
  // Bun lists the files in another order each time, and the digest follows the order.
  return {
    bundle,
    inputs: A.sort(A.dedupe(A.prepend([...files, ...native], repo.join(input.dir, input.entry))), Str.Order)
  }
})

/** The bundle with its stamp. A refresh that lands while it is made is an error, never an old bundle under a new stamp. */
const settled = Effect.fn("BuildQuick.settled")(function* (
  input: Bundling
): Effect.fn.Return<{ readonly bundle: string; readonly stamp: QuickStamp }, BuildFailure, BuildServices> {
  const first = yield* bundled(input)
  const before = yield* digestOf(first.inputs)
  const { bundle, inputs } = yield* bundled(input)
  const digest = yield* digestOf(inputs)
  if (digest !== before)
    return yield* RepoError.make({ path: input.dir, message: "The hook sources changed while they were bundled." })
  return { bundle, stamp: QuickStamp.make({ digest, inputs }) }
})

/** Moves a record past the limit aside, replacing the one moved before. */
const rotated = Effect.fn("BuildQuick.rotated")(function* (
  record: string
): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const info = yield* Effect.option(fs.stat(record))
  if (O.exists(info, ({ size }) => ByteSize.isGreaterThan(size, recordLimit)))
    yield* fs.rename(record, Str.replace(/\.ndjson$/, ".1.ndjson")(record))
})

/** Where the built file of the clone that holds `dir` lies, with its record beside it. */
const builtFile = Effect.fn("BuildQuick.builtFile")(function* (dir: string): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const common = yield* tool({
    name: "git",
    args: ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    cwd: dir
  })
  return repo.join(common, "beep", "hook-quick.js")
})

/**
 * Builds the file from one checkout's command sources and answers its path, or none when they hold no entry to build.
 *
 * **Details**
 *
 * The sources are digested before and after the bundling, so a refresh that lands between is an error here and never
 * an old bundle under a new stamp. The first line names the running Bun by its own path: mise's launcher would take
 * longer than the file does.
 *
 * @category programs
 */
export const buildQuick = Effect.fn("BuildQuick.buildQuick")(function* (
  dir: string
): Effect.fn.Return<O.Option<string>, BuildFailure, BuildServices | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const present = yield* repo.exists(repo.join(dir, entry))
  if (!present) return O.none()
  const file = yield* builtFile(dir)
  const home = repo.dirname(file)
  yield* fs.makeDirectory(home, { recursive: true })
  const folder = yield* fs.makeTempDirectoryScoped({ directory: home, prefix: "hook-quick-" })
  const { bundle, stamp } = yield* settled({ dir, entry, folder })
  const bun = yield* tool({ name: "bun", args: ["-p", "process.execPath"], cwd: dir })
  const text = yield* stamped({ bundle: `#!${bun}\n${bundle}`, stamp })
  const ready = repo.join(folder, "hook-quick.js")
  yield* fs.writeFileString(ready, text, { mode: 0o755 })
  yield* fs.rename(ready, file)
  yield* rotated(repo.join(home, "hook-quick.ndjson"))
  return O.some(file)
}, Effect.scoped)

/** Whether the last merge in a checkout moved it. Git writes `ORIG_HEAD` at each merge, also at one that moves nothing. */
const lastMergeMoved = Effect.fn("BuildQuick.lastMergeMoved")(function* (
  dir: string
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* isolatedGit(repo).run("git", ["rev-parse", "--verify", "--quiet", "ORIG_HEAD"], { cwd: dir })
  if (answer.code !== 0) return false
  const head = yield* tool({ name: "git", args: ["rev-parse", "HEAD"], cwd: dir })
  return head !== Str.trim(answer.stdout)
})

/** Whether the type server runs, and runs from this checkout. Another clone's refresh leaves it alone. */
const servesTypes = Effect.fn("BuildQuick.servesTypes")(function* (
  dir: string
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  const said = yield* tool({
    name: "systemctl",
    args: ["--user", "show", "--property=ActiveState,WorkingDirectory", typeUnit],
    cwd: dir
  })
  const lines = Str.split("\n")(said)
  const root = repo.resolve(dir, "../../../../..")
  return A.contains(lines, "ActiveState=active") && A.contains(lines, `WorkingDirectory=${root}`)
})

/**
 * Restarts the shared type server when a file it loads differs from the last restart made here. The comparison is by
 * content because an install also moves the checkout, and because its packages come from the primary clone. A failure
 * is logged and tried again at the next refresh.
 */
const refreshTypes = Effect.fn("BuildQuick.refreshTypes")(
  function* (dir: string): Effect.fn.Return<void, BuildFailure, BuildServices | Scope.Scope> {
    if (!(yield* servesTypes(dir))) return
    const repo = yield* Repo
    const fs = yield* FileSystem.FileSystem
    const quick = yield* builtFile(dir)
    const home = repo.dirname(quick)
    const file = repo.join(home, "type-server.stamp")
    if (yield* isCurrent(file)) return
    yield* fs.makeDirectory(home, { recursive: true })
    const folder = yield* fs.makeTempDirectoryScoped({ directory: home, prefix: "type-server-" })
    const { stamp } = yield* settled({ dir, entry: typeEntry, folder })
    const text = yield* stamped({ bundle: "", stamp })
    // Queued, never waited for: a unit ordered after the refresh starts only once this command has ended.
    yield* tool({ name: "systemctl", args: ["--user", "--no-block", "try-restart", typeUnit], cwd: dir })
    // Written last: a server that starts later loads these files or newer ones, which the next refresh sees.
    yield* fs.writeFileString(file, text)
    yield* Console.log("Asked for a restart of the type server, because what it loads changed.")
  },
  Effect.scoped,
  Effect.catch((error) => Console.warn(`Did not restart the type server. ${error.message}`))
)

/**
 * `hook build`'s program: builds the file from the checkout this clone shares its hooks from. With `moved` it is the
 * last step of the timed refresh. It then restarts the type server when what that loads has changed, and builds only
 * when that refresh moved the checkout and the file no longer matches.
 *
 * @category programs
 */
export const buildSharedQuick = Effect.fn("BuildQuick.buildSharedQuick")(function* (input: {
  readonly moved: boolean
}): Effect.fn.Return<string, BuildFailure | PlatformError.BadArgument, BuildServices | Path.Path> {
  const shared = yield* nominatedSources()
  if (input.moved && O.isSome(shared)) {
    yield* refreshTypes(shared.value)
    if (!(yield* lastMergeMoved(shared.value))) return "The last refresh moved nothing, so nothing was built."
    const file = yield* builtFile(shared.value)
    if (yield* isCurrent(file)) return `${file} matches its sources, so nothing was built.`
  }
  const built = O.isSome(shared) ? yield* buildQuick(shared.value) : O.none<string>()
  if (O.isNone(built))
    return yield* RepoError.make({
      path: "beep.editHookRoot",
      message: "No clean shared hook checkout holds the hook entry. Run `bun run beep hook share --once` first."
    })
  return `Built ${built.value}.`
})
