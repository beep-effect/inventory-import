/**
 * `vendor alchemy repin <commit> [--no-full-check] [--no-local-proof]`: moves the Alchemy packages this repository
 * keeps as files to another commit of the library. Passing `main` resolves the tip of its main branch, and
 * `pr:<number>` the head of one of its pull requests (`pr:<number>:<commit>` names that pull request's commit). The move
 * stops at the first failed operation.
 *
 * **Details**
 *
 * 1. the build of the commit, every package the roots need, each checked against the SHA-256 its address states; a
 *    package that names a sibling written back out with one edit to its manifest (`manifestEdit`), the rest kept as
 *    the registry's bytes; then the files and `sources.json` replaced, and the packages new or gone said;
 * 2. the root's `overrides` and the version every workspace asks for;
 * 3. `beep patches carry`; 4. `bun install`; 5. each file's hash into `bun.lock`; 6. the README's part that names the
 *    pin; 7. the check; 8. an install of a copy of the tree refused the registry; 9. `beep patches check` and `prove`;
 * 10. `bun run check:full -- --force`, unless `--no-full-check`. `--no-local-proof` leaves out 9 and 10, for CI to run
 *    (`patches:prove` and the full check are its laws) while local checks are off.
 *
 * A step from 1 to 9 that fails puts every file it changed back as it was, and runs `bun install` again once
 * `bun install` had run. A failing full check leaves the pin moved and says which files to restore; a move that passed
 * says the same line, to leave it. The move starts only when every file it rewrites is as committed. Nothing is
 * committed.
 *
 * The archive a rewritten package is kept as is the script's byte for byte up to its deflate stream, which is the
 * `Deflate` service's (`Deflate.service.ts` says how it differs).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import type * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as FileSystem from "effect/FileSystem"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { UnknownValue } from "@beep/schema/Wire"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { readRemoteRefs, readStatusEntries } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { PullRequestNumber } from "./Alchemy.schema.ts"
import { Pin, PinnedPackage, TarMember } from "./Alchemy.schema.ts"
import { alchemyCheck, integrityOf, readPin, workspaceManifests } from "./AlchemyCheck.check.ts"
import { inTerminal, installWithoutRegistry } from "./AlchemyInstall.task.ts"
import {
  PinTarget,
  addressSha256,
  library,
  lockWritten,
  manifestEdit,
  needs,
  overridesWritten,
  pinTarget,
  pinnedFile,
  pythonJson,
  readmeMissing,
  readmeWritten,
  roots,
  vendorFolder,
  workspaceWritten
} from "./AlchemyPin.rules.ts"
import { AlchemyRegistry } from "./AlchemyRegistry.service.ts"
import { gzipFramed, tarArchive, tarFilesLeavingLinks } from "./AlchemyTar.rules.ts"
import { Deflate } from "./Deflate.service.ts"
import type { RefusingProxy } from "./RefusingProxy.service.ts"

const cli = "packages/tooling/tool/cli/src/bin.main.ts"
const encoder = new TextEncoder()
const decoder = new TextDecoder()

/** Everything a move needs. */
type Needs =
  | Repo
  | Digest.Digest
  | FileSystem.FileSystem
  | ChildProcessSpawner.ChildProcessSpawner
  | RefusingProxy
  | AlchemyRegistry
  | Deflate

const stop = (message: string) => RepoError.make({ path: vendorFolder, message })

/** One package fetched: its address, the registry's bytes, its members and its manifest. */
interface Fetched {
  readonly name: string
  readonly address: string
  readonly data: Uint8Array
  readonly members: ReadonlyArray<TarMember>
  readonly raw: string
  readonly manifest: unknown
}

/** The manifest entry in a registry tarball. */
const manifestMember = (members: ReadonlyArray<TarMember>): O.Option<TarMember> =>
  A.findFirst(members, (member) => member.name === "package/package.json")

/** The version a manifest states. */
const versionOf = (manifest: unknown): string =>
  S.is(S.Struct({ version: S.String }))(manifest) ? manifest.version : ""

/** One package's build: downloaded, held to the hash its address names, unpacked, and its manifest read. */
const fetchOne = Effect.fn("AlchemyRepin.fetchOne")(function* ({
  name,
  address
}: {
  readonly name: string
  readonly address: string
}): Effect.fn.Return<Fetched, RepoError, AlchemyRegistry | Deflate | Repo> {
  const registryService = yield* AlchemyRegistry
  const deflate = yield* Deflate
  const repo = yield* Repo
  const data = yield* registryService.download({ address, name })
  const sha256 = yield* repo.sha256(data)
  if (!O.contains(addressSha256(address), sha256))
    return yield* stop(`${address}: the bytes are not the ones its address names`)
  const tar = yield* deflate.gunzip({ bytes: data, what: address })
  const { members, links } = yield* Result.match(tarFilesLeavingLinks(tar), {
    onFailure: (why) => Effect.fail(stop(`${name}: ${why}`)),
    onSuccess: Effect.succeed
  })
  yield* Effect.forEach(
    links,
    (link) => Console.error(`  ${name}: left out the symbolic link ${link}, as npm pack does`),
    { concurrency: 1, discard: true }
  )
  const member = manifestMember(members)
  if (O.isNone(member) || O.isNone(member.value.content))
    return yield* stop(`${name}: its archive holds no package/package.json`)
  const raw = decoder.decode(member.value.content.value)
  const manifest = yield* UnknownValue.FromJson.decodeEffect(raw).pipe(
    Effect.mapError(() => stop(`${name}: its package.json is not JSON`))
  )
  return { name, address, data, members, raw, manifest }
})

/** The fetching the first step does: every package the roots need, from the stack the script kept, each read once. */
const fetchAll = Effect.fn("AlchemyRepin.fetchAll")(function* (
  commit: string
): Effect.fn.Return<ReadonlyArray<Fetched>, RepoError, AlchemyRegistry | Deflate | Repo | Digest.Digest> {
  const registryService = yield* AlchemyRegistry
  const addresses = MutableHashMap.empty<string, string>()
  const waiting: Array<readonly [string, O.Option<string>]> = A.map(roots, (name) => [name, O.none()] as const)
  return yield* Stream.runCollect(
    Stream.unfold(
      undefined,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        readonly [Fetched, undefined] | undefined,
        RepoError,
        AlchemyRegistry | Deflate | Repo
      > {
        for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
          const [name, named] = next
          const before = MutableHashMap.get(addresses, name)
          if (O.isSome(before)) {
            if (O.isSome(named) && before.value !== named.value)
              return yield* stop(`${name}: two packages name two builds of it`)
            continue
          }
          const address = O.isSome(named) ? named.value : yield* registryService.tarballAddress({ name, commit })
          const one = yield* fetchOne({ name, address })
          MutableHashMap.set(addresses, name, address)
          waiting.push(...A.map(needs(one.manifest), ([sibling, spec]) => [sibling, O.some(spec)] as const))
          return [one, undefined] as const
        }
        return undefined
      })
    )
  )
})

/** Step 1: replaces the files and `sources.json` with the build of one commit, and returns the new pin. */
const fetchPin = Effect.fn("AlchemyRepin.fetchPin")(function* ({
  commit,
  pullRequest,
  pinnedOn
}: {
  readonly commit: string
  readonly pullRequest: O.Option<PullRequestNumber>
  readonly pinnedOn: DateTime.Utc
}): Effect.fn.Return<Pin, RepoError, AlchemyRegistry | Deflate | Repo | Digest.Digest> {
  const repo = yield* Repo
  const deflate = yield* Deflate
  const folder = repo.join(repo.root, vendorFolder)
  const sourcesFile = repo.join(folder, "sources.json")
  const all = yield* fetchAll(commit)
  const fetched = A.sort(
    all,
    Order.mapInput(Order.String, (entry: Fetched) => entry.name)
  )
  const before = (yield* repo.exists(sourcesFile))
    ? A.map((yield* repo.json(Pin)(sourcesFile)).packages, (source) => source.package)
    : []
  const alchemyVersion = A.findFirst(fetched, (entry) => entry.name === "alchemy").pipe(
    O.map((entry) => versionOf(entry.manifest)),
    O.getOrElse(() => "")
  )
  const kept = yield* Effect.forEach(
    fetched,
    Effect.fnUntraced(function* (entry): Effect.fn.Return<
      { readonly source: PinnedPackage; readonly bytes: Uint8Array },
      RepoError,
      Repo | Deflate
    > {
      const edit = yield* Result.match(
        manifestEdit({
          name: entry.name,
          raw: entry.raw,
          commit,
          versionOf: (sibling) =>
            A.findFirst(fetched, (other) => other.name === sibling).pipe(
              O.map((other) => versionOf(other.manifest)),
              O.getOrElse(() => alchemyVersion)
            )
        }),
        { onFailure: (why) => Effect.fail(stop(why)), onSuccess: Effect.succeed }
      )
      const body = encoder.encode(edit.raw)
      const rewritten = A.map(entry.members, (member) =>
        member.name === "package/package.json"
          ? TarMember.make(Struct.assign(member, { size: body.length, content: O.some(body) }))
          : member
      )
      const raw = edit.rewritten === 0 ? new Uint8Array(0) : tarArchive(rewritten)
      const bytes = edit.rewritten === 0 ? entry.data : gzipFramed({ raw, deflated: yield* deflate.deflateRaw(raw) })
      const source = PinnedPackage.make({
        package: entry.name,
        version: versionOf(entry.manifest),
        license: licenceOf(entry.manifest),
        file: pinnedFile(entry.name, commit),
        bytes: bytes.length,
        sha256: yield* repo.sha256(bytes),
        registryAddress: entry.address,
        registryBytes: entry.data.length,
        addressesRewritten: edit.rewritten
      })
      return { source, bytes }
    }),
    { concurrency: 1 }
  )
  const pin = Pin.make({ commit, pullRequest, pinnedOn, packages: A.map(kept, ({ source }) => source) })
  // Every package was read and rewritten without a refusal: only now do the files here change.
  const old = yield* repo.entries(folder)
  yield* Effect.forEach(
    A.filter(old, (entry) => Str.endsWith(".tgz")(entry.name)),
    (entry) => repo.remove(entry.path),
    { concurrency: 1, discard: true }
  )
  yield* Effect.forEach(kept, ({ source, bytes }) => repo.writeBytes(repo.join(folder, source.file), bytes), {
    concurrency: 1,
    discard: true
  })
  const encoded = yield* Pin.encodeEffect(pin).pipe(
    Effect.mapError(() => stop("sources.json: the pin does not encode"))
  )
  yield* repo.write(sourcesFile, `${pythonJson({ value: encoded, indent: 2 })}\n`)
  const now = A.map(pin.packages, (source) => source.package)
  yield* Effect.forEach(
    A.sort(
      A.filter(now, (name) => !A.contains(before, name)),
      Order.String
    ),
    (name) => Console.error(`  new since the last pin: ${name}`),
    { concurrency: 1, discard: true }
  )
  yield* Effect.forEach(
    A.sort(
      A.filter(before, (name) => !A.contains(now, name)),
      Order.String
    ),
    (name) => Console.error(`  gone since the last pin: ${name}`),
    { concurrency: 1, discard: true }
  )
  return pin
})

/** A manifest's licence, as `manifest.get("license")` read it: a text, or nothing. */
const licenceOf = (manifest: unknown): string | null =>
  S.is(S.Struct({ license: S.String }))(manifest) ? manifest.license : null

/** Step 2: the root's `overrides` name the new files, and the root and every workspace ask for the new version. */
const wire = Effect.fn("AlchemyRepin.wire")(function* (pin: Pin): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const rootFile = repo.join(repo.root, "package.json")
  const written = overridesWritten({ raw: yield* repo.text(rootFile), pin })
  if (Result.isFailure(written)) return yield* stop(written.failure)
  const rootWritten = workspaceWritten({ raw: written.success, pin })
  yield* UnknownValue.FromJson.decodeEffect(rootWritten).pipe(
    Effect.mapError(() => stop("package.json: not JSON once rewritten"))
  )
  yield* repo.write(rootFile, rootWritten)
  if (rootWritten !== written.success) yield* Console.error("  package.json: asks for the new build")
  const paths = yield* workspaceManifests
  yield* Effect.forEach(
    paths,
    Effect.fnUntraced(function* (path): Effect.fn.Return<void, RepoError, Repo> {
      const file = repo.join(repo.root, path)
      const raw = yield* repo.text(file)
      const changed = workspaceWritten({ raw, pin })
      if (changed === raw) return
      yield* UnknownValue.FromJson.decodeEffect(changed).pipe(
        Effect.mapError(() => stop(`${path}: not JSON once rewritten`))
      )
      yield* repo.write(file, changed)
      yield* Console.error(`  ${path}: asks for the new build`)
    }),
    { concurrency: 1, discard: true }
  )
})

/** Step 5: `bun install` keeps the hash it already has for a local file, even when the file's bytes changed. */
const writeLockHashes = Effect.fn("AlchemyRepin.writeLockHashes")(function* (
  pin: Pin
): Effect.fn.Return<void, RepoError, Repo | Digest.Digest> {
  const repo = yield* Repo
  const lockFile = repo.join(repo.root, "bun.lock")
  const start = yield* repo.text(lockFile)
  const lock = yield* Effect.reduce(
    pin.packages,
    () => start,
    Effect.fnUntraced(function* (
      text: string,
      source: PinnedPackage
    ): Effect.fn.Return<string, RepoError, Digest.Digest> {
      const bytes = yield* repo.bytes(repo.join(repo.root, vendorFolder, source.file))
      const integrity = yield* integrityOf(bytes)
      const done = lockWritten({ lock: text, source, integrity })
      if (done.count === 0)
        yield* Console.error(`  ${source.package}: no workspace asks for it, so it is not in bun.lock`)
      return done.lock
    })
  )
  yield* repo.write(lockFile, lock)
})

/** Step 6: the README's part that names the pin. */
const writeReadme = Effect.fn("AlchemyRepin.writeReadme")(function* (
  pin: Pin
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const file = repo.join(repo.root, vendorFolder, "README.md")
  const written = readmeWritten({ text: yield* repo.text(file), pin })
  if (O.isNone(written)) return yield* stop(readmeMissing)
  yield* repo.write(file, written.value)
})

/** A tool run in the terminal from the root, which stops the move when it fails. */
const ran = Effect.fn("AlchemyRepin.ran")(function* (
  command: ReadonlyArray<string>
): Effect.fn.Return<void, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const repo = yield* Repo
  const code = yield* inTerminal({ command: command[0] ?? "", args: A.drop(command, 1), cwd: repo.root })
  if (code !== 0) return yield* stop(`\`${A.join(command, " ")}\` failed.`)
})

/**
 * Every file a move may change, from the root: the kept files and their list, the page, the lockfile, the manifests,
 * and the patches, whose headers and whose file for bun name the kept file they apply to.
 */
const pinFiles = Effect.gen(function* () {
  const repo = yield* Repo
  const kept = yield* repo.entries(repo.join(repo.root, vendorFolder))
  const patches = yield* repo.entries(repo.join(repo.root, "packages/patches"))
  const nested = yield* Effect.forEach(
    A.filter(patches, (entry) => entry.directory),
    (entry) =>
      Effect.map(repo.entries(entry.path), (inner) =>
        A.filter(inner, (file) => !file.directory && Str.endsWith(".patch")(file.name))
      ),
    { concurrency: 1 }
  )
  const relative = (path: string) => repo.relative(path, repo.root)
  return [
    "package.json",
    "bun.lock",
    `${vendorFolder}/README.md`,
    `${vendorFolder}/sources.json`,
    ...A.sort(
      A.map(
        A.filter(kept, (entry) => Str.endsWith(".tgz")(entry.name)),
        (entry) => relative(entry.path)
      ),
      Order.String
    ),
    ...(yield* workspaceManifests),
    ...A.sort(
      A.map(
        A.filter(patches, (entry) => !entry.directory && Str.endsWith(".patch")(entry.name)),
        (entry) => relative(entry.path)
      ),
      Order.String
    ),
    ...A.sort(
      A.map(A.flatten(nested), (entry) => relative(entry.path)),
      Order.String
    )
  ]
})

/** The bytes of each file a move may change, as they are now. */
const snapshot = Effect.gen(function* () {
  const repo = yield* Repo
  const files = yield* pinFiles
  return yield* Effect.forEach(
    files,
    (path) => Effect.map(repo.bytes(repo.join(repo.root, path)), (bytes) => ({ path, bytes })),
    { concurrency: 4 }
  )
})

type Snapshot = ReadonlyArray<{ readonly path: string; readonly bytes: Uint8Array }>

const sameBytes = ({ one, other }: { readonly one: Uint8Array; readonly other: Uint8Array }): boolean =>
  one.length === other.length && A.every(A.fromIterable(one), (byte, index) => byte === other[index])

/** The files that differ from the snapshot, or are new or gone since, from the root, sorted. */
const changedSince = Effect.fn("AlchemyRepin.changedSince")(function* (
  before: Snapshot
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const now = yield* snapshot
  const paths = A.dedupe([...A.map(before, ({ path }) => path), ...A.map(now, ({ path }) => path)])
  return A.sort(
    A.filter(paths, (path) => {
      const one = A.findFirst(before, (file) => file.path === path)
      const other = A.findFirst(now, (file) => file.path === path)
      return !(O.isSome(one) && O.isSome(other) && sameBytes({ one: one.value.bytes, other: other.value.bytes }))
    }),
    Order.String
  )
})

/** Every file as the snapshot had it: a kept file that is new removed, every other written back where it differs. */
const putBack = Effect.fn("AlchemyRepin.putBack")(function* (
  before: Snapshot
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const kept = yield* repo.entries(repo.join(repo.root, vendorFolder))
  yield* Effect.forEach(
    A.filter(
      kept,
      (entry) =>
        Str.endsWith(".tgz")(entry.name) && !A.some(before, ({ path }) => path === repo.relative(entry.path, repo.root))
    ),
    (entry) => repo.remove(entry.path),
    { concurrency: 1, discard: true }
  )
  yield* Effect.forEach(
    before,
    Effect.fnUntraced(function* ({ path, bytes }): Effect.fn.Return<void, RepoError, Repo> {
      const file = repo.join(repo.root, path)
      const there = yield* repo.exists(file)
      const now = there ? yield* repo.bytes(file) : new Uint8Array(0)
      if (!there || !sameBytes({ one: now, other: bytes })) yield* repo.writeBytes(file, bytes)
    }),
    { concurrency: 1, discard: true }
  )
})

/** The files among these, or under them, that differ from the last commit or are not in it. */
const uncommitted = Effect.fn("AlchemyRepin.uncommitted")(function* (
  paths: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", ["status", "--porcelain", "-z", "--", ...paths])
  if (listed.code !== 0) return yield* stop(`git status failed: ${Str.trim(listed.stderr)}`)
  const entries = yield* readStatusEntries(listed.stdout)
  return A.sort(
    A.map(entries, (entry) => entry.path),
    Order.String
  )
})

/** The commit one of the library's refs names: the head of `main`, or of a pull request. */
const headOf = Effect.fn("AlchemyRepin.headOf")(function* ({
  ref,
  named
}: {
  readonly ref: string
  readonly named: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["ls-remote", library, ref])
  if (answer.code !== 0) return yield* stop(`git ls-remote ${library} failed: ${Str.trim(answer.stderr)}`)
  const refs = yield* readRemoteRefs(answer.stdout)
  return yield* A.head(refs).pipe(
    O.map((one) => one.commit),
    Effect.fromOption,
    Effect.mapError(() => stop(`${library}: no ${named} was listed`))
  )
})

/** The commit a move pins, and the pull request it comes from when it is not a commit of `main`. */
interface Resolved {
  readonly commit: string
  readonly pullRequest: O.Option<PullRequestNumber>
}

/** A pull request's commit: the one named, or its head; a named commit that is no longer the head is said. */
const pullRequestCommit = Effect.fn("AlchemyRepin.pullRequestCommit")(function* ({
  number,
  commit
}: Data.TaggedEnum.Value<PinTarget, "PullRequest">): Effect.fn.Return<Resolved, RepoError, Repo> {
  const head = yield* headOf({ ref: `refs/pull/${number}/head`, named: `pull request #${number}` })
  const asked = O.getOrElse(commit, () => head)
  if (!Str.startsWith(asked)(head))
    yield* Console.error(
      `Pull request #${number}'s head is now ${Str.slice(0, 7)(head)}; pinning ${asked}, as asked. ${library}/pull/${number}`
    )
  return { commit: asked, pullRequest: O.some(number) }
})

/** What a move is asked for, resolved to a commit. */
const resolved = (target: PinTarget): Effect.Effect<Resolved, RepoError, Repo> =>
  PinTarget.$match(target, {
    Main: (): Effect.Effect<Resolved, RepoError, Repo> =>
      Effect.map(headOf({ ref: "refs/heads/main", named: "main branch" }), (commit): Resolved => ({
        commit,
        pullRequest: O.none()
      })),
    Commit: ({ commit }): Effect.Effect<Resolved, RepoError, Repo> => Effect.succeed({ commit, pullRequest: O.none() }),
    PullRequest: (pull): Effect.Effect<Resolved, RepoError, Repo> => pullRequestCommit(pull)
  })

/** The first nine steps, each said as it starts. */
const moved = Effect.fn("AlchemyRepin.moved")(function* ({
  commit,
  pullRequest,
  installed,
  localProof
}: {
  readonly commit: string
  readonly pullRequest: O.Option<PullRequestNumber>
  readonly installed: Ref.Ref<boolean>
  readonly localProof: boolean
}): Effect.fn.Return<void, RepoError, Needs | Scope.Scope> {
  const pinnedOn = yield* Effect.map(DateTime.now, (now) =>
    now.pipe(DateTime.setZone(DateTime.zoneMakeLocal()), DateTime.removeTime)
  )
  yield* Console.error(`1. The build of commit ${commit}, checked against the hashes in its addresses`)
  const pin = yield* fetchPin({ commit, pullRequest, pinnedOn })
  yield* Console.error("2. The overrides in the root package.json and the version the root and each workspace ask for")
  yield* wire(pin)
  yield* Console.error("3. The patches to these packages, carried to the new files")
  yield* ran(["bun", cli, "patches", "carry"])
  yield* Console.error("4. bun install")
  yield* Ref.set(installed, true)
  yield* ran(["bun", "install"])
  yield* Console.error("5. The hash of each file, written into bun.lock")
  yield* writeLockHashes(pin)
  yield* Console.error("6. The README's part that names the pin")
  yield* writeReadme(pin)
  yield* Console.error("7. The check")
  yield* alchemyCheck(pin)
  yield* Console.error("8. An install of a copy of this tree, with an empty cache, refused the registry")
  yield* installWithoutRegistry(pin)
  if (!localProof)
    return yield* Console.error(
      "9. Left out (--no-local-proof): CI's laws run `beep patches check` and `beep patches prove` on the pull request"
    )
  yield* Console.error("9. Every patch is installed, and its test still fails without it")
  yield* ran(["bun", cli, "patches", "check"])
  yield* ran(["bun", cli, "patches", "prove"])
})

/** After a step from 1 to 9 failed: every file back as it was, the failure said, and node_modules installed again. */
const wentBack = Effect.fn("AlchemyRepin.wentBack")(function* ({
  before,
  installed,
  cause
}: {
  readonly before: Snapshot
  readonly installed: Ref.Ref<boolean>
  readonly cause: Cause.Cause<RepoError>
}): Effect.fn.Return<void, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const repo = yield* Repo
  const changed = yield* changedSince(before)
  yield* putBack(before)
  yield* cause.pipe(
    Cause.findErrorOption,
    O.match({
      onNone: () => cause.pipe(Cause.pretty, Console.error),
      onSome: (error) => Console.error(error.message)
    })
  )
  if (A.isReadonlyArrayNonEmpty(changed))
    yield* Console.error(`The move stopped, and the ${changed.length} file(s) it had changed are back as they were.`)
  if (yield* Ref.get(installed)) {
    yield* Console.error("node_modules may hold the other build: putting it back with `bun install`.")
    const code = yield* inTerminal({ command: "bun", args: ["install"], cwd: repo.root })
    if (code !== 0) yield* Console.error("`bun install` failed: run it again by hand.")
  }
})

/**
 * The line that takes a moved pin back to the commit the move began on: the files it changed outside the kept
 * archives from git, the archives folder from git with the new archives removed, then `bun install`.
 */
const wayBack = Effect.fn("AlchemyRepin.wayBack")(function* (
  before: Snapshot
): Effect.fn.Return<string, RepoError, Repo> {
  const changed = yield* changedSince(before)
  const tracked = A.filter(changed, (file) => !(Str.startsWith(`${vendorFolder}/`)(file) && Str.endsWith(".tgz")(file)))
  return `git checkout HEAD -- ${A.join(tracked, " ")} vendor/alchemy && git clean -f -- vendor/alchemy && bun install`
})

/** Step 10: `bun run check:full -- --force`; when it fails, the pin stays moved and the line that goes back is said. */
const fullChecked = Effect.fn("AlchemyRepin.fullChecked")(function* ({
  commit,
  before
}: {
  readonly commit: string
  readonly before: Snapshot
}): Effect.fn.Return<void, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const repo = yield* Repo
  yield* Console.error("10. bun run check:full -- --force")
  const code = yield* inTerminal({ command: "bun", args: ["run", "check:full", "--", "--force"], cwd: repo.root })
  if (code === 0) return
  const back = yield* wayBack(before)
  return yield* stop(
    `The pin has moved to ${commit} and passed its own checks; \`bun run check:full -- --force\` then failed. That is the library's change to answer in the code. To go back instead (the files were as committed when the move began, so nothing else is lost): \`${back}\`.`
  )
})

/** Reports which proof was run, performing the full check when requested. */
const reportProof = Effect.fn("AlchemyRepin.reportProof")(function* ({
  localProof,
  fullCheck,
  commit,
  before
}: {
  readonly localProof: boolean
  readonly fullCheck: boolean
  readonly commit: string
  readonly before: Snapshot
}): Effect.fn.Return<void, RepoError | CheckFailed, Needs> {
  if (!localProof) yield* Console.error("10. Left out (--no-local-proof): CI runs the full check on the pull request")
  else if (fullCheck) yield* fullChecked({ commit, before })
  else yield* Console.error("10. Left out (--no-full-check): run `bun run check:full -- --force` before committing")
})

/**
 * A move of the pin to `commit` (seven to forty hex characters, "main", or a pull request as `pr:<number>` or
 * `pr:<number>:<commit>`), with the full check at the end unless `fullCheck` is false, and the patches' proof and the
 * full check left to CI when `localProof` is false.
 *
 * @category programs
 */
export const alchemyRepin = Effect.fn("AlchemyRepin.alchemyRepin")(function* ({
  commit: asked,
  fullCheck,
  localProof
}: {
  readonly commit: string
  readonly fullCheck: boolean
  readonly localProof: boolean
}): Effect.fn.Return<void, RepoError | CheckFailed, Needs> {
  const repo = yield* Repo
  const sourcesFile = repo.join(repo.root, vendorFolder, "sources.json")
  const pinned = (yield* repo.exists(sourcesFile)) ? O.some((yield* readPin).commit) : O.none()
  const target = yield* Result.match(pinTarget(asked), {
    onFailure: (why) => Effect.fail(stop(why)),
    onSuccess: Effect.succeed
  })
  const { commit: named, pullRequest } = yield* resolved(target)
  const commit = Str.slice(0, 7)(named)
  if (O.isSome(pinned) && pinned.value !== commit)
    yield* Console.error(
      `From ${pinned.value} to ${commit}. What the library changed: ${library}/compare/${pinned.value}...${commit}`
    )
  // The way back after a failed full check is `git checkout`, which puts these files back as git has them: a change
  // to one of them that is not committed yet would go with the pin. So the move starts only when they are as
  // committed.
  const files = yield* pinFiles
  const unsaved = yield* uncommitted([...files, vendorFolder])
  if (A.isReadonlyArrayNonEmpty(unsaved))
    return yield* stop(
      `The move rewrites these files, and they hold changes that are not committed: ${A.join(unsaved, ", ")}. Commit them or set them aside first: going back after a failed full check restores them from git.`
    )
  const before = yield* snapshot
  const installed = yield* Ref.make(false)
  const exit = yield* moved({ commit, pullRequest, installed, localProof }).pipe(Effect.scoped, Effect.exit)
  if (Exit.isFailure(exit)) {
    yield* wentBack({ before, installed, cause: exit.cause })
    return yield* CheckFailed.make({})
  }
  yield* reportProof({ localProof, fullCheck, commit, before })
  // A move that passed can still be one to leave: a rehearsal, or a build whose changes are not wanted yet.
  const back = yield* wayBack(before)
  yield* Console.error(
    `Nothing is committed. Read \`git status\` and \`git diff\`, then commit. To leave the move instead: \`${back}\`.`
  )
})
