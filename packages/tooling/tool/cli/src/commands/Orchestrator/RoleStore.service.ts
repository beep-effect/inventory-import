/**
 * Where the orchestrator role's record is read and written: the ref `roleRef` on `origin`, one commit a
 * write, each the child of the tip it read.
 *
 * **Details**
 *
 * Must not break: a write is pushed without force, so GitHub refuses it when another write moved the ref first, and
 * that refusal is `StaleTip`, never a retry over the other write. The record's commits carry no signature: they are
 * data on a ref of their own, never on a branch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { RoleStoreFailed, StaleTip } from "./Role.errors.ts"
import { RoleRecord, RoleTip, roleFile, roleRef } from "./Role.schema.ts"

/** Where a fetched tip is kept in the clone, apart from every branch. */
const localRef = "refs/beep/remote/orchestrator"

/** What git says when a push is not a fast-forward of the ref. */
const refusedPush = /\b(?:rejected|non-fast-forward|fetch first|stale info)\b/

/**
 * One write: the tip it read, the record to put on it, and the commit's message.
 *
 * @category models
 */
export type RoleWrite = {
  readonly expected: RoleTip
  readonly record: RoleRecord
  readonly message: string
}

/**
 * The store's contract.
 *
 * @category services
 */
export interface RoleStoreShape {
  /** The ref's tip on `origin` and the record it holds; both absent before the first claim. */
  readonly read: Effect.Effect<RoleTip, RoleStoreFailed>
  /** Writes the record as a child of the tip read; `StaleTip` when the ref moved since. */
  readonly write: (input: RoleWrite) => Effect.Effect<void, StaleTip | RoleStoreFailed>
}

/** Runs git in the repository, with text on its standard input when given, and gives its output trimmed. */
const git = Effect.fn("RoleStore.git")(function* (call: {
  readonly args: ReadonlyArray<string>
  readonly stdin?: string
}): Effect.fn.Return<string, RoleStoreFailed, Repo> {
  const repo = yield* Repo
  const answer = yield* repo
    .run("git", call.args, call.stdin === undefined ? {} : { stdin: call.stdin })
    .pipe(Effect.mapError((failure) => RoleStoreFailed.make({ said: failure.message })))
  if (answer.code !== 0) return yield* RoleStoreFailed.make({ said: yield* readLine(answer.stderr) })
  return Str.trim(answer.stdout)
})

/** The tip on `origin`, fetched into the clone, and its record decoded. */
const readTip = Effect.fn("RoleStore.read")(function* (): Effect.fn.Return<RoleTip, RoleStoreFailed, Repo> {
  const listed = yield* git({ args: ["ls-remote", "origin", roleRef] })
  const commit = A.head(Str.split(/\s+/)(listed))
  if (O.isNone(commit) || Str.isEmpty(commit.value)) return RoleTip.make({ commit: O.none(), record: O.none() })
  yield* git({ args: ["fetch", "--quiet", "--no-tags", "origin", `+${roleRef}:${localRef}`] })
  const text = yield* git({ args: ["show", `${commit.value}:${roleFile}`] })
  const record = yield* RoleRecord.FromJson.decodeEffect(text).pipe(
    Effect.mapError((failure) => RoleStoreFailed.make({ said: `${roleFile} did not decode: ${failure.message}` }))
  )
  return RoleTip.make({ commit, record: O.some(record) })
})

/** One commit holding the record, the child of the tip read, pushed without force. */
const writeTip = Effect.fn("RoleStore.write")(function* (
  input: RoleWrite
): Effect.fn.Return<void, StaleTip | RoleStoreFailed, Repo> {
  const repo = yield* Repo
  const text = yield* RoleRecord.FromJson.encodeEffect(input.record).pipe(
    Effect.mapError((failure) => RoleStoreFailed.make({ said: `the record did not encode: ${failure.message}` }))
  )
  const blob = yield* git({ args: ["hash-object", "-w", "--stdin"], stdin: `${text}\n` })
  const tree = yield* git({ args: ["mktree"], stdin: `100644 blob ${blob}\t${roleFile}\n` })
  const parent = O.match(input.expected.commit, { onNone: () => [], onSome: (commit) => ["-p", commit] })
  const commit = yield* git({ args: ["commit-tree", "--no-gpg-sign", tree, ...parent, "-m", input.message] })
  const pushed = yield* repo
    .run("git", ["push", "--quiet", "--no-verify", "origin", `${commit}:${roleRef}`])
    .pipe(Effect.mapError((failure) => RoleStoreFailed.make({ said: failure.message })))
  if (pushed.code === 0) return
  const said = yield* readLine(pushed.stderr)
  return yield* O.isSome(Str.match(refusedPush)(pushed.stderr))
    ? StaleTip.make({ said })
    : RoleStoreFailed.make({ said })
})

/**
 * The orchestrator role's record on `origin`.
 *
 * @category services
 */
export class RoleStore extends Context.Service<RoleStore, RoleStoreShape>()($I.id("RoleStore")) {
  /**
   * The real store: git in the repository, against `origin`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<RoleStore, never, Repo> = Effect.gen(function* () {
    const repo = yield* Repo
    return RoleStore.of({
      read: readTip().pipe(Effect.provideService(Repo, repo)),
      write: Effect.fn("RoleStore.writeFromLayer")((input: RoleWrite) =>
        writeTip(input).pipe(Effect.provideService(Repo, repo))
      )
    })
  }).pipe(Layer.effect(RoleStore))
}
