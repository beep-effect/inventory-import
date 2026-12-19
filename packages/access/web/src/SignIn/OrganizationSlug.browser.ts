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
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "../internal/identity.ts"

/**
 * The words of an organization's slug, read from its name: lowercase letters and digits joined by hyphens, forty
 * characters at most. A name with no letter or digit reads as "organization", so the plugin always gets a slug.
 */
const OrganizationSlugStem = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(
    S.NonEmptyString.check(S.isMaxLength(40), S.isPattern(/^[a-z0-9][a-z0-9-]*$/)),
    SchemaTransformation.transform({
      decode: (name) => {
        const stem = pipe(name, Str.replace(/[^a-z0-9]+/g, "-"), Str.replace(/^-|-$/g, ""), Str.slice(0, 40))
        return Str.isEmpty(stem) ? "organization" : stem
      },
      encode: identity
    })
  ),
  $I.annotate("OrganizationSlugStem", {
    description: "The words of an organization's slug, read from the name the person typed."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)
/**
 * The codec {@link slugFor} uses to read the stem before adding the random suffix.
 *
 * @category constants
 */
export const organizationSlugCodecs = { stem: OrganizationSlugStem }

/** The slug {@link organizationSlug} supplies to the organization plugin: the name's words, plus a short random
 * suffix.
 *
 * @category constructors
 */
export const slugFor = Effect.fn("OrganizationSlug.slugFor")(function* (
  name: string
): Effect.fn.Return<string, never, SecureRandom.SecureRandom> {
  // Every name reads as a stem ("organization" when it has no letter or digit), so the decode cannot fail.
  const stem = yield* OrganizationSlugStem.decodeEffect(name).pipe(
    Effect.catchTag("SchemaError", () =>
      Effect.die(Invariant.make({ message: "An organization's name did not read as a slug's words" }))
    )
  )
  const random = yield* SecureRandom.SecureRandom
  const suffix = yield* random.uuidV4()
  return `${stem}-${Str.takeLeft(suffix, 6)}`
})

/** Generates a slug with {@link slugFor} using the browser's Web Crypto at the auth boundary.
 *
 * @category constructors
 */
export const organizationSlug = Effect.fnUntraced(function* (
  name: string
): Effect.fn.Return<string, never, Scope.Scope> {
  const random = yield* Layer.build(SecureRandom.layerWebCrypto)
  return yield* slugFor(name).pipe(Effect.provideContext(random))
}, Effect.scoped)
