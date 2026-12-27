/**
 * Keep the evidence that the Worker sent on this machine's disk, so that the next rebuild or erase fetches only what is
 * new. What the Worker no longer lists is removed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { GitHubLogin, MachineName, Sha256 } from "@beep/agent-record-model/Common"
import { Receipt } from "@beep/agent-record-model/Evidence"
import { EvidenceFile, RunName } from "@beep/agent-record-model/Ingest"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { remote } from "./Transfer.task.ts"

// literal-case: Existing evidence bucket keys start with the lowercase evidence namespace.
const location = S.Tuple([S.Literal("evidence"), GitHubLogin, MachineName, RunName, EvidenceFile]).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/**
 * Where one listed object belongs: its sender and run, its file in the run, and the run's folder on this disk.
 *
 * @category models
 */
export interface Listed {
  readonly key: string
  readonly person: GitHubLogin
  readonly machine: MachineName
  readonly run: RunName
  readonly file: EvidenceFile
  readonly folder: string
}

/**
 * One object as the Worker has it now, with its copy on this disk and the digest of the bytes there.
 *
 * @category models
 */
export interface KeptObject extends Listed {
  readonly path: string
  readonly digest: Sha256
}

/**
 * How the reader of the evidence says that it stopped, given the place that could not be read.
 *
 * @category models
 */
export type StoppedAt = (where: string) => RebuildStopped

/**
 * The part of the Worker's client that lists the evidence and reads it.
 *
 * @category models
 */
export type Client = Effect.Success<ReturnType<typeof remote>>["rebuild"]
type Failure = PlatformError.PlatformError | RebuildStopped

/** The start of the name of one reader's own folder. No sender's login starts with a dot. */
const working = ".run-"

/**
 * One store's name on this machine: the host of its Worker, made fit for a file name.
 *
 * @category formatting
 */
export const storeName = (url: string): string => Str.replaceAll(":", "_")(new URL(url).host)

/**
 * One Worker's folder of the given name, in the private cache that the weekly loop cannot see.
 *
 * @category getters
 */
export const storeCache = Effect.fnUntraced(function* ({
  name,
  url
}: {
  readonly name: string
  readonly url: string
}): Effect.fn.Return<string, Config.ConfigError, Path.Path> {
  const path = yield* Path.Path
  const home = yield* Config.String("HOME")
  return path.join(home, ".cache", "agent-record", name, storeName(url))
})

/**
 * The folder that keeps one Worker's evidence.
 *
 * **Details**
 *
 * Two Workers never share a folder, because what one lists says nothing about what the other holds.
 *
 * @see {@link fetchEvidence} for the fetch that reads and fills it
 * @category getters
 */
export const keptEvidenceFolder = (url: string) => storeCache({ name: "evidence", url })

/**
 * The names of the folders that readers have in the kept evidence now, in order: those at work and those left by a
 * reader that was killed.
 *
 * **Details**
 *
 * Nothing tells the two apart before a day has passed, so nothing here removes one. Each may hold evidence that the
 * Worker no longer has.
 *
 * @see {@link fetchEvidence} for the reader that makes such a folder and removes it at its end
 * @category getters
 */
export const readerFolders = Effect.fn("agents.readerFolders")(function* (
  kept: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const names = yield* fs
    .readDirectory(kept)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
  return A.sort(A.filter(names, Str.startsWith(working)), Str.Order)
})

/**
 * Every object the Worker lists, over all pages. A key that is not evidence stops the reader.
 *
 * @category getters
 */
export const listEvidence = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly stopped: StoppedAt
}): Effect.fn.Return<ReadonlyArray<Listed>, RebuildStopped> {
  const { client, stopped } = input
  const keys = yield* Stream.paginate(O.none<string>(), (cursor) =>
    client.list({ query: O.match(cursor, { onNone: () => ({}), onSome: (cursor) => ({ cursor }) }) }).pipe(
      Effect.mapBoth({
        onFailure: () => stopped("the evidence listing"),
        onSuccess: (page) => [page.keys, O.map(O.fromUndefinedOr(page.cursor), O.some)]
      })
    )
  ).pipe(Stream.runCollect)
  return yield* Effect.forEach(
    keys,
    Effect.fnUntraced(function* (key): Effect.fn.Return<Listed, RebuildStopped> {
      const [prefix, personPart, machinePart, runPart, ...rest] = Str.split(key, "/")
      const [, person, machine, run, file] = yield* location
        .decodeUnknownEffect([prefix, personPart, machinePart, runPart, A.join(rest, "/")])
        .pipe(Effect.mapError(() => stopped("an unrecognized evidence key")))
      return { key, person, machine, run, file, folder: `${person}.${machine}.${run}` }
    }),
    { concurrency: 1 }
  )
})

/** The names in a folder, and none when another reader has removed it since. */
const namesIn = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs
    .readDirectory(folder, { recursive: true })
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
})

/**
 * Whether a reader's or build's own folder is left from one that was killed: it is a day old, and none takes that long.
 *
 * @category predicates
 */
export const isLeftOver = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<boolean, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const now = yield* DateTime.now
  const made = yield* fs.stat(folder).pipe(Effect.option, Effect.map(O.flatMap((info) => info.mtime)))
  return O.exists(made, (at) =>
    DateTime.isGreaterThan(now, DateTime.makeUnsafe(at).pipe(DateTime.addDuration(Duration.days(1))))
  )
})

/** Remove what the Worker no longer lists, such as an erased session, and the folders that killed readers left. */
const forgetUnlisted = Effect.fnUntraced(function* (input: {
  readonly kept: string
  readonly listed: ReadonlyArray<Listed>
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { kept, listed } = input
  const known = HashSet.fromIterable(
    A.flatMap(listed, ({ folder, file }) => [folder, `${folder}/${path.dirname(file)}`, `${folder}/${file}`])
  )
  const remove = (name: string) => fs.remove(path.join(kept, name), { recursive: true, force: true })
  const names = yield* fs.readDirectory(kept)
  yield* Effect.forEach(
    A.filter(names, Str.startsWith(working)),
    (name) => isLeftOver(path.join(kept, name)).pipe(Effect.flatMap((old) => (old ? remove(name) : Effect.void))),
    { concurrency: 1, discard: true }
  )
  yield* Effect.forEach(
    A.filter(names, (name) => !Str.startsWith(working)(name)),
    Effect.fnUntraced(function* (folder): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
      if (!HashSet.has(known, folder)) return yield* remove(folder)
      const inside = yield* namesIn(path.join(kept, folder))
      const gone = A.filter(
        A.map(inside, (name) => `${folder}/${name}`),
        (name) => !HashSet.has(known, name)
      )
      yield* Effect.forEach(gone, remove, { concurrency: 1, discard: true })
    }),
    { concurrency: 6, discard: true }
  )
})

/** An object's name and the bytes read for it. */
interface Bytes {
  readonly file: EvidenceFile
  readonly bytes: Uint8Array
  readonly digest: Sha256
}

/**
 * Whether bytes are all that their object holds, so that the next reader can use them unfetched. A segment is named by
 * its hash and receipts end where their list ends. A manifest never is: an erase writes it anew under the same name,
 * and no listing says so.
 */
const isWhole = Effect.fnUntraced(function* ({ file, bytes, digest }: Bytes): Effect.fn.Return<boolean> {
  if (file === "manifest.json") return false
  if (file !== "receipts.json") return file === `segments/${digest}.seg`
  const receipts = yield* Receipt.Collection.FromJson.decodeEffect(new TextDecoder().decode(bytes)).pipe(Effect.option)
  return O.isSome(receipts)
})

/** The places of one object: the kept copy, the reader's own, and the name under which the first is made ready. */
interface Places {
  readonly shelf: string
  readonly own: string
  readonly next: string
}

const digestOf = Effect.fnUntraced(function* (bytes: Uint8Array): Effect.fn.Return<Sha256, never, Digest.Digest> {
  const hasher = yield* Digest.Digest
  const hex = yield* hasher.digestHex(Digest.sha256, bytes)
  return Sha256.make(hex)
})

/** Give the reader the kept copy and its digest, when there is one and it is whole. */
const reuse = Effect.fnUntraced(function* (input: {
  readonly file: EvidenceFile
  readonly places: Places
}): Effect.fn.Return<O.Option<Sha256>, PlatformError.PlatformError, FileSystem.FileSystem | Digest.Digest> {
  const fs = yield* FileSystem.FileSystem
  const { file, places } = input
  const linked = yield* fs.link(places.shelf, places.own).pipe(
    Effect.as(true),
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(false))
  )
  if (!linked) return O.none()
  const bytes = yield* fs.readFile(places.own).pipe(Effect.option)
  if (O.isSome(bytes)) {
    const digest = yield* digestOf(bytes.value)
    const whole = yield* isWhole({ file, bytes: bytes.value, digest })
    if (whole) return O.some(digest)
  }
  yield* fs.remove(places.own)
  return O.none()
})

/** Keep the reader's copy for the next one, in a single rename. Another reader may have removed the folder since. */
const keep = Effect.fnUntraced(function* (
  places: Places
): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* fs.makeDirectory(path.dirname(places.shelf), { recursive: true, mode: 0o700 })
  yield* fs.link(places.own, places.next)
  yield* fs.rename(places.next, places.shelf).pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.void))
})

/** Put one object in the reader's folder, from the kept copy or else from the Worker. */
const fetchObject = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly stopped: StoppedAt
  readonly listed: Listed
  readonly places: Places
}): Effect.fn.Return<KeptObject, Failure, FileSystem.FileSystem | Path.Path | Digest.Digest> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { client, listed, places } = input
  const { key, person, machine, run, file } = listed
  yield* fs.makeDirectory(path.dirname(places.own), { recursive: true, mode: 0o700 })
  const reused = file === "manifest.json" ? O.none<Sha256>() : yield* reuse({ file, places })
  if (O.isSome(reused)) return { ...listed, path: places.own, digest: reused.value }
  const bytes = yield* client
    .read({ query: { person, machine, run, file } })
    .pipe(Effect.mapError(() => input.stopped(key)))
  yield* fs.writeFile(places.own, bytes, { mode: 0o600 })
  const digest = yield* digestOf(bytes)
  const whole = yield* isWhole({ file, bytes, digest })
  if (whole) yield* keep(places)
  return { ...listed, path: places.own, digest }
})

/**
 * List again after the fetches, and stop at an object that has gone since, as an erase takes them away. A kept copy
 * would give it to the reader unasked, and a slow fetch may have kept it after the erase had cleared this disk.
 */
const refuseGone = Effect.fnUntraced(function* (input: {
  readonly client: Client
  readonly kept: string
  readonly stopped: StoppedAt
  readonly fetched: ReadonlyArray<Listed>
}): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Path.Path> {
  const { client, kept, stopped, fetched } = input
  const listed = yield* listEvidence({ client, stopped })
  const present = HashSet.fromIterable(A.map(listed, ({ key }) => key))
  const gone = A.findFirst(fetched, ({ key }) => !HashSet.has(present, key))
  if (O.isNone(gone)) return
  yield* forgetUnlisted({ kept, listed })
  return yield* stopped(gone.value.key)
})

/**
 * Bring all the evidence the Worker lists into a folder of the reader's own, which goes when its scope closes.
 *
 * **Details**
 *
 * The runs are in `sent` under `directory`, as the rebuild reads them. Each kept file is there under a second name for
 * the same bytes on the disk, so a reader that works at the same time, or an erase, cannot take one away. The objects
 * come in the order of the listing. An object that the Worker stops listing during the fetch stops the reader.
 *
 * **Gotchas**
 *
 * A segment whose bytes do not match its name is given as it came, with the digest of what came, and is not kept. The
 * caller decides what that means.
 *
 * @see {@link keptEvidenceFolder} for the folder to give as `kept`
 * @category programs
 */
export const fetchEvidence = Effect.fn("agents.fetchEvidence")(function* (input: {
  readonly client: Client
  readonly kept: string
  readonly stopped: StoppedAt
}): Effect.fn.Return<
  { readonly directory: string; readonly objects: ReadonlyArray<KeptObject> },
  Failure,
  FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { client, kept, stopped } = input
  yield* fs.makeDirectory(kept, { recursive: true, mode: 0o700 })
  const directory = yield* fs.makeTempDirectoryScoped({ directory: kept, prefix: working })
  const next = path.join(directory, "next")
  yield* fs.makeDirectory(next, { mode: 0o700 })
  const evidence = yield* listEvidence({ client, stopped })
  yield* forgetUnlisted({ kept, listed: evidence })
  const goneRefused = refuseGone({ client, kept, stopped, fetched: evidence })
  const objects = yield* Effect.forEach(
    evidence,
    (listed) =>
      fetchObject({
        client,
        stopped,
        listed,
        places: {
          shelf: path.join(kept, listed.folder, listed.file),
          own: path.join(directory, "sent", listed.folder, listed.file),
          next: path.join(next, `${listed.folder}.${path.basename(listed.file)}`)
        }
      }),
    { concurrency: 6 }
  ).pipe(
    Effect.tapError(() =>
      Effect.ignore(goneRefused, {
        log: "Warn",
        message: "The check of the kept evidence after a failed fetch stopped too."
      })
    )
  )
  yield* goneRefused
  return { directory, objects }
})
