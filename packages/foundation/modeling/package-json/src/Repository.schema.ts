/**
 * The `repository` and `bugs` field models: where a package lives, and where to report problems with it.
 *
 * **Details**
 *
 * Both accept npm's two encodings — a shorthand string or an object — and both preserve their wire form across a round
 * trip via private provenance on the instance so a formatter never rewrites one legal encoding into another.
 * Normalization is exposed as derived getters over a verbatim `url`, never by rewriting the field.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ManifestEmail } from "./Person.schema.ts"
import { $I } from "./internal/identity.ts"
import { restOf, sameRest, wireCodecStatics } from "./internal/wire.ts"

const SHORTHAND_HOSTS = HashMap.fromIterable([
  ["github", "https://github.com"],
  ["gitlab", "https://gitlab.com"],
  ["bitbucket", "https://bitbucket.org"]
])

const BARE_SHORTHAND = /^[\w.-]+\/[\w.-]+$/
const PREFIXED_SHORTHAND = /^([a-z]+):(.+)$/
const SCP_LIKE = /^(?:([\w.-]+)@)?([\w.-]+):(.+)$/

const DIRECTORY_PATHS = HashMap.fromIterable([
  ["github.com", "tree/HEAD"],
  ["gitlab.com", "-/tree/HEAD"],
  ["bitbucket.org", "src/HEAD"]
])

const trimSpace = Str.replace(/^\s+|\s+$/g, "")
const stripGitSuffix = (value: string): string => (Str.endsWith(".git")(value) ? Str.slice(0, -4)(value) : value)

const prefixedBrowseUrl = (url: string): O.Option<string> => {
  if (!PREFIXED_SHORTHAND.test(url)) return O.none()
  return O.flatMap(Str.indexOf(":")(url), (colon) => {
    const scheme = Str.slice(0, colon)(url)
    const rest = Str.slice(colon + 1)(url)
    if (scheme === "gist") return O.some(`https://gist.github.com/${stripGitSuffix(rest)}`)
    return SHORTHAND_HOSTS.pipe(
      HashMap.get(scheme),
      O.map((host) => `${host}/${stripGitSuffix(rest)}`)
    )
  })
}

const schemeBrowseUrl = (withoutGitPlus: string): O.Option<string> => {
  if (!/^([a-z][a-z0-9+.-]*):\/\/(.*)$/i.test(withoutGitPlus)) return O.none()
  return O.flatMap(Str.indexOf("://")(withoutGitPlus), (colon) => {
    const authorityAndPath = Str.slice(colon + 3)(withoutGitPlus)
    const withoutCredentials = Str.replace(/^[^/@]+@/, "")(authorityAndPath)
    return Str.isEmpty(withoutCredentials) ? O.none() : O.some(`https://${stripGitSuffix(withoutCredentials)}`)
  })
}

const scpBrowseUrl = (withoutGitPlus: string): O.Option<string> => {
  if (!SCP_LIKE.test(withoutGitPlus)) return O.none()
  return O.map(Str.indexOf(":")(withoutGitPlus), (colon) => {
    const start = O.match(Str.lastIndexOf("@")(Str.slice(0, colon)(withoutGitPlus)), {
      onNone: () => 0,
      onSome: (index) => index + 1
    })
    const host = Str.slice(start, colon)(withoutGitPlus)
    const path = Str.slice(colon + 1)(withoutGitPlus)
    return `https://${host}/${stripGitSuffix(path)}`
  })
}

const browseUrlOf = (raw: string): O.Option<string> => {
  const url = trimSpace(raw)
  if (Str.isEmpty(url)) return O.none()
  if (BARE_SHORTHAND.test(url)) return O.some(`https://github.com/${url}`)
  const withoutGitPlus = Str.startsWith("git+")(url) ? Str.slice(4)(url) : url
  return prefixedBrowseUrl(url).pipe(
    O.orElse(() => schemeBrowseUrl(withoutGitPlus)),
    O.orElse(() => scpBrowseUrl(withoutGitPlus))
  )
}

type FieldWire = string | R.ReadonlyRecord<string, unknown>

const KNOWN_REPOSITORY_KEYS = HashSet.make("type", "url", "directory")
const KNOWN_BUGS_KEYS = HashSet.make("url", "email")

class RepositoryFields extends S.Opaque<RepositoryFields, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.optionalKey(S.String),
    url: S.String,
    directory: S.optionalKey(S.String)
  }).pipe(
    $I.annotate("RepositoryFields", {
      description: "Documented fields of an object-form repository entry."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(RepositoryFields)
}

class BugsFields extends S.Opaque<BugsFields, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.optionalKey(S.String),
    email: S.optionalKey(ManifestEmail)
  }).pipe(
    $I.annotate("BugsFields", {
      description: "Documented fields of an object-form bugs entry."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(BugsFields)
}

const isStringExpressibleRepository = (repository: Repository): boolean =>
  P.isUndefined(repository.type) &&
  P.isUndefined(repository.directory) &&
  R.isEmptyReadonlyRecord(P.isUndefined(repository.rest) ? {} : repository.rest)

const isStringExpressibleBugs = (bugs: Bugs): boolean =>
  P.isUndefined(bugs.email) && R.isEmptyReadonlyRecord(P.isUndefined(bugs.rest) ? {} : bugs.rest)

const isFaithfulRepository: {
  (wire: R.ReadonlyRecord<string, unknown>, repository: Repository): boolean
  (repository: Repository): (wire: R.ReadonlyRecord<string, unknown>) => boolean
} = dual(
  2,
  (wire: R.ReadonlyRecord<string, unknown>, repository: Repository): boolean =>
    wire.url === repository.url &&
    wire.type === repository.type &&
    wire.directory === repository.directory &&
    sameRest(restOf(wire, KNOWN_REPOSITORY_KEYS), repository.rest)
)

const isFaithfulBugs: {
  (wire: R.ReadonlyRecord<string, unknown>, bugs: Bugs): boolean
  (bugs: Bugs): (wire: R.ReadonlyRecord<string, unknown>) => boolean
} = dual(
  2,
  (wire: R.ReadonlyRecord<string, unknown>, bugs: Bugs): boolean =>
    wire.url === bugs.url && wire.email === bugs.email && sameRest(restOf(wire, KNOWN_BUGS_KEYS), bugs.rest)
)

const serializeRepositoryObject = (repository: Repository): R.ReadonlyRecord<string, unknown> => ({
  ...(P.isNotUndefined(repository.type) ? { type: repository.type } : {}),
  url: repository.url,
  ...(P.isNotUndefined(repository.directory) ? { directory: repository.directory } : {}),
  ...repository.rest
})

const encodeRepositoryWire = (input: {
  readonly repository: Repository
  readonly wire: FieldWire | undefined
}): FieldWire => {
  const { repository, wire } = input
  if (P.isString(wire)) {
    return wire === repository.url && isStringExpressibleRepository(repository)
      ? wire
      : serializeRepositoryObject(repository)
  }
  if (P.isNotUndefined(wire) && isFaithfulRepository(wire, repository)) return wire
  return serializeRepositoryObject(repository)
}

const serializeBugsObject = (bugs: Bugs): R.ReadonlyRecord<string, unknown> => ({
  ...(P.isNotUndefined(bugs.url) ? { url: bugs.url } : {}),
  ...(P.isNotUndefined(bugs.email) ? { email: bugs.email } : {}),
  ...bugs.rest
})

const encodeBugsWire = (input: { readonly bugs: Bugs; readonly wire: FieldWire | undefined }): FieldWire => {
  const { bugs, wire } = input
  if (P.isString(wire)) {
    return wire === bugs.url && isStringExpressibleBugs(bugs) ? wire : serializeBugsObject(bugs)
  }
  if (P.isNotUndefined(wire) && isFaithfulBugs(wire, bugs)) return wire
  return serializeBugsObject(bugs)
}

const directoryPathOf = (url: string): O.Option<string> =>
  Str.match(/^https:\/\/([^/]+)/)(url).pipe(
    O.flatMap((matched) => A.get(matched, 1)),
    O.flatMap((host) => HashMap.get(DIRECTORY_PATHS, host))
  )

/**
 * Where a package's source lives.
 *
 * **Details**
 *
 * `url` is verbatim — exactly the string the manifest carried, shorthand and all. Normalization is offered through
 * {@link Repository.browseUrl} and {@link Repository.gitUrl}, so reading a manifest never rewrites it and a caller
 * that wants the original still has it.
 *
 * **Example** (Derive a browse URL from repository shorthand)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { Repository } from "@beep/package-json/Repository"
 *
 * const repo = Repository.make({ url: "effected/kit" })
 * repo.browseUrl // => O.some("https://github.com/effected/kit")
 * ```
 *
 * @see {@link Repository.Encoded} for fields such as `type` and `url`
 * @category models
 */
export class Repository extends S.Class<Repository, { readonly brand: unique symbol }>($I.id("Repository"))(
  {
    /** The `type` field, when the object form carried one (`"git"`, ...). */
    type: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: 'The `type` field, when the object form carried one (`"git"`, ...).'
      })
    ),
    /** The reference exactly as written: a shorthand, a git URL, or an https URL. */
    url: S.String.pipe(
      S.annotateKey({
        description: "The reference exactly as written: a shorthand, a git URL, or an https URL."
      })
    ),
    /** The subdirectory within the repository, for a monorepo member. */
    directory: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The subdirectory within the repository, for a monorepo member."
      })
    ),
    /** Keys outside the documented set, preserved so encoding does not drop them. */
    rest: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({
        description: "Keys outside the documented set, preserved so encoding does not drop them."
      })
    )
  },
  { description: "Where a package's source lives." }
) {
  readonly #wire = MutableRef.make<FieldWire | undefined>(undefined)

  static readonly is = S.is(Repository)
  static readonly decodeEffect = S.decodeEffect(Repository)
  static readonly encodeEffect = S.encodeEffect(Repository)
  static readonly equivalence = S.toEquivalence(Repository)

  /**
   * The browsable `https://` URL, or `Option.none()` when `url` is not a form this model recognizes.
   *
   * **Example** (Browse a shorthand repository)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Repository } from "@beep/package-json/Repository"
   *
   * const repository = Repository.make({ url: "effected/kit" })
   * repository.browseUrl // => O.some("https://github.com/effected/kit")
   * ```
   *
   * @category getters
   */
  get browseUrl(): O.Option<string> {
    return browseUrlOf(this.url)
  }

  /**
   * The canonical https clone URL, or none when it cannot be derived.
   *
   * **Example** (Derive an HTTPS clone URL)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Repository } from "@beep/package-json/Repository"
   *
   * const repository = Repository.make({ url: "effected/kit" })
   * repository.gitUrl // => O.some("https://github.com/effected/kit.git")
   * ```
   *
   * @category getters
   */
  get gitUrl(): O.Option<string> {
    return O.map(this.browseUrl, (url) => `${url}.git`)
  }

  /**
   * The browsable URL of this package — {@link Repository.browseUrl} descended into `directory` when the package is a
   * monorepo member.
   *
   * **Details**
   *
   * Without `directory`, returns `browseUrl`. With `directory` on a recognized host (GitHub, GitLab, Bitbucket),
   * returns the descended URL under `HEAD`. On an unrecognized host or when `directory` contains a `..` segment,
   * returns `Option.none()`.
   *
   * **Gotchas**
   *
   * The descended URL browses `HEAD` rather than a branch name: a manifest does not name its default branch, and
   * GitHub, GitLab and Bitbucket all resolve `HEAD` to it.
   *
   * **Example** (Browse a package directory within a monorepo)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Repository } from "@beep/package-json/Repository"
   *
   * const repo = Repository.make({ url: "effected/kit", directory: "packages/spdx" })
   * repo.directoryUrl // => O.some("https://github.com/effected/kit/tree/HEAD/packages/spdx")
   * ```
   *
   * @category getters
   */
  get directoryUrl(): O.Option<string> {
    const directory = this.directory
    if (P.isUndefined(directory)) return this.browseUrl

    const segments = A.filter(
      A.map(Str.split(directory, "/"), trimSpace),
      (segment) => Str.isNonEmpty(segment) && segment !== "."
    )
    if (A.some(segments, (segment) => segment === "..")) return O.none()
    if (A.isReadonlyArrayEmpty(segments)) return this.browseUrl

    return O.flatMap(this.browseUrl, (url) =>
      O.flatMap(directoryPathOf(url), (path) =>
        O.map(
          O.all(A.map(segments, (segment) => Result.getSuccess(Result.try(() => encodeURIComponent(segment))))),
          (encodedSegments) => `${url}/${path}/${A.join(encodedSegments, "/")}`
        )
      )
    )
  }

  /**
   * The `repository` field: the shorthand string or the object form, always decoded to a {@link Repository}, and
   * always re-encoded in the form it was read from.
   *
   * **Example** (Decode a repository shorthand)
   *
   * ```ts
   * import { Repository } from "@beep/package-json/Repository"
   *
   * void Repository.FromValue.decodeEffect("effected/kit")
   * ```
   *
   * @category converting
   */
  static readonly FromValue = S.Union([S.Record(S.String, S.Unknown), S.String]).pipe(
    S.decodeTo(
      S.instanceOf(Repository),
      SchemaTransformation.transformEffect({
        decode: (input: FieldWire): Effect.Effect<Repository, SchemaIssue.Issue> => {
          if (P.isString(input)) {
            const repository = Repository.make({ url: input })
            MutableRef.set(repository.#wire, input)
            return Effect.succeed(repository)
          }
          return RepositoryFields.decodeUnknownEffect(input).pipe(
            Effect.mapBoth({
              onFailure: (error) => error.issue,
              onSuccess: (fields) => {
                const rest = restOf(input, KNOWN_REPOSITORY_KEYS)
                const repository = Repository.make({
                  ...(P.isNotUndefined(fields.type) ? { type: fields.type } : {}),
                  url: fields.url,
                  ...(P.isNotUndefined(fields.directory) ? { directory: fields.directory } : {}),
                  ...(!R.isEmptyReadonlyRecord(rest) ? { rest } : {})
                })
                MutableRef.set(repository.#wire, input)
                return repository
              }
            })
          )
        },
        encode: (repository: Repository) =>
          Effect.succeed<FieldWire>(encodeRepositoryWire({ repository, wire: MutableRef.get(repository.#wire) }))
      })
    ),
    withStatics((schema) => ({
      ...wireCodecStatics(schema),
      FromJson: S.fromJsonString(schema).pipe(
        withStatics((jsonSchema) => ({
          decodeEffect: S.decodeEffect(jsonSchema),
          decodeUnknownEffect: S.decodeUnknownEffect(jsonSchema),
          encodeEffect: S.encodeEffect(jsonSchema),
          encodeUnknownEffect: S.encodeUnknownEffect(jsonSchema)
        }))
      )
    }))
  )
}

export declare namespace Repository {
  /**
   * `Repository` as it is encoded.
   *
   * @see {@link Repository} for the schema that checks fields such as `type` and `url`
   * @category models
   */
  export interface Encoded {
    readonly type?: string
    readonly url: string
    readonly directory?: string
    readonly rest?: { readonly [x: string]: unknown }
  }
}

/**
 * Where to report problems with a package.
 *
 * **Details**
 *
 * npm permits a bare URL string, or an object with `url`, `email`, or both — an email-only entry is legal, which is
 * why `url` is optional.
 *
 * **Example** (Construct an email-only issue contact)
 *
 * ```ts
 * import { Bugs } from "@beep/package-json/Repository"
 *
 * const contact = Bugs.make({ email: "bugs@example.com" })
 * contact.email // => "bugs@example.com"
 * ```
 *
 * @see {@link Bugs.Encoded} for fields such as `url` and `email`
 * @category models
 */
export class Bugs extends S.Class<Bugs, { readonly brand: unique symbol }>($I.id("Bugs"))(
  {
    /** The issue-tracker URL. */
    url: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The issue-tracker URL." })),
    /** The address to mail instead of, or alongside, filing an issue. */
    email: S.optionalKey(ManifestEmail).pipe(
      S.annotateKey({ description: "The address to mail instead of, or alongside, filing an issue." })
    ),
    /** Keys outside the documented set, preserved so encoding does not drop them. */
    rest: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({
        description: "Keys outside the documented set, preserved so encoding does not drop them."
      })
    )
  },
  { description: "Where to report problems with a package." }
) {
  readonly #wire = MutableRef.make<FieldWire | undefined>(undefined)

  static readonly is = S.is(Bugs)
  static readonly decodeEffect = S.decodeEffect(Bugs)
  static readonly encodeEffect = S.encodeEffect(Bugs)
  static readonly equivalence = S.toEquivalence(Bugs)

  /**
   * The `bugs` field: a URL string or the object form.
   *
   * **Example** (Decode an issue tracker URL)
   *
   * ```ts
   * import { Bugs } from "@beep/package-json/Repository"
   *
   * void Bugs.FromValue.decodeEffect("https://example.com/issues")
   * ```
   *
   * @category converting
   */
  static readonly FromValue = S.Union([S.Record(S.String, S.Unknown), S.String]).pipe(
    S.decodeTo(
      S.instanceOf(Bugs),
      SchemaTransformation.transformEffect({
        decode: (input: FieldWire): Effect.Effect<Bugs, SchemaIssue.Issue> => {
          if (P.isString(input)) {
            const bugs = Bugs.make({ url: input })
            MutableRef.set(bugs.#wire, input)
            return Effect.succeed(bugs)
          }
          return BugsFields.decodeUnknownEffect(input).pipe(
            Effect.mapBoth({
              onFailure: (error) => error.issue,
              onSuccess: (fields) => {
                const rest = restOf(input, KNOWN_BUGS_KEYS)
                const bugs = Bugs.make({
                  ...(P.isNotUndefined(fields.url) ? { url: fields.url } : {}),
                  ...(P.isNotUndefined(fields.email) ? { email: fields.email } : {}),
                  ...(!R.isEmptyReadonlyRecord(rest) ? { rest } : {})
                })
                MutableRef.set(bugs.#wire, input)
                return bugs
              }
            })
          )
        },
        encode: (bugs: Bugs) => Effect.succeed<FieldWire>(encodeBugsWire({ bugs, wire: MutableRef.get(bugs.#wire) }))
      })
    ),
    withStatics(wireCodecStatics)
  )
}

export declare namespace Bugs {
  /**
   * `Bugs` as it is encoded.
   *
   * @see {@link Bugs} for the schema that checks fields such as `url` and `email`
   * @category models
   */
  export interface Encoded {
    readonly url?: string
    readonly email?: ManifestEmail.Encoded
    readonly rest?: { readonly [x: string]: unknown }
  }
}
