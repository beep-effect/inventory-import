/**
 * Lazy STARTPOSITION / MAXRESULTS pagination over QuickBooks Online SQL-like Accounting queries.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { QuickBooksApiError } from "./QuickBooksError.errors.ts"
import type { QuickBooksJsonRecord, QuickBooksQueryPage } from "./QuickBooksModel.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Default page size for paginated QuickBooks Online queries.
 *
 * @category constants
 */
export const DEFAULT_QUERY_PAGE_SIZE = 100

/**
 * Maximum page size Intuit permits for Accounting query MAXRESULTS.
 *
 * @category constants
 */
export const MAX_QUERY_PAGE_SIZE = 1000

const defaultPageSizeEffect = Effect.succeed(DEFAULT_QUERY_PAGE_SIZE)
const defaultStartPositionEffect = Effect.succeed(1)

/**
 * Pagination parameters for streaming QuickBooks Online Accounting query results
 *
 * @see {@link QuickBooksQueryPagination.Encoded} for the `pageSize` and `startPosition` fields
 * @category models
 */
export class QuickBooksQueryPagination extends S.Opaque<QuickBooksQueryPagination, { readonly brand: unique symbol }>()(
  S.Struct({
    pageSize: S.Int.check(S.isBetween({ minimum: 1, maximum: MAX_QUERY_PAGE_SIZE })).pipe(
      S.annotateKey({ description: "Number of records requested per page (1 to 1000)" }),
      S.withConstructorDefault(defaultPageSizeEffect),
      S.withDecodingDefaultTypeKey(defaultPageSizeEffect)
    ),
    startPosition: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "1-based starting offset for the first page" }),
      S.withConstructorDefault(defaultStartPositionEffect),
      S.withDecodingDefaultTypeKey(defaultStartPositionEffect)
    )
  }).pipe(
    $I.annotate("QuickBooksQueryPagination", {
      description: "Pagination parameters for streaming QuickBooks Online Accounting query results"
    })
  )
) {
  static readonly default: QuickBooksQueryPagination = QuickBooksQueryPagination.make({})
}

export declare namespace QuickBooksQueryPagination {
  /**
   * Encoded query pagination options.
   *
   * @see {@link QuickBooksQueryPagination} for the schema that checks the `pageSize` and `startPosition` fields
   * @category models
   */
  export interface Encoded {
    readonly pageSize?: number
    readonly startPosition?: number
  }
}

/**
 * Appends STARTPOSITION and MAXRESULTS clauses to a QuickBooks Online SELECT query without mutating existing filters.
 *
 * @category formatting
 */
export const buildPagedQuery = (input: {
  readonly baseQuery: string
  readonly startPosition: number
  readonly maxResults: number
}): string => {
  const cleaned = Str.replace(/\s+(STARTPOSITION|MAXRESULTS)\s+\d+/gi, "")(input.baseQuery)
  return `${cleaned} STARTPOSITION ${input.startPosition} MAXRESULTS ${input.maxResults}`
}

/**
 * Streams entity records lazily across QuickBooks Online query pages, terminating on a short or empty page and honoring fiber interruption.
 *
 * @category combinators
 */
export const paginateQuery = <R>(input: {
  readonly pagination: QuickBooksQueryPagination
  readonly fetchPage: (page: {
    readonly startPosition: number
    readonly maxResults: number
  }) => Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, R>
}): Stream.Stream<QuickBooksJsonRecord, QuickBooksApiError, R> =>
  Stream.paginate(input.pagination.startPosition, (startPosition) =>
    input.fetchPage({ startPosition, maxResults: input.pagination.pageSize }).pipe(
      Effect.map((page) => {
        const items = page.items
        const next =
          A.isReadonlyArrayEmpty(items) || items.length < input.pagination.pageSize
            ? O.none<number>()
            : O.some(startPosition + items.length)
        return [items, next] as const
      })
    )
  )
