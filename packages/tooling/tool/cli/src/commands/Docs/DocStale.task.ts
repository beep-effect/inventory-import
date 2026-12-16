/**
 * Holds the code and documentation block fingerprints of each documented export in its package's review ledger.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor, historicalFingerprints } from "./DocExtract.service.ts"
import type { FingerprintSource } from "./DocSource.rules.ts"
import { moduleOf } from "./DocSource.rules.ts"

const Fingerprint = S.String.check(S.isPattern(/^[0-9a-f]{64}:(?:[0-9a-f]{64}|-)$/)).pipe(
  $I.annotate("Fingerprint", { description: "The code digest and either the block digest or a dash" })
)

class Ledger extends S.Opaque<Ledger, { readonly brand: unique symbol }>()(
  S.Struct({
    base: S.NullOr(S.String.check(S.isPattern(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/))).annotateKey({
      description: "The Git commit in view when the package's fingerprints were recorded"
    }),
    exports: S.Record(
      S.NonEmptyString.annotateKey({ description: "The documentation model's export ID" }),
      Fingerprint.annotateKey({ description: "One export's code and block fingerprints" })
    ).annotateKey({ description: "Acknowledged code and block fingerprints by export ID" })
  }).pipe($I.annotate("Ledger", { description: "One package's acknowledged documentation fingerprints" }))
) {}

const LedgerJson = S.fromJsonString(Ledger, { space: 2 }).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
const byId: Order.Order<readonly [string, string]> = Order.mapInput(Order.String, ([id]) => id)
const encoder = new TextEncoder()

const alreadyExists = Match.type<PlatformError.PlatformError["reason"]>().pipe(
  Match.tag("AlreadyExists", () => true),
  Match.orElse(() => false)
)

const writeLedger = Effect.fn("Docs.writeLedger")(function* ({
  file,
  text,
  seed
}: {
  readonly file: string
  readonly text: string
  readonly seed: boolean
}): Effect.fn.Return<boolean, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const directory = repo.dirname(file)
  return yield* Effect.gen(function* () {
    yield* fs.makeDirectory(directory, { recursive: true })
    const temp = yield* fs.makeTempFileScoped({ directory, prefix: ".docs-reviewed-" })
    yield* fs.writeFileString(temp, text)
    if (seed) {
      // Install a complete initial ledger only if another run has not seeded it in the meantime.
      return yield* fs.link(temp, file).pipe(
        Effect.as(true),
        Effect.catchIf(
          (failure) => alreadyExists(failure.reason),
          () => Effect.succeed(false)
        )
      )
    }
    yield* fs.rename(temp, file)
    return true
  }).pipe(
    Effect.scoped,
    Effect.mapError((cause) => RepoError.make({ path: file, message: cause.message }))
  )
})

const gitPaths = Str.split("\u0000")
const linesOf = (text: string): ReadonlyArray<string> => A.filter(Str.split(Str.trim(text), "\n"), Str.isNonEmpty)

const changedSince = Effect.fn("Docs.changedSince")(function* (input: {
  readonly pkg: DocPackage
  readonly base: string | null
  readonly head: string | null
}): Effect.fn.Return<
  {
    readonly paths: HashSet.HashSet<string>
    readonly commits: HashSet.HashSet<string>
  },
  RepoError,
  Repo
> {
  const { base, head, pkg } = input
  if (base === null || head === null || base === head) return { paths: HashSet.empty(), commits: HashSet.empty() }
  const repo = yield* Repo
  const range = `${base}..${head}`
  const [paths, commits] = yield* Effect.all(
    [
      repo.run("git", [
        "log",
        "--full-history",
        "--format=",
        "--name-only",
        "-z",
        "--no-renames",
        range,
        "--",
        `${pkg.dir}/src`
      ]),
      repo.run("git", ["rev-list", range])
    ],
    { concurrency: 2 }
  )
  if (paths.code !== 0 || commits.code !== 0)
    return yield* RepoError.make({ path: pkg.dir, message: paths.code !== 0 ? paths.stderr : commits.stderr })
  return { paths: HashSet.fromIterable(gitPaths(paths.stdout)), commits: HashSet.fromIterable(linesOf(commits.stdout)) }
})

const sameExport =
  (source: FingerprintSource) =>
  (candidate: FingerprintSource): boolean =>
    candidate.id === source.id || O.exists(source.alias, (alias) => O.contains(candidate.alias, alias))

/** Where the walk back through a file's history stands: the path it reads, that path's history and the commits left. */
interface Walk {
  readonly file: string
  readonly graph: ReadonlyArray<ReadonlyArray<string>>
  readonly pending: ReadonlyArray<string>
}

// Follow the first parent that still has this block. A merge may bring that block in through a later parent.
const historicalBaseline = (input: {
  readonly pkg: DocPackage
  readonly repo: Repo["Service"]
  readonly head: string
  readonly commits: HashSet.HashSet<string>
}) => {
  const { pkg, repo, head, commits } = input
  const graphs = MutableHashMap.empty<string, ReadonlyArray<ReadonlyArray<string>>>()
  const snapshots = MutableHashMap.empty<string, ReadonlyArray<FingerprintSource>>()
  const parsedByText = MutableHashMap.empty<string, ReadonlyArray<FingerprintSource>>()
  let activeFile = ""
  const clearFileCache = (file: string): void => {
    if (file === activeFile) return
    activeFile = file
    MutableHashMap.clear(graphs)
    MutableHashMap.clear(snapshots)
    MutableHashMap.clear(parsedByText)
  }
  const readGraph = Effect.fn("Docs.readFileHistory")(function* (location: {
    readonly start: string
    readonly file: string
  }): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, RepoError> {
    const { start, file } = location
    const key = `${start}:${file}`
    const cached = MutableHashMap.get(graphs, key)
    if (O.isSome(cached)) return cached.value
    const answer = yield* repo.run("git", [
      "rev-list",
      "--parents",
      "--full-history",
      "--simplify-merges",
      start,
      "--",
      file
    ])
    if (answer.code !== 0) return yield* RepoError.make({ path: file, message: answer.stderr })
    const graph = A.map(linesOf(answer.stdout), Str.split(" "))
    MutableHashMap.set(graphs, key, graph)
    return graph
  })
  const parseSnapshot = Effect.fnUntraced(function* (input: {
    readonly key: string
    readonly current: string
    readonly text: string
  }): Effect.fn.Return<ReadonlyArray<FingerprintSource>, RepoError> {
    const reused = MutableHashMap.get(parsedByText, input.text)
    if (O.isSome(reused)) return reused.value
    const parsed = yield* Effect.try({
      try: () => historicalFingerprints({ pkg, root: repo.root, file: input.current, text: input.text }),
      catch: (cause) => RepoError.make({ path: input.key, message: Formatter.format(cause) })
    })
    MutableHashMap.set(parsedByText, input.text, parsed)
    return parsed
  })
  const readSnapshot = Effect.fn("Docs.readFingerprintSnapshot")(function* (input: {
    readonly commit: string
    readonly at: string
    readonly current: string
  }): Effect.fn.Return<ReadonlyArray<FingerprintSource>, RepoError> {
    const key = `${input.commit}:${input.at}`
    const cacheKey = `${key}:${input.current}`
    const cached = MutableHashMap.get(snapshots, cacheKey)
    if (O.isSome(cached)) return cached.value
    const answer = yield* repo.run("git", ["show", key])
    const parsed =
      answer.code === 0
        ? yield* parseSnapshot({ key, current: input.current, text: answer.stdout })
        : A.empty<FingerprintSource>()
    MutableHashMap.set(snapshots, cacheKey, parsed)
    return parsed
  })
  const movesOf = Effect.fn("Docs.readFileMoves")(function* (
    args: ReadonlyArray<string>
  ): Effect.fn.Return<MutableHashMap.MutableHashMap<string, string>, RepoError> {
    const answer = yield* repo.run("git", args)
    if (answer.code !== 0) return yield* RepoError.make({ path: pkg.dir, message: answer.stderr })
    const fields = gitPaths(answer.stdout)
    const moves = function* (): IterableIterator<readonly [string, string]> {
      for (let index = 0; index < fields.length;) {
        const status = fields[index] ?? ""
        const old = fields[index + 1]
        const next = fields[index + 2]
        if (Str.startsWith("R")(status) && old !== undefined && next !== undefined) {
          yield [next, old]
          index += 3
        } else {
          index += 2
        }
      }
    }
    return MutableHashMap.fromIterable(moves())
  })
  const headOf = (graph: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<string> =>
    A.head(graph).pipe(O.flatMap(A.head), O.toArray)
  let staged = O.none<MutableHashMap.MutableHashMap<string, string>>()
  const fileAtHead = Effect.fn("Docs.fileAtHead")(function* (file: string): Effect.fn.Return<string, RepoError> {
    if (O.isNone(staged)) {
      const moves = yield* movesOf(["diff", "--cached", "--find-renames", "--name-status", "-z", head, "--", pkg.dir])
      staged = O.some(moves)
    }
    return staged.pipe(
      O.flatMap((paths) => MutableHashMap.get(paths, file)),
      O.getOrElse(() => file)
    )
  })
  // File-limited history ends at a rename. Continue from its old path in the parent tree.
  const beforeRename = Effect.fn("Docs.beforeRename")(function* (tip: {
    readonly commit: string
    readonly file: string
  }): Effect.fn.Return<O.Option<{ readonly start: string; readonly file: string }>, RepoError> {
    const previous = yield* repo.run("git", ["rev-parse", "--verify", "--quiet", `${tip.commit}^`])
    if (previous.code !== 0) return O.none()
    const start = Str.trim(previous.stdout)
    const moves = yield* movesOf([
      "diff-tree",
      "--no-commit-id",
      "-r",
      "--find-renames",
      "--name-status",
      "-z",
      start,
      tip.commit,
      "--",
      pkg.dir
    ])
    return moves.pipe(
      MutableHashMap.get(tip.file),
      O.map((file) => ({ start, file }))
    )
  })
  // The block as this commit held it at this path, when the commit still has it with the same text.
  const blockAt = Effect.fnUntraced(function* (input: {
    readonly source: FingerprintSource
    readonly blockText: string
    readonly commit: string
    readonly file: string
  }): Effect.fn.Return<O.Option<FingerprintSource>, RepoError> {
    const snapshot = yield* readSnapshot({ commit: input.commit, at: input.file, current: input.source.file })
    return O.filter(A.findFirst(snapshot, sameExport(input.source)), (candidate) =>
      O.exists(candidate.block, (block) => block.text === input.blockText)
    )
  })
  // Where the walk goes after a commit that held the block: its other parents, or across the rename that began this
  // path's history. None when the history ends there.
  const afterFound = Effect.fnUntraced(function* (input: {
    readonly graph: ReadonlyArray<ReadonlyArray<string>>
    readonly commit: string
    readonly file: string
  }): Effect.fn.Return<O.Option<Walk>, RepoError> {
    const { graph, commit, file } = input
    const pending = A.findFirst(graph, (row) => row[0] === commit).pipe(O.map(A.drop(1)), O.getOrElse(A.empty<string>))
    if (A.isReadonlyArrayNonEmpty(pending)) return O.some({ file, graph, pending })
    const old = yield* beforeRename({ commit, file })
    if (O.isNone(old)) return O.none()
    const renamed = yield* readGraph(old.value)
    return O.some({ file: old.value.file, graph: renamed, pending: headOf(renamed) })
  })
  return Effect.fn("Docs.historicalBaseline")(function* (input: {
    readonly source: FingerprintSource
    readonly savedAt: (file: string) => O.Option<string>
  }): Effect.fn.Return<O.Option<string>, RepoError> {
    const { source, savedAt } = input
    if (O.isNone(source.block)) return O.none()
    clearFileCache(source.file)
    const blockText = source.block.value.text
    let file = yield* fileAtHead(source.file)
    let graph = yield* readGraph({ start: head, file })
    let pending = headOf(graph)
    let baseline = O.none<string>()
    while (A.isReadonlyArrayNonEmpty(pending)) {
      const [commit, ...rest] = pending
      const found = yield* blockAt({ source, blockText, commit, file })
      if (O.isNone(found)) {
        pending = rest
        continue
      }
      const saved = HashSet.has(commits, commit) ? O.none<string>() : savedAt(file)
      if (O.isSome(saved)) return saved
      baseline = O.some(found.value.code)
      const next = yield* afterFound({ graph, commit, file })
      if (O.isNone(next)) break
      file = next.value.file
      graph = next.value.graph
      pending = next.value.pending
    }
    return yield* O.match(baseline, {
      onNone: () => Effect.succeed(O.none<string>()),
      onSome: (code) => Effect.asSome(repo.sha256(encoder.encode(code)))
    })
  })
}

interface StaleOptions {
  readonly pkg: DocPackage
  readonly seed: boolean
  readonly write: boolean
  readonly reviewed: ReadonlyArray<string>
  readonly preview?: boolean
}

interface PackageQueue {
  readonly candidates: ReadonlyArray<FingerprintSource>
  readonly output: string
  readonly missing: boolean
  readonly written: boolean
  readonly update: O.Option<{ readonly before: string; readonly after: string }>
}

type LedgerState = Pick<Ledger, "base" | "exports">

interface QueueRow {
  readonly row: readonly [string, string]
  readonly source: FingerprintSource
  readonly candidate: boolean
  readonly acknowledged: boolean
}

const emptyLedger: LedgerState = { base: null, exports: R.empty<string, string>() }

const openLedger = Effect.fn("Docs.openLedger")(function* (input: {
  readonly file: string
  readonly output: string
}): Effect.fn.Return<{ readonly original: string; readonly ledger: LedgerState }, RepoError, Repo> {
  const repo = yield* Repo
  const original = yield* repo.text(input.file)
  const ledger = yield* LedgerJson.decodeEffect(original).pipe(
    Effect.mapError((cause) => RepoError.make({ path: input.output, message: cause.message }))
  )
  return { original, ledger }
})

const resolvedHead = Effect.fn("Docs.resolvedHead")(function* (): Effect.fn.Return<string | null, RepoError, Repo> {
  const repo = yield* Repo
  const resolved = yield* repo.run("git", ["rev-parse", "--verify", "--quiet", "HEAD"])
  return resolved.code === 0 ? Str.trim(resolved.stdout) : null
})

// The recorded code digest a source is compared with: the ledger's own entry when it can be trusted as is,
// otherwise the code that stood beside this documentation block in history.
const previousCode = (input: {
  readonly source: FingerprintSource
  readonly block: string
  readonly seed: boolean
  readonly changed: HashSet.HashSet<string>
  readonly history: O.Option<ReturnType<typeof historicalBaseline>>
  readonly savedAt: (file: string) => O.Option<string>
}): Effect.Effect<O.Option<string>, RepoError> => {
  const { source, history, savedAt } = input
  const savedCode = savedAt(source.file)
  const trusted = O.isSome(savedCode) && !HashSet.has(input.changed, source.file)
  if (input.seed || input.block === "-" || O.isNone(history) || trusted) return Effect.succeed(savedCode)
  return history.value({ source, savedAt })
}

const queueRow = Effect.fnUntraced(function* (input: {
  readonly pkg: DocPackage
  readonly ledger: LedgerState
  readonly seed: boolean
  readonly reviewed: ReadonlyArray<string>
  readonly changed: HashSet.HashSet<string>
  readonly history: O.Option<ReturnType<typeof historicalBaseline>>
  readonly source: FingerprintSource
}): Effect.fn.Return<QueueRow, RepoError, Repo> {
  const { pkg, ledger, source } = input
  const repo = yield* Repo
  const code = yield* repo.sha256(encoder.encode(source.code))
  const block = yield* O.match(source.block, {
    onNone: () => Effect.succeed("-"),
    onSome: ({ text }) => repo.sha256(encoder.encode(text))
  })
  const moduleAt = (file: string) =>
    moduleOf({
      packageName: pkg.name,
      exports: pkg.exports,
      underSrc: Str.slice(`${pkg.dir}/src/`.length)(file)
    }).moduleName
  const savedAt = (file: string) => {
    const id =
      file === source.file ? source.id : Str.replace(`:${moduleAt(source.file)}.`, `:${moduleAt(file)}.`)(source.id)
    return R.get(ledger.exports, id).pipe(O.filter(Str.endsWith(`:${block}`)), O.map(Str.slice(0, 64)))
  }
  const previous = yield* previousCode({ ...input, block, savedAt })
  const stale = O.exists(previous, (prior) => block !== "-" && prior !== code)
  const acknowledged = stale && A.contains(input.reviewed, source.id)
  const candidate = stale && !acknowledged
  const fingerprint = candidate ? `${O.getOrElse(previous, () => code)}:${block}` : `${code}:${block}`
  return { row: [source.id, fingerprint] as const, source, candidate, acknowledged }
})

// The ledger text these rows give. The recorded base moves to HEAD whenever an entry changes or is acknowledged.
const ledgerText = Effect.fn("Docs.ledgerText")(function* (input: {
  readonly exists: boolean
  readonly ledger: LedgerState
  readonly current: ReadonlyArray<QueueRow>
  readonly head: string | null
  readonly output: string
}): Effect.fn.Return<string, RepoError> {
  const { ledger, current } = input
  const data = R.fromEntries(
    A.sort(
      A.map(current, (one) => one.row),
      byId
    )
  )
  const unchanged = S.toEquivalence(Ledger.fields.exports)(ledger.exports, data)
  const keepBase = input.exists && unchanged && !A.some(current, (row) => row.acknowledged)
  const encoded = yield* LedgerJson.encodeEffect(
    Ledger.make({ base: keepBase ? ledger.base : input.head, exports: data })
  ).pipe(Effect.mapError((cause) => RepoError.make({ path: input.output, message: cause.message })))
  return `${encoded}\n`
})

const refuseUnknownIds = Effect.fn("Docs.refuseUnknownIds")(function* (input: {
  readonly reviewed: ReadonlyArray<string>
  readonly sources: ReadonlyArray<FingerprintSource>
  readonly output: string
}): Effect.fn.Return<void, RepoError> {
  const absent = A.filter(input.reviewed, (id) => !A.some(input.sources, (source) => source.id === id))
  if (A.isReadonlyArrayNonEmpty(absent))
    return yield* RepoError.make({
      path: input.output,
      message: `no documented export has these IDs: ${A.join(absent, ", ")}`
    })
})

// A plain read leaves the ledger alone. A seed, a write or a preview computes its next text.
const recordsLedger = (input: StaleOptions): boolean => input.seed || input.write || input.preview === true

// A preview reports the update without writing it.
const saveLedger = Effect.fn("Docs.saveLedger")(function* (input: {
  readonly queue: PackageQueue
  readonly seed: boolean
  readonly write: boolean
  readonly file: string
  readonly original: string
  readonly ledger: Parameters<typeof ledgerText>[0]
}): Effect.fn.Return<PackageQueue, RepoError, Repo | FileSystem.FileSystem> {
  const { file, seed } = input
  const text = yield* ledgerText(input.ledger)
  if (text === input.original) return input.queue
  const update = O.some({ before: input.original, after: text })
  const written = (seed || input.write) && (yield* writeLedger({ file, text, seed }))
  return { ...input.queue, written, update }
})

const readQueue = Effect.fn("Docs.readQueue")(function* (
  input: StaleOptions
): Effect.fn.Return<PackageQueue, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const { pkg, seed, write, reviewed } = input
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const output = `${pkg.dir}/ledgers/docs-reviewed.json`
  const file = repo.join(repo.root, output)
  const exists = yield* repo.exists(file)
  // Seeding needs a missing ledger, and every other mode needs an existing one.
  if (exists === seed) return { candidates: [], output, missing: !exists, written: false, update: O.none() }

  const { original, ledger } = exists ? yield* openLedger({ file, output }) : { original: "", ledger: emptyLedger }
  const head = yield* resolvedHead()
  const changed = yield* changedSince({ pkg, base: ledger.base, head })
  const sources = yield* extractor.fingerprintSources(pkg)
  const history = head === null ? O.none() : O.some(historicalBaseline({ pkg, repo, head, commits: changed.commits }))
  const current = yield* Effect.forEach(
    sources,
    (source) => queueRow({ pkg, ledger, seed, reviewed, changed: changed.paths, history, source }),
    { concurrency: 1 }
  )
  yield* refuseUnknownIds({ reviewed, sources, output })
  const candidates = A.map(
    A.filter(current, (one) => one.candidate),
    ({ source }) => source
  )
  const queue: PackageQueue = { candidates, output, missing: false, written: false, update: O.none() }
  if (!recordsLedger(input)) return queue
  return yield* saveLedger({ queue, seed, write, file, original, ledger: { exists, ledger, current, head, output } })
})

/**
 * Reads one package's review queue or serializes a scoped update of its acknowledgments.
 *
 * @category programs
 */
export const stalePackage = Effect.fn("Docs.stalePackage")(function* (
  input: StaleOptions
): Effect.fn.Return<PackageQueue, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  if (!input.write) return yield* readQueue(input)
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const directory = repo.join(repo.root, input.pkg.dir, ".data", "docs")
  const lock = repo.join(directory, "review.lock")
  yield* fs.makeDirectory(directory, { recursive: true }).pipe(Effect.mapError(RepoError.fromPathError(lock)))
  return yield* Effect.acquireUseRelease(
    fs.makeDirectory(lock).pipe(
      Effect.retry({
        while: (cause) => alreadyExists(cause.reason),
        times: 600,
        schedule: Schedule.spaced("100 millis")
      }),
      Effect.mapError(RepoError.fromPathError(lock))
    ),
    () => readQueue(input),
    () =>
      fs
        .remove(lock)
        .pipe(Effect.ignore({ log: "Warn", message: "The documentation review lock could not be released" }))
  )
})

/** Resolve a package name or directory to one queue. With no selector, visit every package. */
const queuePackages = Effect.fn("Docs.queuePackages")(function* (
  asked: O.Option<string>
): Effect.fn.Return<ReadonlyArray<DocPackage>, RepoError, Repo | DocExtractor> {
  const extractor = yield* DocExtractor
  const packages = yield* extractor.packages
  if (O.isNone(asked)) return packages

  const repo = yield* Repo
  const name = asked.value
  const path = repo.relative(repo.resolve(name), repo.root)
  const chosen = A.filter(packages, (pkg) => pkg.dir === path || pkg.dir === name || pkg.name === name)
  if (chosen.length === 1) return chosen
  return yield* RepoError.make({
    path: name,
    message: "give the folder or name of one package under apps/ or packages/"
  })
})

/**
 * Runs the documentation queue for one package or every package, with writes explicitly scoped to a review.
 *
 * @category programs
 */
export const docsStale = Effect.fn("Docs.stale")(function* (input: {
  readonly asked: O.Option<string>
  readonly seed: boolean
  readonly write: boolean
  readonly reviewed: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const { asked, seed, write, reviewed } = input
  if ((write && (O.isNone(asked) || seed)) || (!write && A.isReadonlyArrayNonEmpty(reviewed)))
    return yield* RepoError.make({
      path: "docs stale",
      message: "--write needs --package and cannot be combined with --seed. --reviewed needs --write."
    })
  const chosen = yield* queuePackages(asked)
  const queue = yield* Effect.forEach(chosen, (pkg) => stalePackage({ pkg, seed, write, reviewed }), { concurrency: 1 })
  const lines = A.flatMap(queue, (pkg) => [
    ...(pkg.written ? [out(`docs stale  wrote ${pkg.output}`)] : []),
    ...(pkg.missing ? [out(`docs stale  missing ${pkg.output}. Run with --seed to initialize it.`)] : []),
    ...A.map(pkg.candidates, (item) => out(`${item.file}:${item.line}  ${item.id}`))
  ])
  return A.isReadonlyArrayEmpty(lines) ? [out("docs stale  no changed code with unchanged documentation")] : lines
})
