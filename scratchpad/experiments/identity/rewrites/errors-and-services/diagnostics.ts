/**
 * What still refuses a wrong error or service declaration once its name comes from `$I.id`. Read by
 * `bun run scratch:check`, never run.
 *
 * Four wrong declarations were written here, each under a `@ts-expect-error`, and `bun run scratch:check` was read
 * (2026-12-03). `@ts-expect-error` does not silence an Effect diagnostic (nor did the compiler call the directive
 * unused), so they cannot be kept green and were removed. The compiler refused none of them. The checker printed:
 *
 * ```text
 * diagnostics.ts(19,51): error TS377046: The `Self` type parameter for this class should be `WrongSelfError`. effect(classSelfMismatch)
 * diagnostics.ts(33,55): error TS377046: The `Self` type parameter for this class should be `WrongSelfService`. effect(classSelfMismatch)
 * diagnostics.ts(45,46): error TS377141: Add `{ readonly brand: unique symbol }` as the second type argument. [...] effect(schemaClassMissingBrand)
 * diagnostics.ts(55,70): error TS377049: This key does not match the deterministic key for this declaration. The expected key is `@inventory/scratchpad/experiments/identity/rewrites/errors-and-services/diagnostics/LiteralKey`. effect(deterministicKeys)
 * ```
 *
 * for these four, in that order:
 *
 * ```ts
 * class WrongSelfError extends S.TaggedError<StrayError, Brand>($I.id("WrongSelfError"))("WrongSelfError", {}, { description }) {}
 * class WrongSelfService extends Context.Service<StrayError, Shape>()($I.id("WrongSelfService")) {}
 * class Unbranded extends S.TaggedError<Unbranded>($I.id("Unbranded"))("Unbranded", {}, { description }) {}
 * class LiteralKey extends Context.Service<LiteralKey, Shape>()("@inventory/kernel/LiteralKey") {}
 * ```
 *
 * So `classSelfMismatch` and the brand check still read a tagged error and a service named through `$I.id`, and
 * `deterministicKeys` still refuses a literal key (with its own path formula, which no `$I.id` key equals). What
 * stays below is every wrong declaration that NEITHER the compiler NOR the language service refuses: each is the
 * identity law's to refuse, or nobody's.
 *
 * @packageDocumentation
 */
import * as Context from "effect/Context"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

interface Shape {
  readonly n: number
}

/**
 * The class the wrong `Self` arguments below name.
 *
 * @category errors
 */
export class StrayError extends S.TaggedError<StrayError, { readonly brand: unique symbol }>($I.id("StrayError"))(
  "StrayError",
  {},
  { description: "The class the wrong Self arguments name" }
) {}

/**
 * A wrong `Self` on a middleware. `classSelfMismatch` does not read `HttpApiMiddleware.Service`, and the composer is not
 * why: the same class with a literal key (next) is not refused either. Nobody refuses it today, nor after.
 *
 * @category middleware
 */
export class WrongSelfMiddleware extends HttpApiMiddleware.Service<StrayError>()($I.id("WrongSelfMiddleware")) {}

/**
 * The same wrong `Self` with a literal key, as today's code could write it.
 *
 * @category middleware
 */
export class WrongSelfMiddlewareLiteral extends HttpApiMiddleware.Service<StrayError>()(
  "@inventory/kernel/WrongSelfMiddlewareLiteral"
) {}

/**
 * A tag that is not the class's name: a law's to refuse (the tag equals the class).
 *
 * @category errors
 */
export class TagMismatch extends S.TaggedError<TagMismatch, { readonly brand: unique symbol }>($I.id("TagMismatch"))(
  "SomethingElse",
  {},
  { description: "A tagged error whose tag is not its name" }
) {}

/**
 * An identifier that is not the class's name: the law's (the literal in `$I.id` equals the class).
 *
 * @category errors
 */
export class IdMismatch extends S.TaggedError<IdMismatch, { readonly brand: unique symbol }>($I.id("Elsewhere"))(
  "IdMismatch",
  {},
  { description: "A tagged error whose identifier names another" }
) {}

/**
 * A service key that names another class: the law's.
 *
 * @category services
 */
export class KeyMismatch extends Context.Service<KeyMismatch, Shape>()($I.id("ElsewhereToo")) {}

/**
 * A tagged error with no annotation record, so no description: the law's (decision "a class or error record is plain
 * and the law holds its description"). Effect's record is optional, so the type cannot.
 *
 * @category errors
 */
export class Undescribed extends S.TaggedError<Undescribed, { readonly brand: unique symbol }>($I.id("Undescribed"))(
  "Undescribed",
  {}
) {}

/**
 * The name `StrayError` given a second time in the package, to a service: the law's (a name is given once). At run
 * time the two keys are equal strings, and a `Context` would hold one under the other's key.
 *
 * @category services
 */
export class Twice extends Context.Service<Twice, Shape>()($I.id("StrayError")) {}
