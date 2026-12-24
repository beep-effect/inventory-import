/**
 * The Git Worker's service binding. No HTTP method reaches these operations.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { Engine } from "@alchemy.run/git/Engine"
import { Operations } from "@alchemy.run/git/Operations"
import * as Git from "@alchemy.run/git/Protocol/ObjectCodec"
import { writePackBytes } from "@alchemy.run/git/Protocol/PackWriter"
import type { ObjectMeta, ObjectSource } from "@alchemy.run/git/Protocol/Store"
import { StoreError } from "@alchemy.run/git/Protocol/Store"
import { deflate, type ZlibError } from "@alchemy.run/git/Protocol/Zlib"
import { fromStream } from "@alchemy.run/git/PushInput"
import type { RefData } from "@alchemy.run/git/RepoObject"
import type { RuntimeContext } from "alchemy/RuntimeContext"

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
const request = S.decodeUnknownEffect(
  S.TaggedUnion({
    Write: { organizationId: tenant, file: S.NonEmptyString },
    List: { organizationId: tenant },
    Read: { organizationId: tenant, commit: commitId },
    Erase: { organizationId: tenant }
  }),
  { onExcessProperty: "error" }
)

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
type HistoryError =
  | WriteError
  | Effect.Error<ReturnType<GitService["refs"]["list"]>>
  | Effect.Error<ReturnType<GitService["objects"]["file"]>>
  | Effect.Error<ReturnType<Operations["Service"]["repos"]["delete"]>>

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
 * Only the model binding can select a tenant. Reads resolve the hash against that tenant's published
 * refs before opening a blob. A failed competing push can leave unreachable objects in the pack.
 *
 * @category programs
 */
export const catalogueGit = Effect.fn("CatalogueGit.serve")(
  function* (input: unknown): Effect.fn.Return<unknown, HistoryError, Engine | Operations | RuntimeContext> {
    const call = yield* request(input)
    const name = coordinates(call.organizationId)
    const git = yield* Engine
    if (call._tag === "Write") return yield* record({ git, id: call.organizationId, file: call.file })
    if (call._tag === "Erase") {
      // The registry stays reserved while its alarm purges the bucket. Re-arm on retry and
      // keep the departure closed until the registry confirms the purge has ended.
      const operations = yield* Operations
      const purge = yield* operations.repos.delete({ params: name }).pipe(
        Effect.as(false),
        Effect.catchTag("RepoNotFound", () => Effect.succeed(true))
      )
      return { erased: purge }
    }
    const repo = yield* git.repositories.get(name).pipe(
      Effect.asSome,
      Effect.catchTag("RepoNotFound", () => Effect.succeedNone)
    )
    if (O.isNone(repo)) return call._tag === "List" ? { entries: [] } : { missing: true }
    const { refs } = yield* git.refs.list(repo.value)
    const published = A.filter(refs, ({ name }) => Str.startsWith(name, prefix))
    if (call._tag === "List")
      return { entries: A.map(published, ({ name, oid }) => ({ change: Str.slice(prefix.length)(name), commit: oid })) }
    if (!A.some(published, (entry) => entry.oid === call.commit)) return { missing: true }
    const blob = yield* git.objects.file(repo.value, { ref: call.commit, path: fileName })
    return { file: Git.utf8Decode(blob.content) }
  },
  Effect.orElseSucceed(() => ({ unavailable: true }))
)
