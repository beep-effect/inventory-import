/**
 * Selects and fingerprints the declarations whose categories need documentation review.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor } from "./DocExtract.service.ts"
import type { DocReviewTarget } from "./DocLoopReview.schema.ts"

const DigestLedger = S.String.check(S.isPattern(/^[a-f0-9]{64}$/)).pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
)
const encoder = new TextEncoder()

/**
 * The package-local evidence ledger for reviews of written categories.
 *
 * @category getters
 */
export const categoryLedgerFile = (pkg: DocPackage): string => `${pkg.dir}/ledgers/docs-categories-reviewed.json`

/**
 * Reads the original category review ledger and its decoded fingerprints.
 *
 * @category programs
 */
export const readCategoryLedger = Effect.fn("Docs.readCategoryLedger")(function* (
  file: string
): Effect.fn.Return<{ readonly before: string | null; readonly hashes: ReadonlyArray<string> }, RepoError, Repo> {
  const repo = yield* Repo
  const path = repo.join(repo.root, file)
  if (!(yield* repo.exists(path))) return { before: null, hashes: [] }
  const before = yield* repo.text(path)
  const hashes = yield* DigestLedger.decodeEffect(before).pipe(
    Effect.mapError((error) => RepoError.make({ path: file, message: error.message }))
  )
  return { before, hashes }
})

/**
 * Encodes the reviewed category fingerprints for a package ledger.
 *
 * @category programs
 */
export const encodeCategoryLedger = Effect.fn("Docs.encodeCategoryLedger")(function* (input: {
  readonly file: string
  readonly hashes: ReadonlyArray<string>
}): Effect.fn.Return<string, RepoError> {
  const json = yield* DigestLedger.encodeEffect(A.sort(A.dedupe(input.hashes), Order.String)).pipe(
    Effect.mapError((error) => RepoError.make({ path: input.file, message: error.message }))
  )
  return `${json}\n`
})

/**
 * Lists existing blocks with a written category or a function whose category must be assigned by a reader.
 *
 * @category programs
 */
export const categoryReviewTargets = Effect.fn("Docs.categoryReviewTargets")(function* (
  pkg: DocPackage
): Effect.fn.Return<
  {
    readonly rows: ReadonlyArray<{
      readonly target: Omit<DocReviewTarget, "line" | "text">
      readonly start: number
      readonly hash: string
    }>
    readonly missing: number
  },
  RepoError,
  Repo | DocExtractor
> {
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const fingerprints = yield* extractor.fingerprintSources(pkg)
  const records = A.filter(fingerprints, (source) => source.reviewCategory)
  const blocks = A.flatMap(records, (record) =>
    O.match(record.block, {
      onNone: () => [],
      onSome: (block) => [{ record, block }]
    })
  )
  const groups = A.groupBy(blocks, ({ record, block }) => `${record.file}:${block.range[0]}`)
  const rows = yield* Effect.forEach(
    R.toEntries(groups),
    Effect.fnUntraced(function* ([id, [first, ...rest]]): Effect.fn.Return<{
      readonly target: Omit<DocReviewTarget, "line" | "text">
      readonly start: number
      readonly hash: string
    }> {
      const group = [first, ...rest]
      const text = first.block.text
      const code = A.join(
        A.dedupe(A.flatMap(group, ({ record }) => A.map(record.segments, (segment) => segment.text))),
        "\n\n"
      )
      const evidence = A.join([text, ...A.flatMap(group, ({ record }) => [record.id, record.code]), code], "\u0000")
      const hash = yield* repo.sha256(encoder.encode(evidence))
      return {
        target: {
          id,
          file: first.record.file,
          kind: "DocBlock",
          code,
          categoryOnly: true,
          categoryMissing: A.some(group, ({ record }) => record.categoryMissing),
          context: "Judge the written category only. A function without a written category needs one."
        },
        start: first.block.range[0],
        hash
      }
    }),
    { concurrency: 8 }
  )
  return { rows, missing: records.length - blocks.length }
})
