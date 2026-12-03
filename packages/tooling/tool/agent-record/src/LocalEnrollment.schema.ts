/**
 * The enrollment as the machine keeps it: the person and machine it sends as, and for each enrolled repository the
 * folders it is cloned in here. The clones are the machine's own business and never leave it; what is sent is the
 * model's `Enrollment`, names only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { GitHubLogin, MachineName, RepositoryName } from "@beep/agent-record-model/Common"
import { Enrollment } from "@beep/agent-record-model/Evidence"

import { $AgentRecordId } from "./internal/identity.ts"

const $I = $AgentRecordId.create("LocalEnrollment")

/**
 * One enrolled repository and the folders it is cloned in on this machine; a session started in a clone or in a
 * folder under it (a worktree) belongs to it.
 *
 * @category models
 */
export class EnrolledRepository extends S.Opaque<EnrolledRepository, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The repository, as owner/name" })),
    clones: S.NonEmptyArray(
      S.String.check(S.isPattern(/^\/.+[^/]$/, { expected: "an absolute folder with no slash at its end" }))
    ).pipe(S.annotateKey({ description: "The folders it is cloned in on this machine" }))
  }).pipe($I.annoteSchema("EnrolledRepository", { description: "One enrolled repository and its clones here" }))
) {}

/** `EnrolledRepository` on the wire. */
export declare namespace EnrolledRepository {
  export interface Encoded {
    readonly repository: string
    readonly clones: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * The machine's enrollment, as its file holds it.
 *
 * @category models
 */
export class LocalEnrollment extends S.Opaque<LocalEnrollment, { readonly brand: unique symbol }>()(
  S.Struct({
    worker: S.optionalKey(S.NonEmptyString).pipe(S.annotateKey({ description: "The origin of the ingest Worker" })),
    person: GitHubLogin.pipe(S.annotateKey({ description: "The person the machine sends as" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine" })),
    repositories: S.NonEmptyArray(EnrolledRepository).pipe(
      S.annotateKey({ description: "The repositories whose sessions the machine may read" })
    )
  }).pipe($I.annoteSchema("LocalEnrollment", { description: "The machine's enrollment, as its file holds it" }))
) {}

/** `LocalEnrollment` on the wire. */
export declare namespace LocalEnrollment {
  export interface Encoded {
    readonly worker?: string
    readonly person: string
    readonly machine: string
    readonly repositories: A.NonEmptyReadonlyArray<EnrolledRepository.Encoded>
  }
}

/**
 * The enrollment file's text: JSON of a `LocalEnrollment`.
 *
 * @category models
 */
export const LocalEnrollmentFromJson = S.fromJsonString(LocalEnrollment).pipe(
  $I.annoteSchema("LocalEnrollmentFromJson", { description: "The enrollment file's text" })
)
export type LocalEnrollmentFromJson = typeof LocalEnrollmentFromJson.Type
export declare namespace LocalEnrollmentFromJson {
  export type Encoded = string
}

/**
 * What the machine sends of its enrollment: the person, the machine and the repositories' names, never the clones.
 *
 * @category combinators
 */
export const toEnrollment = (self: LocalEnrollment): Enrollment =>
  Enrollment.make({
    person: self.person,
    machine: self.machine,
    repositories: A.map(self.repositories, (enrolled) => enrolled.repository)
  })
