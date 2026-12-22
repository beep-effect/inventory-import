/**
 * Cursor pagination: the request a caller sends and the page of results that comes back.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Cursor and counters
// -----------------------------------------------------------------------------

/**
 * Opaque cursor naming where the next page starts, issued by the previous response.
 *
 * **Details**
 *
 * Opaque cursor naming where the next page starts.
 *
 * A token is only meaningful to the endpoint that issued it and only for the
 * same query. Omit the token from the first {@link PageRequest}, then copy the token
 * from the previous {@link Page} verbatim.
 *
 * **Example** (Brand a page token)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PageToken } from "@beep/table-schema/Page"
 *
 * const isToken = S.is(PageToken)
 * const verdicts = [isToken(PageToken.make("v1.000000000000000a")), isToken("")]
 * verdicts // => [true, false]
 * ```
 *
 * @see {@link PageToken.Encoded} for the page token supplied as a string
 * @category models
 */
export const PageToken = S.NonEmptyString.pipe(
  S.brand("PageToken"),
  $I.annotate("PageToken", {
    description: "Opaque cursor naming where the next page starts, issued by the previous response."
  })
)

export type PageToken = typeof PageToken.Type

export declare namespace PageToken {
  /**
   * `PageToken` on the wire.
   *
   * @see {@link PageToken} for the schema that checks the page token supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Largest number of items a caller is willing to receive in one page.
 *
 * **Details**
 *
 * The size is a request, not a promise: read the {@link PageToken}, not the number
 * of items returned, to learn whether more pages exist.
 *
 * A page size is an integer of at least one.
 *
 * **Example** (Reject an empty page size)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PageSize } from "@beep/table-schema/Page"
 *
 * const isPageSize = S.is(PageSize)
 * const verdicts = [isPageSize(100), isPageSize(0), isPageSize(2.5)]
 * verdicts // => [true, false, false]
 * ```
 *
 * @see {@link PageSize.Encoded} for the page size supplied as a number
 * @category models
 */
export const PageSize = S.Int.check(
  S.isGreaterThanOrEqualTo(1, {
    title: "Page Size",
    description: "A page size of at least one item.",
    expected: "a page size of at least one item"
  })
).pipe(
  $I.annotate("PageSize", {
    description: "Largest number of items a caller is willing to receive in one page."
  })
)

export type PageSize = typeof PageSize.Type

export declare namespace PageSize {
  /**
   * `PageSize` on the wire.
   *
   * @see {@link PageSize} for the schema that checks the page size supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Number of items across every page of a listing, carried on the wire as a decimal string.
 *
 * **Details**
 *
 * Number of items across every page of a listing, decoded from the decimal string the wire carries.
 *
 * The platform sends the count as a decimal string. It decodes to a `bigint`,
 * so a count beyond the exact range of a JSON number loses no digit, and
 * encodes back to a decimal string.
 *
 * A total count is never negative. A {@link Page} can omit it when the source supplies no total.
 *
 * **Example** (Decode a total count)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { TotalCount } from "@beep/table-schema/Page"
 *
 * const count = await Effect.runPromise(S.decodeEffect(TotalCount)("9007199254740993"))
 * const wire = await Effect.runPromise(S.encodeEffect(TotalCount)(count))
 * wire // => "9007199254740993"
 * ```
 *
 * **Example** (Reject a count that is not a whole number of items)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { TotalCount } from "@beep/table-schema/Page"
 *
 * const decode = S.decodeOption(TotalCount)
 * const accepted = A.map(["0", "42", "-1", "1.5", "many"], (wire) => O.isSome(decode(wire)))
 * accepted // => [true, true, false, false, false]
 * ```
 *
 * @see {@link TotalCount.Encoded} for the total count supplied as a string
 * @category models
 */
export const TotalCount = S.BigIntFromString.check(
  S.isGreaterThanOrEqualToBigInt(BigInt("0"), {
    title: "Total Count",
    description: "A count of items that is zero or more.",
    expected: "a total count of zero or more"
  })
).pipe(
  $I.annotate("TotalCount", {
    description: "Number of items across every page of a listing, carried on the wire as a decimal string."
  })
)

export type TotalCount = typeof TotalCount.Type

export declare namespace TotalCount {
  /**
   * `TotalCount` on the wire.
   *
   * @see {@link TotalCount} for the schema that checks the total count supplied as a string
   * @category models
   */
  export type Encoded = string
}

// -----------------------------------------------------------------------------
// Request
// -----------------------------------------------------------------------------

/**
 * Paging arguments a caller sends with a list request.
 *
 * **Details**
 *
 * Without a {@link PageSize} the endpoint picks its default. Without a
 * {@link PageToken} it starts from the first page. The list requests of the library are
 * built from these fields and do not declare their own: the object load request
 * and the read options take both, the link load request takes the token only.
 *
 * **Example** (Ask for the first page)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { PageRequest } from "@beep/table-schema/Page"
 *
 * const first = PageRequest.make({ pageSize: O.some(50) })
 * const wire = await Effect.runPromise(S.encodeEffect(PageRequest)(first))
 * wire // => { pageSize: 50 }
 * ```
 *
 * @see {@link PageRequest.Encoded} for the `pageSize` and `pageToken` fields
 * @category models
 */
export class PageRequest extends S.Opaque<PageRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    pageSize: S.OptionFromOptionalKey(PageSize).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Largest number of items wanted, absent to accept the endpoint's default." })
    ),
    pageToken: S.OptionFromOptionalKey(PageToken).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Cursor from the previous response, absent on the first request." })
    )
  }).pipe(
    $I.annotate("PageRequest", {
      description: "Paging arguments a caller sends with a list request."
    })
  )
) {}

export declare namespace PageRequest {
  /**
   * `PageRequest` on the wire.
   *
   * @see {@link PageRequest} for the schema that checks the `pageSize` and `pageToken` fields
   * @category models
   */
  export interface Encoded {
    readonly pageSize?: PageSize.Encoded
    readonly pageToken?: PageToken.Encoded
  }
}

// -----------------------------------------------------------------------------
// Response
// -----------------------------------------------------------------------------

/**
 * Builds the schema of one page of a listing whose items are decoded by `item`.
 *
 * **When to use**
 *
 * Use to declare the response of any list endpoint, then name it where it is
 * declared with the declaring package's own `$I.annotate`, so each page is
 * told apart in errors and generated documents.
 *
 * **Details**
 *
 * The result is a plain struct schema, generic in the item schema: its decoded
 * `data` holds the item's decoded type and its encoded `data` holds the item's
 * wire type. `nextPageToken` and `totalCount` are absent keys on the wire and
 * `Option`s in the domain, both defaulting to none in `make`. Wrap the result
 * in an `S.Opaque` class at the use site when the page deserves a nominal type.
 * An endpoint that always reports its count spreads the page's fields and
 * declares `totalCount` again as required, as the object load response does.
 *
 * `Item`: Schema of one item of the page.
 *
 * `item`: Schema that decodes one item.
 *
 * It returns a struct schema of `data`, `nextPageToken` and `totalCount`, without a name.
 *
 * **Example** (Decode a page of names)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { Page } from "@beep/table-schema/Page"
 *
 * const NamePage = Page(S.NonEmptyString)
 * const page = await Effect.runPromise(
 *   S.decodeEffect(NamePage)({ data: ["Ada", "Grace"], nextPageToken: "v1.next", totalCount: "2" })
 * )
 * const summary = [page.data.length, O.isSome(page.nextPageToken), O.isSome(page.totalCount)]
 * summary // => [2, true, true]
 * ```
 *
 * @category constructors
 */
export const Page = <Item extends S.Constraint>(item: Item) =>
  S.Struct({
    data: S.Array(item).annotateKey({ description: "Items of this page, in the order the endpoint returned them." }),
    nextPageToken: S.OptionFromOptionalKey(PageToken).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Cursor of the following page, absent when this page is the last." })
    ),
    totalCount: S.OptionFromOptionalKey(TotalCount).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Number of items across every page, when the endpoint reports it." })
    )
  })
