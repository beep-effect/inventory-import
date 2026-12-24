/**
 * A machine's enrollment in the shared turbo cache, as a schema: the cache Worker's address, the team, the principal
 * the token was minted for, and where the token is in 1Password (`reference`), never its value. `bun run beep cache enroll`
 * writes it once per machine, and every checkout and worktree on the machine reads it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

/**
 * The address of a turbo cache server
 *
 * **Details**
 *
 * An `https://` address with no query and no trailing slash. It stays text, as turbo reads it in `TURBO_API`: a
 * decoded `URL` writes itself back with a trailing slash, and turbo would then ask for `//v8/artifacts`.
 *
 * @see {@link CacheApi.Encoded} for the cache api supplied as a string
 * @category models
 */
export const CacheApi = S.String.check(
  S.isPattern(/^https:\/\/[^\s/?#]+(?:\/[^\s?#]*[^\s?#/])?$/, {
    expected: "an https:// address with no query and no trailing slash"
  })
).pipe($I.annotate("CacheApi", { description: "The address of a turbo cache server" }))

export type CacheApi = typeof CacheApi.Type
export declare namespace CacheApi {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CacheApi} for the schema that checks the cache api supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A team of the cache server, as turbo's TURBO_TEAM names it
 *
 * @see {@link CacheTeam.Encoded} for the cache team supplied as a string
 * @category models
 */
export const CacheTeam = S.String.check(
  S.isPattern(/^[a-z0-9][a-z0-9_-]*$/, { expected: "a team slug of lower-case letters, digits, - and _" })
).pipe($I.annotate("CacheTeam", { description: "A team of the cache server, as turbo's TURBO_TEAM names it" }))

export type CacheTeam = typeof CacheTeam.Type
export declare namespace CacheTeam {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CacheTeam} for the schema that checks the cache team supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The principal a cache token was minted for
 *
 * @see {@link CachePrincipal.Encoded} for the cache principal supplied as a string
 * @category models
 */
export const CachePrincipal = S.String.check(
  S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, { expected: "a principal's name of letters, digits, ., - and _" })
).pipe($I.annotate("CachePrincipal", { description: "The principal a cache token was minted for" }))

export type CachePrincipal = typeof CachePrincipal.Type
export declare namespace CachePrincipal {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CachePrincipal} for the schema that checks the cache principal supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A 1Password secret reference, op://<vault>/<item>/<field>
 *
 * **Details**
 *
 * The reference names where the secret is, never what it is, so it may be written to a file and printed. A field in a
 * section, `op://<vault>/<item>/<section>/<field>`, is a reference too. Item names may hold spaces.
 *
 * @see {@link OpReference.Encoded} for the op reference supplied as a string
 * @category models
 */
export const OpReference = S.String.check(
  S.isPattern(/^op:\/\/[^/\n]+\/[^/\n]+\/[^/\n]+(?:\/[^/\n]+)?$/, {
    expected: "a 1Password reference, op://<vault>/<item>/<field>"
  })
).pipe($I.annotate("OpReference", { description: "A 1Password secret reference, op://<vault>/<item>/<field>" }))

export type OpReference = typeof OpReference.Type
export declare namespace OpReference {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link OpReference} for the schema that checks the op reference supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * This machine's enrollment in the shared turbo cache
 *
 * **Details**
 *
 * Written once per machine by `bun run beep cache enroll`, as JSON, at `machineFileOf`'s path. The token is a
 * reference: its value is read with `op read` for each run and never written anywhere.
 *
 * @see {@link CacheEnrollment.Encoded} for fields such as `api` and `team`
 * @see {@link CacheEnrollmentJson} for how to read the settings from JSON
 * @see {@link OpReference} for how the configuration names the location of a token
 * @category models
 */
export class CacheEnrollment extends S.Opaque<CacheEnrollment, { readonly brand: unique symbol }>()(
  S.Struct({
    api: CacheApi.pipe(S.annotateKey({ description: "The cache Worker's address" })),
    team: CacheTeam.pipe(S.annotateKey({ description: "The team this repository's artifacts are kept under" })),
    principal: CachePrincipal.pipe(S.annotateKey({ description: "The principal the token was minted for" })),
    reference: OpReference.pipe(S.annotateKey({ description: "Where the cache token is in 1Password" }))
  }).pipe($I.annotate("CacheEnrollment", { description: "This machine's enrollment in the shared turbo cache" }))
) {}

export declare namespace CacheEnrollment {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CacheEnrollment} for the schema that checks input fields such as `api` and `team`
   * @category models
   */
  export interface Encoded {
    readonly api: string
    readonly team: string
    readonly principal: string
    readonly reference: string
  }
}

/**
 * The machine's enrollment as the JSON text of its file
 *
 * @see {@link CacheEnrollmentJson.Encoded} for the cache enrollment json supplied as a string
 * @see {@link CacheEnrollment} for the settings decoded from JSON
 * @category models
 */
export const CacheEnrollmentJson = S.fromJsonString(CacheEnrollment).pipe(
  $I.annotate("CacheEnrollmentJson", { description: "The machine's enrollment as the JSON text of its file" })
)

export type CacheEnrollmentJson = typeof CacheEnrollmentJson.Type
export declare namespace CacheEnrollmentJson {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CacheEnrollmentJson} for the schema that checks the cache enrollment json supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The cache Worker this repository's team is kept on, which `cache enroll` names unless told otherwise.
 *
 * @category constants
 */
export const defaultCacheApi: CacheApi = "https://beep-turbo-cache.beep-effect.workers.dev"

/**
 * This repository's team on the cache Worker, which `cache enroll` names unless told otherwise.
 *
 * @category constants
 */
export const defaultCacheTeam: CacheTeam = "inventory"

/**
 * A variable's value when it holds something but blanks: an unset variable and a blank one read alike.
 *
 * @category getters
 */
export const given = (value: O.Option<string>): O.Option<string> =>
  value.pipe(O.filter((text) => Str.isNonEmpty(Str.trim(text))))

/**
 * Each key of an enrollment, with the words that say what it must hold.
 *
 * @category constants
 */
export const enrollmentKeys = [
  { key: "api", expected: "an https:// address with no query and no trailing slash", valid: S.is(CacheApi) },
  { key: "team", expected: "a team slug of lower-case letters, digits, - and _", valid: S.is(CacheTeam) },
  { key: "principal", expected: "a principal's name of letters, digits, ., - and _", valid: S.is(CachePrincipal) },
  { key: "reference", expected: "a 1Password reference, op://<vault>/<item>/<field>", valid: S.is(OpReference) }
] as const

/**
 * What is wrong with what claims to be an enrollment, in fixed words that never repeat a value: each key that is
 * missing, and each that does not hold what it must; none when it is an enrollment.
 *
 * **Details**
 *
 * The words name the key and what it must hold, never what it holds, so a token written where a reference belongs is
 * not printed back.
 *
 * @category getters
 */
export const enrollmentFaultsOf = (
  fields: R.ReadonlyRecord<string, unknown>
): ReadonlyArray<{ readonly key: string; readonly words: string }> =>
  A.flatMap(enrollmentKeys, ({ key, expected, valid }) =>
    !R.has(fields, key)
      ? [{ key, words: "is missing" }]
      : valid(fields[key])
        ? []
        : [{ key, words: `is not ${expected}` }]
  )

/** Whether a JSON value is an object of keys, not an array. */
const isFields = S.is(S.Record(S.String, S.Unknown))

/**
 * What is wrong with the text of a machine's file, in fixed words that never repeat a value: not JSON, not an object,
 * or its faulty keys; none when it holds an enrollment.
 *
 * @category getters
 */
export const enrollmentTextFaultOf = (text: string): O.Option<string> =>
  UnknownValue.FromJson.decodeOption(text).pipe(
    O.match({
      onNone: () => O.some("it is not valid JSON"),
      onSome: (value) =>
        isFields(value)
          ? O.some(enrollmentFaultsOf(value)).pipe(
              O.filter(A.isReadonlyArrayNonEmpty),
              O.map((faults) =>
                A.join(
                  A.map(faults, ({ key, words }) => `the key \`${key}\` ${words}`),
                  "; "
                )
              )
            )
          : O.some("it is not a JSON object")
    })
  )

/**
 * Where this machine's enrollment is kept: the file `turbo-cache.json` in the folder `beep/inventory-import` of
 * `$XDG_CONFIG_HOME`, or of `~/.config` when that variable is unset or blank; none when neither it nor `HOME` is set.
 *
 * @category getters
 */
export const machineFileOf = (input: {
  readonly configHome: O.Option<string>
  readonly home: O.Option<string>
}): O.Option<string> =>
  given(input.configHome).pipe(
    O.orElse(() =>
      input.home.pipe(
        given,
        O.map((home) => `${home}/.config`)
      )
    ),
    O.map((folder) => `${folder}/beep/inventory-import/turbo-cache.json`)
  )

/**
 * The local turbo cache folder a run uses: the one `TURBO_CACHE_DIR` names when it is set and not blank, else the
 * machine's shared `~/.cache/beep/turbo`; none when neither it nor `HOME` is set.
 *
 * **Details**
 *
 * The check runner names the shared folder to turbo when the run names none, and the pre-push hook reads the same
 * folder, so every worktree on a machine shares one local cache.
 *
 * @category getters
 */
export const localFolderOf = (input: {
  readonly turboCacheDir: O.Option<string>
  readonly home: O.Option<string>
}): O.Option<string> =>
  given(input.turboCacheDir).pipe(
    O.orElse(() =>
      input.home.pipe(
        given,
        O.map((home) => `${home}/.cache/beep/turbo`)
      )
    )
  )
