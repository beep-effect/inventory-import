/**
 * The enrollment as the machine keeps it: the person and machine it sends as, and for each enrolled repository the
 * folders it is cloned in here. The clones are the machine's own business and never leave it; what is sent is the
 * model's `Enrollment`, names only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { GitHubLogin, MachineName, RepositoryName } from "./Common.schema.ts"
import { Enrollment } from "./Evidence.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One enrolled repository and its clones here
 *
 * **Details**
 *
 * One enrolled repository and the folders it is cloned in on this machine; a session started in a clone or in a
 * folder under it (a worktree) belongs to it.
 *
 * @see {@link EnrolledRepository.Encoded} for the `repository` and `clones` fields
 * @category models
 */
export class EnrolledRepository extends S.Opaque<EnrolledRepository, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The repository, as owner/name" })),
    clones: S.NonEmptyArray(
      S.String.check(S.isPattern(/^\/.+[^/]$/, { expected: "an absolute folder with no slash at its end" }))
    ).pipe(S.annotateKey({ description: "The folders it is cloned in on this machine" }))
  }).pipe($I.annotate("EnrolledRepository", { description: "One enrolled repository and its clones here" }))
) {
  /** The repository whose clone holds a path. Of two clones where one is in the other, the inner one decides. */
  static readonly holding = (
    several: ReadonlyArray<EnrolledRepository>
  ): ((path: string) => O.Option<RepositoryName>) => {
    const clones = A.sort(
      A.flatMap(several, ({ repository, clones: folders }) => A.map(folders, (folder) => ({ repository, folder }))),
      Order.flip(Order.mapInput(Num.Order, ({ folder }: { readonly folder: string }) => Str.length(folder)))
    )
    return (path) =>
      O.map(
        A.findFirst(clones, ({ folder }) => path === folder || Str.startsWith(`${folder}/`)(path)),
        ({ repository }) => repository
      )
  }
}

export declare namespace EnrolledRepository {
  /**
   * The repository name and its local clone folders as stored in the machine's enrollment file.
   *
   * @see {@link EnrolledRepository} for the schema that checks the `repository` and `clones` fields
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly clones: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * The machine's enrollment, as its file holds it
 *
 * @see {@link LocalEnrollment.Encoded} for fields such as `worker` and `person`
 * @see {@link Enrollment} for the enrollment sent to the worker without local clone folders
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
  }).pipe($I.annotate("LocalEnrollment", { description: "The machine's enrollment, as its file holds it" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(LocalEnrollment)

  /** The enrollment file's text. */
  static readonly FromJson = S.fromJsonString(LocalEnrollment).pipe(
    $I.annotate("LocalEnrollmentFromJson", { description: "The enrollment file's text" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

  /** The enrollment sent to the worker omits local clone folders. */
  static readonly toEnrollment = (self: LocalEnrollment): Enrollment =>
    Enrollment.make({
      person: self.person,
      machine: self.machine,
      repositories: A.map(self.repositories, (enrolled) => enrolled.repository)
    })
}

export declare namespace LocalEnrollment {
  /**
   * The machine's enrollment file data, including local clone folders and the optional ingest Worker origin.
   *
   * @see {@link LocalEnrollment} for the schema that checks fields such as `worker` and `person`
   * @category models
   */
  export interface Encoded {
    readonly worker?: string
    readonly person: string
    readonly machine: string
    readonly repositories: A.NonEmptyReadonlyArray<EnrolledRepository.Encoded>
  }
}
