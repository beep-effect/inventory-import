/**
 * Reading GitHub's answers the way several resources need them: a listing decoded item by item, a read whose 404 means
 * "absent", text GitHub may send as null, and how far a paginated read goes when the caller did not say.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { GitHubError, GitHubErrorKind } from "../GitHubError.rules.ts"
import { PageOptions } from "../Rest.schema.ts"

/**
 * How a listing's items are decoded: the schema each item meets, the operation a failure names, and its reason.
 *
 * @category models
 */
export interface ListingDecode<A, I> {
  /** The schema each listed item is decoded against. */
  readonly schema: S.ConstraintCodec<A, I>
  /** The operation a decode failure names, such as `RepositorySecret.list`. */
  readonly operation: string
  /** Why the decode failed, in the words a log reader needs. */
  readonly reason: string
}

/**
 * Decode every item of a listing, in order, failing typed with kind `Decode` at the first item that does not match.
 *
 * **Details**
 *
 * Keys the schema does not name are dropped, so a listing keeps only the fields its record carries.
 *
 * @category converting
 */
export const decodeListing: {
  /**
   * Data-last: how to decode, giving a function of the listed items.
   *
   * **Example** (Decode a listing in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as S from "effect/Schema"
   *
   * import { decodeListing } from "./responses.ts"
   *
   * const how = { schema: S.Struct({ name: S.String }), operation: "Example.list", reason: "an unexpected item" }
   * Effect.runSync(pipe([{ name: "A" }], decodeListing(how))) // => [{ name: "A" }]
   * ```
   */
  <A, I>(how: ListingDecode<A, I>): (self: ReadonlyArray<NoInfer<I>>) => Effect.Effect<ReadonlyArray<A>, GitHubError>
  /**
   * Data-first: the listed items and how to decode them.
   *
   * **Example** (Decode a listing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { decodeListing } from "./responses.ts"
   *
   * const how = { schema: S.Struct({ name: S.String }), operation: "Example.list", reason: "an unexpected item" }
   * Effect.runSync(decodeListing([{ name: "A" }, { name: "B" }], how)) // => [{ name: "A" }, { name: "B" }]
   * ```
   */
  <A, I>(self: ReadonlyArray<NoInfer<I>>, how: ListingDecode<A, I>): Effect.Effect<ReadonlyArray<A>, GitHubError>
} = dual(2, <A, I>(self: ReadonlyArray<I>, how: ListingDecode<A, I>): Effect.Effect<ReadonlyArray<A>, GitHubError> => {
  const decode = S.decodeEffect(how.schema)
  return Effect.forEach(
    self,
    (item) =>
      decode(item).pipe(Effect.mapError((cause) => GitHubError.decode(how.operation, { reason: how.reason, cause }))),
    { concurrency: 1 }
  )
})

/**
 * Whether a read found its resource: `true` when it succeeds, `false` when GitHub answers 404, and any other failure
 * as it came.
 *
 * **Details**
 *
 * Only `NotFound` means absent. A 403 from a mis-scoped token still fails, where treating every failure as absence
 * would turn a permissions problem into a wrong answer.
 *
 * **Example** (Read a 404 as absent)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GitHubError } from "@beep/github/GitHubError"
 *
 * import { found } from "./responses.ts"
 *
 * GitHubError.notFound("Example.read", "thing").pipe(Effect.fail, found, Effect.runSync) // => false
 * Effect.succeed("payload").pipe(found, Effect.runSync) // => true
 * ```
 *
 * @category combinators
 */
export const found = <A, R>(read: Effect.Effect<A, GitHubError, R>): Effect.Effect<boolean, GitHubError, R> =>
  foundOption(read).pipe(Effect.map(O.isSome))

/**
 * What a read found: its value when it succeeds, `None` when GitHub answers 404, and any other failure as it came.
 *
 * **Details**
 *
 * As with {@link found}, only `NotFound` means absent.
 *
 * **Example** (Read a 404 as none)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { GitHubError } from "@beep/github/GitHubError"
 *
 * import { foundOption } from "./responses.ts"
 *
 * GitHubError.notFound("Example.read", "thing").pipe(Effect.fail, foundOption, Effect.runSync, O.isNone) // => true
 * Effect.succeed("payload").pipe(foundOption, Effect.runSync, O.isSome) // => true
 * ```
 *
 * @category combinators
 */
export const foundOption = <A, R>(read: Effect.Effect<A, GitHubError, R>): Effect.Effect<O.Option<A>, GitHubError, R> =>
  read.pipe(
    Effect.asSome,
    Effect.catchIf(GitHubError.hasKind(GitHubErrorKind.Enum.NotFound), () => Effect.succeedNone)
  )

/**
 * GitHub's text, or the empty string where it sent `null` or nothing.
 *
 * **Example** (Read a null body as empty)
 *
 * ```ts
 * import { textOrEmpty } from "./responses.ts"
 *
 * textOrEmpty(null) // => ""
 * textOrEmpty("notes") // => "notes"
 * ```
 *
 * @category converting
 */
export const textOrEmpty = (value: string | null | undefined): string => (P.isString(value) ? value : "")

/**
 * The page options a caller gave, or every page 100 at a time when it gave none.
 *
 * **Example** (Read every page when none were given)
 *
 * ```ts
 * import { PageOptions } from "@beep/github/Rest"
 *
 * import { pageOrAll } from "./responses.ts"
 *
 * pageOrAll(undefined) === PageOptions.all // => true
 * ```
 *
 * @category converting
 */
export const pageOrAll = (page: PageOptions | undefined): PageOptions => (P.isUndefined(page) ? PageOptions.all : page)

const DEFAULT_PER_PAGE = 100

/**
 * How many items one page asks for: the caller's `perPage`, or GitHub's ceiling of 100.
 *
 * **Example** (Default to full pages)
 *
 * ```ts
 * import { PageOptions } from "@beep/github/Rest"
 *
 * import { perPageOf } from "./responses.ts"
 *
 * perPageOf(PageOptions.make({})) // => 100
 * perPageOf(PageOptions.make({ perPage: 7 })) // => 7
 * ```
 *
 * @category getters
 */
export const perPageOf = (page: PageOptions): number => (P.isUndefined(page.perPage) ? DEFAULT_PER_PAGE : page.perPage)
