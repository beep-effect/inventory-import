/**
 * A machine's enrollment in the shared turbo cache, as a schema: the cache Worker's address, the team, the principal
 * the token was minted for, and where the token is in 1Password (`reference`), never its value. `bun run beep cache enroll`
 * writes it once per machine, and every checkout and worktree on the machine reads it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

/**
 * The address of a turbo cache server
 *
 * **Details**
 *
 * An `https://` address with no query and no trailing slash. It stays text, as turbo reads it in `TURBO_API`: a
 * decoded `URL` writes itself back with a trailing slash, and turbo would then ask for `//v8/artifacts`.
 *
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
   * @category models
   */
  export type Encoded = string
}

/**
 * A team of the cache server, as turbo's TURBO_TEAM names it
 *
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
   * @category models
   */
  export type Encoded = string
}

/**
 * The principal a cache token was minted for
 *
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

/** A variable's value when it holds something but blanks. */
const given = (value: O.Option<string>): O.Option<string> =>
  value.pipe(O.filter((text) => Str.isNonEmpty(Str.trim(text))))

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
