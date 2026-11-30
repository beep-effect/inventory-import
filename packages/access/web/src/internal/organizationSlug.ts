/**
 * The slug Better Auth's organization plugin requires of a new organization, read from the name the person typed. The
 * one thing a reader must not break: every name gives a slug (one with no letter or digit reads as "organization"),
 * and a short random suffix keeps two organizations of the same name apart. Sign-up and the page that creates a first
 * organization both make theirs here.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity, pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

/**
 * The words of an organization's slug, read from its name: lowercase letters and digits joined by hyphens, forty
 * characters at most. A name with no letter or digit reads as "organization", so the plugin always gets a slug.
 */
const OrganizationSlugStem = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(
    S.String,
    SchemaTransformation.transform({
      decode: (name) => {
        const stem = pipe(name, Str.replace(/[^a-z0-9]+/g, "-"), Str.replace(/^-|-$/g, ""), Str.slice(0, 40))
        return Str.isEmpty(stem) ? "organization" : stem
      },
      encode: identity
    })
  )
).annotate({ description: "The words of an organization's slug, read from the name the person typed." })

/** A slug the organization plugin requires: the name's words, plus a short suffix so two names can match. */
export const slugFor = (name: string): Effect.Effect<string> =>
  S.decodeEffect(OrganizationSlugStem)(name).pipe(
    Effect.orDie,
    Effect.map((stem) => `${stem}-${Str.takeLeft(SecureRandom.uuidV4Unsafe(), 6)}`)
  )
