/**
 * The part of `docs check` that holds the lists on the laws page in order: in every list of the page, each item, a line
 * that starts `- **name**` with the lines under it, comes in the order of its name, compared in lower case with its
 * backticks left out.
 *
 * **Details**
 *
 * Each new law adds its item to one of these lists. Added at the end, or after the last law someone wrote, two lanes
 * that each add one meet on the same lines; in name order, two new laws land in two places unless their names sit
 * side by side.
 *
 * A list is a run of items with nothing between them but blank lines and the indented lines of an item. An item whose
 * first line holds no bold name is read by its first line's text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The page, from the repository's root.
 *
 * @category constants
 */
export const lawsPage = "docs/laws.md"

/**
 * The result of checking the laws page for alphabetical order
 *
 * **Details**
 *
 * What `docs check` finds in the lists on the laws page.
 *
 * @see {@link LawsPageFinding.Encoded} for the input alternatives `OutOfOrder.Encoded` and `Held.Encoded`
 * @category models
 */
export const LawsPageFinding = S.TaggedUnion({
  OutOfOrder: {
    line: S.Int.pipe(S.annotateKey({ description: "The line of the item out of order, counted from 1" })),
    name: S.String.pipe(S.annotateKey({ description: "The item's name" })),
    before: S.String.pipe(S.annotateKey({ description: "The name of the item above it, which sorts after it" }))
  },
  Held: {
    lists: S.Int.pipe(S.annotateKey({ description: "How many lists the page has" })),
    items: S.Int.pipe(S.annotateKey({ description: "How many items they hold" }))
  }
}).pipe(
  $I.annotate("LawsPageFinding", {
    description: "The result of checking the laws page for alphabetical order"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    lawsPageSentence: schema.match({
      OutOfOrder: ({ line, name, before }) =>
        err(
          `docs:check FAIL  ${lawsPage}:${line}, '${name}', comes after '${before}' but sorts before it. Each list of the\n` +
            "    page is in the order of its items' names (lower case, backticks left out), so two new laws land in two\n" +
            "    places: move the item, with the lines under it, to where its name sorts\n" +
            "    (explorations/merge-conflicts/decisions/2026-12-03-laws-page-sorted-and-no-tracked-ignored-file.md)."
        ),
      Held: ({ lists, items }) =>
        out(`docs:check OK  the ${items} items of ${lawsPage}'s ${lists} lists are each in the order of their names`)
    })
  }))
)

export type LawsPageFinding = typeof LawsPageFinding.Type
export declare namespace LawsPageFinding {
  /**
   * Narrows `LawsPageFinding` to records whose `_tag` is `"OutOfOrder"`.
   *
   * @category models
   */
  export type OutOfOrder = Extract<LawsPageFinding, { readonly _tag: "OutOfOrder" }>
  /**
   * The wire representation of the `OutOfOrder` case of `LawsPageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OutOfOrder {
    /**
     * The `OutOfOrder` case of `LawsPageFinding` in its serialized form, with `line`, `name`, `before`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OutOfOrder"
      readonly line: number
      readonly name: string
      readonly before: string
    }
  }
  /**
   * Narrows `LawsPageFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<LawsPageFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `LawsPageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `LawsPageFinding` in its serialized form, with `lists`, `items`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly lists: number
      readonly items: number
    }
  }
  /**
   * The encoded form accepted by the `LawsPageFinding` schema.
   *
   * @see {@link LawsPageFinding} for the schema that distinguishes the cases `OutOfOrder.Encoded` and `Held.Encoded`
   * @category models
   */
  export type Encoded = OutOfOrder.Encoded | Held.Encoded
}

/** One item of a list: the line it starts on and its name. */
interface Item {
  readonly line: number
  readonly name: string
}

/** An item's first line: `- ` at the start of the line. */
const isItem = Str.startsWith("- ")

/** A line inside an item: blank, or indented. */
const isInside = (line: string): boolean => Str.isEmpty(Str.trim(line)) || /^\s/.test(line)

/** An item's name: its first bold text, else its first line's text, without the `- `. */
const nameOf = (line: string): string =>
  pipe(
    O.fromNullishOr(/^- \*\*(.+?)\*\*/.exec(line)),
    O.flatMap((found) => A.get(found, 1)),
    O.getOrElse(() => Str.slice(2)(line))
  )

/** What an item's name is sorted by: lower case, its backticks left out. */
const sortKey = (name: string): string => Str.toLowerCase(Str.replaceAll("`", "")(name))

/**
 * The page's lists, each the items in it, in the page's order.
 *
 * @category getters
 */
export const listsOf = (text: string): ReadonlyArray<ReadonlyArray<Item>> => {
  const read = A.reduce(
    Str.split("\n")(text),
    { closed: A.empty<ReadonlyArray<Item>>(), open: A.empty<Item>(), inList: false },
    ({ closed, open, inList }, line, index) => {
      if (!isItem(line)) return { closed, open, inList: inList && isInside(line) }
      const item: Item = { line: index + 1, name: nameOf(line) }
      if (inList) return { closed, open: A.append(open, item), inList }
      return {
        closed: A.isReadonlyArrayNonEmpty(open) ? A.append(closed, open) : closed,
        open: A.of(item),
        inList: true
      }
    }
  )
  return A.isReadonlyArrayNonEmpty(read.open) ? A.append(read.closed, read.open) : read.closed
}

/**
 * Each item of a list that sorts before the item above it.
 *
 * @category getters
 */
export const outOfOrder = (lists: ReadonlyArray<ReadonlyArray<Item>>): ReadonlyArray<LawsPageFinding> =>
  A.flatMap(lists, (items) =>
    A.flatMap(A.zip(items, A.drop(items, 1)), ([above, item]) =>
      Order.String(sortKey(item.name), sortKey(above.name)) < 0
        ? [LawsPageFinding.cases.OutOfOrder.make({ line: item.line, name: item.name, before: above.name })]
        : A.empty<LawsPageFinding>()
    )
  )

/**
 * Check the lists on the laws page for alphabetical order.
 *
 * @category programs
 */
export const lawsPageOrder = Effect.fn("LawsPage.check")(function* (): Effect.fn.Return<
  ReadonlyArray<LawsPageFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const path = repo.join(repo.root, lawsPage)
  if (!(yield* repo.exists(path))) return A.of<LawsPageFinding>(LawsPageFinding.cases.Held.make({ lists: 0, items: 0 }))
  const text = yield* repo.text(path)
  const lists = listsOf(text)
  const refused = outOfOrder(lists)
  return A.isReadonlyArrayNonEmpty(refused)
    ? refused
    : A.of<LawsPageFinding>(
        LawsPageFinding.cases.Held.make({ lists: A.length(lists), items: A.length(A.flatten(lists)) })
      )
})
