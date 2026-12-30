/**
 * What every store of upload attempts must do. A key names one file of one member in one organization, and whatever
 * begins with it again is answered the upload it was first bound to, so a begin whose answer was lost never makes a
 * second import. The members are those of the seeded organizations, as the database holds a key to them.
 *
 * @packageDocumentation
 */

import type * as Vitest from "@effect/vitest"
import { expect } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { UploadStartDigest } from "@inventory/catalog-contract/Staging/values/UploadStartDigest.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { UploadAttempts } from "@inventory/catalog-domain/Delivery/UploadAttempts.port"
import { UploadAttempt } from "@inventory/catalog-domain/Delivery/values/UploadAttempt.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

type Failure = UploadKeyReused | StorageUnavailable

const digestOf = (letter: string) => UploadStartDigest.make(`v1:${Str.repeat(letter, 64)}`)

/** A first begin under the key and a second one that brings its own upload id: a test's key is its own. */
const beginsOf = (key: string) => {
  const first = UploadAttempt.make({
    organizationId: OrganizationId.make("org_prairie"),
    memberId: MemberId.make("mem_marcus"),
    key: UploadKey.make(key),
    uploadId: ImportId.make("00000000-0000-4000-8000-000000000001"),
    digest: digestOf("a")
  })
  const again = UploadAttempt.make(
    Struct.assign(first, { uploadId: ImportId.make("00000000-0000-4000-8000-000000000002") })
  )
  return { first, again }
}

const colleague = { memberId: MemberId.make("mem_dana") }
const elsewhere = { organizationId: OrganizationId.make("org_northline"), memberId: MemberId.make("mem_tom") }

/** Declares the tests of a store of upload attempts. */
export const uploadAttemptsContract = (it: Vitest.Vitest.MethodsNonLive<UploadAttempts>): void => {
  // Breaks when a bind replaces what the key is bound to.
  it.effect(
    "answers a repeated begin the upload it was first bound to",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, UploadAttempts> {
      const attempts = yield* UploadAttempts
      const { first, again } = beginsOf("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b1")
      const bound = yield* attempts.bind(first)
      const repeated = yield* attempts.bind(again)
      expect([bound, repeated]).toEqual([first, first])
    })
  )

  // Breaks when reading the binding and writing it are two steps.
  it.effect(
    "binds one upload when two begin at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, UploadAttempts> {
      const attempts = yield* UploadAttempts
      const { first, again } = beginsOf("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b2")
      const [one, two] = yield* Effect.all([attempts.bind(first), attempts.bind(again)], { concurrency: 2 })
      expect(one.uploadId).toBe(two.uploadId)
    })
  )

  // Breaks when the digest is not compared, or a refusal unbinds the first file.
  it.effect(
    "refuses the key for another file, and keeps it for the first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, UploadAttempts> {
      const attempts = yield* UploadAttempts
      const { first, again } = beginsOf("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b3")
      yield* attempts.bind(first)
      const otherFile = UploadAttempt.make(Struct.assign(again, { digest: digestOf("b") }))
      const refused = yield* attempts.bind(otherFile).pipe(
        Effect.as(false),
        Effect.catchTag("UploadKeyReused", () => Effect.succeed(true))
      )
      expect(refused).toBe(true)
      const kept = yield* attempts.bind(again)
      expect(kept.uploadId).toBe(first.uploadId)
    })
  )

  // Breaks when the key alone names the attempt.
  it.effect(
    "keeps the same key of another member and of another organization apart",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, UploadAttempts> {
      const attempts = yield* UploadAttempts
      const { first, again } = beginsOf("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b4")
      yield* attempts.bind(first)
      const member = yield* attempts.bind(UploadAttempt.make(Struct.assign(again, colleague)))
      const organization = yield* attempts.bind(UploadAttempt.make(Struct.assign(again, elsewhere)))
      expect([member.uploadId, organization.uploadId]).toEqual([again.uploadId, again.uploadId])
    })
  )

  // Breaks when an organization that left keeps its rows, or takes another's with it.
  it.effect(
    "forgets the attempts of one organization alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, UploadAttempts> {
      const attempts = yield* UploadAttempts
      const { first, again } = beginsOf("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b5")
      yield* attempts.bind(first)
      yield* attempts.bind(UploadAttempt.make(Struct.assign(first, elsewhere)))
      yield* attempts.forget(first.organizationId)
      const here = yield* attempts.bind(again)
      const there = yield* attempts.bind(UploadAttempt.make(Struct.assign(again, elsewhere)))
      expect([here.uploadId, there.uploadId]).toEqual([again.uploadId, first.uploadId])
    })
  )
}
