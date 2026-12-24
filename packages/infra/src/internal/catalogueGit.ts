/**
 * The Git Worker's service binding. No HTTP method reaches these operations.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { BlobStoreError } from "@alchemy.run/git/BlobStore"
import { BlobStore } from "@alchemy.run/git/BlobStore"
import { Engine } from "@alchemy.run/git/Engine"
import * as Git from "@alchemy.run/git/Protocol/ObjectCodec"
import { writePackBytes } from "@alchemy.run/git/Protocol/PackWriter"
import type { ObjectMeta, ObjectSource } from "@alchemy.run/git/Protocol/Store"
import { StoreError } from "@alchemy.run/git/Protocol/Store"
import type { ZlibError } from "@alchemy.run/git/Protocol/Zlib"
import { deflate } from "@alchemy.run/git/Protocol/Zlib"
import { fromStream } from "@alchemy.run/git/PushInput"
import type { RegistryEntry } from "@alchemy.run/git/RegistryObject"
import { RegistryStore } from "@alchemy.run/git/RegistryObject"
import type { GitRepoShape, RefData, RepoAuthError, RepoMetaData } from "@alchemy.run/git/RepoObject"
import { RepoStore } from "@alchemy.run/git/RepoObject"
import { repoPrefix } from "@alchemy.run/git/Store/Keys"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { withStatics } from "@beep/schema/SchemaUtils"

const tenant = S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/))
const commitId = S.String.check(S.isPattern(/^[0-9a-f]{40}$/))
const readKey = S.decodeUnknownEffect(
  S.fromJsonString(
    S.Struct({
      key: S.Struct({
        organizationId: tenant,
        importId: S.String.check(S.isUUID()),
        change: S.Int.check(S.isGreaterThan(0))
      })
    })
  )
)
const GitCall = S.TaggedUnion({
  Write: { organizationId: tenant, file: S.NonEmptyString },
  List: { organizationId: tenant },
  Read: { organizationId: tenant, commit: commitId },
  Locate: { organizationId: tenant },
  Erase: { organizationId: tenant, repositoryId: S.String.check(S.isPattern(/^[0-9A-HJKMNP-TV-Z]{26}$/)) }
}).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema, { onExcessProperty: "error" }) }))
)
type GitCall = typeof GitCall.Type

/** Constructors for callers of the private Worker binding.
 * @category constructors
 */
export const gitCalls = GitCall.cases
// literal-case: Alchemy Git spells this RepoStatus value "ready".
const ready = S.is(S.Literal("ready"))

// Registry names ignore case. Hex preserves the distinction between two differently cased ids.
// Split at 32 bytes to keep both segments below the registry's 100-character bound.
const coordinates = (id: string) => {
  const hex = Git.bytesToHex(Git.utf8Encode(id))
  return { owner: `inventory-${Str.slice(0, 64)(hex)}`, repo: `catalogue${Str.slice(64)(hex)}` }
}

const author = { name: "Inventory", email: "history@inventory.invalid", when: 0, tz: "+0000" }
const fileName = "result.json"
const prefix = "refs/heads/imports/"
const failure = () => StoreError.make({ reason: "The import history was not acknowledged." })

type PackedObject = ObjectMeta & { readonly bytes: Uint8Array; readonly content: Uint8Array }
const object = Effect.fn("CatalogueGit.object")(function* ({
  type,
  content
}: {
  readonly type: Git.ObjectType
  readonly content: Uint8Array
}): Effect.fn.Return<PackedObject, ZlibError> {
  const oid = yield* Git.hashObject(type, content)
  const bytes = yield* deflate(content)
  return { oid, type, size: content.length, zsize: bytes.length, location: "row" as const, content, bytes }
})

// No clock or actor participates in a commit. A redelivery produces exactly the same object id,
// even if another import completed in the interim or the acknowledgement got lost.
const packed = Effect.fn("CatalogueGit.pack")(function* (
  file: string
): Effect.fn.Return<
  { readonly id: string; readonly pack: Stream.Stream<Uint8Array, StoreError> },
  Git.ObjectParseError | ZlibError
> {
  const blob = yield* object({ type: Git.ObjectType.blob, content: Git.utf8Encode(file) })
  const treeBytes = yield* Git.encodeTree([{ mode: "100644", name: fileName, oid: blob.oid }])
  const tree = yield* object({ type: Git.ObjectType.tree, content: treeBytes })
  const commitBytes = yield* Git.encodeCommit({
    tree: tree.oid,
    parents: [],
    author,
    committer: author,
    message: "Record the completed import operation.\n"
  })
  const commit = yield* object({ type: Git.ObjectType.commit, content: commitBytes })
  const entries = [blob, tree, commit]
  const byOid = R.fromIterableWith(entries, (entry) => [entry.oid, entry] as const)
  const find = (oid: string) => R.get(byOid, oid)
  const has = (oid: string) => O.isSome(find(oid))
  const source: ObjectSource = {
    has: (oid) => Effect.succeed(has(oid)),
    filterExisting: (ids) => Effect.succeed(A.filter(ids, has)),
    getMeta: (oid) => Effect.succeed(byOid[oid]),
    readContent: (oid) =>
      O.match(find(oid), {
        onNone: () => Effect.fail(failure()),
        onSome: ({ content }) => Effect.succeed(content)
      }),
    readZData: (oid) =>
      O.match(find(oid), {
        onNone: () => Stream.fail(failure()),
        onSome: ({ bytes }) => Stream.succeed(bytes)
      })
  }
  return { id: commit.oid, pack: writePackBytes(entries, source) }
})

type GitService = Engine["Service"]
type RefError = Effect.Error<ReturnType<GitService["refs"]["get"]>> | S.SchemaError
type WriteError =
  | RefError
  | StoreError
  | Git.ObjectParseError
  | ZlibError
  | Effect.Error<ReturnType<GitService["repositories"]["get" | "create"]>>
type ReadError = Effect.Error<ReturnType<GitRepoShape["readMeta" | "listRefs" | "readFileAtPath"]>>
type HistoryError = WriteError | ReadError | BlobStoreError

const record = Effect.fn("CatalogueGit.record")(function* ({
  git,
  id,
  file
}: {
  readonly git: Engine["Service"]
  readonly id: string
  readonly file: string
}): Effect.fn.Return<{ readonly commit: string }, WriteError, RuntimeContext | Scope.Scope> {
  const { key } = yield* readKey(file)
  if (key.organizationId !== id) return yield* failure()
  const name = coordinates(id)
  const get = git.repositories.get(name)
  const repo = yield* get.pipe(
    Effect.catchTag("RepoNotFound", () =>
      git.repositories.create({ owner: name.owner, name: name.repo, public: false }).pipe(
        Effect.catchTag("RepoAlreadyExists", () => Effect.void),
        Effect.andThen(get)
      )
    )
  )
  if (!ready(repo.status)) return yield* failure()
  const ref = `${prefix}${key.importId}/${key.change}`
  const { id: commit, pack } = yield* packed(file)
  const current = git.refs.get(repo, ref)
  const tip = yield* current.pipe(
    Effect.catchTag(
      "RefNotFound",
      Effect.fnUntraced(function* (): Effect.fn.Return<RefData, RefError, RuntimeContext | Scope.Scope> {
        const push = yield* fromStream([{ ref, oldOid: Git.ZERO_OID, newOid: commit }], pack)
        // Creation is conditional on an absent ref. After a race only an identical tip is success.
        yield* git.preparePush(repo, push).pipe(Effect.flatMap(git.commitPush), Effect.result)
        return yield* current
      })
    )
  )
  if (tip.oid !== commit) return yield* failure()
  return { commit }
}, Effect.scoped)

/**
 * The purge alarm frees the name first. Re-arm it by the id saved before the first attempt.
 * A failed push can spill a pack outside the object, so check its prefix after the object is gone.
 *
 * @category programs
 */
export const eraseCatalogue = Effect.fn("CatalogueGit.erase")(function* ({
  organizationId,
  repositoryId,
  getByName,
  blobs
}: {
  readonly organizationId: string
  readonly repositoryId: string
  readonly getByName: (id: string) => {
    readonly readMeta: () => Effect.Effect<
      Pick<RepoMetaData, "repoId" | "owner" | "name">,
      RepoAuthError,
      RuntimeContext
    >
    readonly startPurge: GitRepoShape["startPurge"]
  }
  readonly blobs: Pick<BlobStore["Service"], "list" | "delete">
}): Effect.fn.Return<{ readonly erased: boolean }, RepoAuthError | BlobStoreError, RuntimeContext> {
  // The purge drops SQLite's config table. Give an idle object time to hibernate (currently
  // ten seconds) and rebuild its schema on the next call. Only RepoNotFound proves absence.
  const probe = Effect.suspend(() => getByName(repositoryId).readMeta())
  const meta = yield* probe.pipe(
    Effect.catchTag("StoreError", () => Effect.delay(probe, "15 seconds")),
    Effect.asSome,
    Effect.catchTag("RepoNotFound", () => Effect.succeedNone)
  )
  if (O.isSome(meta)) {
    const name = coordinates(organizationId)
    if (meta.value.repoId !== repositoryId || meta.value.owner !== name.owner || meta.value.name !== name.repo)
      return yield* failure()
    yield* getByName(repositoryId).startPurge()
    return { erased: false }
  }
  const remaining = yield* blobs.list(repoPrefix(repositoryId)).pipe(
    Stream.take(1000),
    Stream.map(({ key }) => key),
    Stream.runCollect
  )
  if (A.isReadonlyArrayNonEmpty(remaining)) {
    yield* blobs.delete(remaining)
    return { erased: false }
  }
  return { erased: true }
})

const erase = Effect.fn("CatalogueGit.retire")(function* (target: {
  readonly organizationId: string
  readonly repositoryId: string
}): Effect.fn.Return<
  { readonly erased: boolean },
  RepoAuthError | BlobStoreError,
  RepoStore | RegistryStore | BlobStore | RuntimeContext
> {
  const repos = yield* RepoStore
  const registry = yield* RegistryStore
  const blobs = yield* BlobStore
  const result = yield* eraseCatalogue({ ...target, getByName: (id) => repos.getByName(id), blobs })
  // A failed creation can leave a registry row for an uninitialized object.
  if (result.erased) yield* registry.removeRow(target.repositoryId)
  else yield* registry.markDeleted(target.repositoryId)
  return result
})

type HistoryRepository = Pick<GitRepoShape, "readMeta" | "listRefs" | "readFileAtPath">
interface HistoryLookup {
  readonly entry: Pick<RegistryEntry, "repoId" | "deletedAt"> | undefined
  readonly getByName: (id: string) => HistoryRepository
}

const readyRepository = Effect.fn("CatalogueGit.readyRepository")(function* ({
  entry,
  getByName
}: HistoryLookup): Effect.fn.Return<O.Option<HistoryRepository>, StoreError, RuntimeContext> {
  if (P.isUndefined(entry) || P.isNotNull(entry.deletedAt)) return O.none()
  const repo = getByName(entry.repoId)
  const meta = yield* repo.readMeta().pipe(
    Effect.asSome,
    Effect.catchTag("RepoNotFound", () => Effect.succeedNone)
  )
  return O.exists(meta, ({ status }) => ready(status)) ? O.some(repo) : O.none()
})

/**
 * Read by the current registry id. The engine can cache a live name for a minute after
 * the purge marks or releases it, even after the repository's tables have gone.
 *
 * @category programs
 */
export const readHistory = Effect.fn("CatalogueGit.read")(function* (
  input: HistoryLookup & { readonly call: Extract<GitCall, { readonly _tag: "List" | "Read" }> }
): Effect.fn.Return<unknown, ReadError, RuntimeContext> {
  const { call } = input
  const repo = yield* readyRepository(input)
  if (O.isNone(repo)) return GitCall.guards.List(call) ? { entries: [] } : { missing: true }
  const { refs } = yield* repo.value.listRefs()
  const published = A.filter(refs, ({ name }) => Str.startsWith(name, prefix))
  if (GitCall.guards.List(call))
    return { entries: A.map(published, ({ name, oid }) => ({ change: Str.slice(prefix.length)(name), commit: oid })) }
  if (!A.some(published, (ref) => ref.oid === call.commit)) return { missing: true }
  const blob = yield* repo.value.readFileAtPath({ ref: call.commit, path: fileName })
  return { file: Git.utf8Decode(blob.content) }
})

/**
 * Only the model binding can select a tenant. Reads resolve the hash against that tenant's published
 * refs before opening a blob. A failed competing push can leave unreachable objects in the pack.
 *
 * @category programs
 */
export const catalogueGit = Effect.fn("CatalogueGit.serve")(
  function* (
    input: unknown
  ): Effect.fn.Return<unknown, HistoryError, Engine | RegistryStore | RepoStore | BlobStore | RuntimeContext> {
    const call = yield* GitCall.decodeUnknownEffect(input)
    if (GitCall.guards.Write(call)) {
      const git = yield* Engine
      return yield* record({ git, id: call.organizationId, file: call.file })
    }
    if (GitCall.guards.Erase(call)) return yield* erase(call)
    const name = coordinates(call.organizationId)
    const registry = yield* RegistryStore
    const entry = yield* registry.resolve(name.owner, name.repo)
    if (GitCall.guards.Locate(call)) {
      return O.match(O.fromUndefinedOr(entry), {
        onNone: () => ({ repositoryId: null }),
        onSome: ({ repoId }) => ({ repositoryId: repoId })
      })
    }
    const repos = yield* RepoStore
    return yield* readHistory({ entry, call, getByName: (id) => repos.getByName(id) })
  },
  Effect.orElseSucceed(() => ({ unavailable: true }))
)
