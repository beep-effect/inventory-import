/**
 * Read the trade glossary into individual terms and render the page from those terms and the working vocabulary.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { stringify } from "yaml"

import type { TermFrontmatter } from "./DocumentType.schema.ts"

/**
 * A glossary term with the slug used for its link and the description shown beside it.
 *
 * @category models
 */
export interface GlossaryEntry {
  readonly slug: string
  readonly description: string
  readonly term: TermFrontmatter.Encoded
}

/**
 * The frontmatter and introduction shared by generated inventory glossaries.
 *
 * @category constants
 */
export const glossaryHeader = A.join(
  [
    "---",
    "type: Glossary",
    "title: Inventory glossary",
    "description: The trade words in stock, purchasing and production files, each with the mistake an import makes with it.",
    "tags: [inventory, import, units, money]",
    "---",
    "",
    "# Inventory glossary",
    "",
    "What each word means in a stock, purchasing or production file, then the mistake an import makes with it."
  ],
  "\n"
)

/**
 * The marker that identifies a glossary assembled from individual term files.
 *
 * @category constants
 */
export const generatedGlossary = "<!-- Generated from the term files. -->"

const slugOf = (title: string) =>
  pipe(title, Str.toLowerCase, Str.replace(/[^a-z0-9]+/g, "-"), Str.replace(/^-|-$/g, ""))

const tradeEntry = ({
  line,
  section
}: {
  readonly line: string
  readonly section: string
}): Result.Result<GlossaryEntry, string> => {
  const parsed = /^- \*\*(.+?)\*\*(?:: (.+?)| (\(.+?\)\.)) Mistake: (.+)$/.exec(line)
  if (parsed === null || Str.isEmpty(section)) return Result.fail(`unrecognized glossary entry: ${line}`)
  const [, title, definition, parenthetical, mistake] = parsed
  const description = definition ?? parenthetical
  if (title === undefined || description === undefined || mistake === undefined)
    return Result.fail("incomplete entry: " + line)
  return Result.succeed({
    slug: slugOf(title),
    description,
    term: { type: "Term", title, description, section, mistake }
  })
}

/**
 * Parse every entry and reject unknown content before any file is written.
 *
 * @category converting
 */
export const tradeEntries = (source: string): Result.Result<ReadonlyArray<GlossaryEntry>, string> => {
  const normalized = Str.replace(/\r\n/g, "\n")(source)
  if (!Str.startsWith(glossaryHeader + "\n\n")(normalized))
    return Result.fail("unrecognized glossary heading or introduction")
  const body = Str.slice(glossaryHeader.length + 2)(normalized)
  const entries = function* (): Generator<Result.Result<GlossaryEntry, string>> {
    let section = ""
    const slugs = MutableHashSet.empty<string>()
    for (const line of pipe(body, Str.replace(/\n {2}(?=\S)/g, " "), Str.split("\n"))) {
      if (Str.isEmpty(line)) continue
      if (Str.startsWith("## ")(line)) {
        section = Str.slice(3)(line)
        continue
      }
      yield Result.flatMap(tradeEntry({ line, section }), (entry) => {
        if (Str.isEmpty(entry.slug) || MutableHashSet.has(slugs, entry.slug))
          return Result.fail(`duplicate or empty term identifier: ${entry.term.title}`)
        MutableHashSet.add(slugs, entry.slug)
        return Result.succeed(entry)
      })
    }
  }
  return Result.all(entries())
}

/**
 * Write only the frontmatter of a migrated trade term.
 *
 * @category formatting
 */
export const tradeTermFile = ({ term }: GlossaryEntry): string =>
  "---\n" +
  stringify(term, {
    defaultStringType: "QUOTE_DOUBLE",
    defaultKeyType: "PLAIN",
    doubleQuotedAsJSON: true,
    lineWidth: 0
  }) +
  "---\n"

const byTitle = Order.mapInput(Order.String, (entry: GlossaryEntry) => entry.term.title)
const sectionOrder = [
  "Items",
  "Units and packs",
  "Places and stock",
  "Buying and making",
  "Money",
  "In the file",
  "How we work"
]

/**
 * Render each definition once, including both directions of a broader relation.
 *
 * @category formatting
 */
export const glossaryPage = (entries: ReadonlyArray<GlossaryEntry>): string => {
  const sorted = A.sort(entries, byTitle)
  const link = (entry: GlossaryEntry) => `[${entry.term.title}](terms/${entry.slug}.md)`
  const sections = A.dedupe([
    ...sectionOrder,
    ...A.sort(
      A.map(entries, (entry) => entry.term.section),
      Order.String
    )
  ])
  const lines = function* () {
    yield glossaryHeader
    yield ""
    yield generatedGlossary
    for (const section of sections) {
      const members = A.filter(sorted, (entry) => entry.term.section === section)
      if (A.isReadonlyArrayEmpty(members)) continue
      yield ""
      yield "## " + section
      yield ""
      for (const entry of members) {
        const { term } = entry
        const punctuation = Str.startsWith("(")(entry.description) ? " " : ": "
        const details = function* () {
          yield `- **${link(entry)}**${punctuation}${entry.description}`
          if (term.mistake !== undefined) yield "Mistake: " + term.mistake
          if (term.aliases !== undefined && A.isReadonlyArrayNonEmpty(term.aliases))
            yield "Also written: " + A.join(term.aliases, ", ") + "."
          const broader = A.findFirst(sorted, (other) => "terms/" + other.slug === term.broader)
          if (O.isSome(broader)) yield "Broader: " + link(broader.value) + "."
          const narrower = A.filter(sorted, (other) => other.term.broader === "terms/" + entry.slug)
          if (A.isReadonlyArrayNonEmpty(narrower)) yield "Narrower: " + A.join(A.map(narrower, link), ", ") + "."
        }
        yield A.join(details(), " ")
      }
    }
    yield ""
  }
  return A.join(lines(), "\n")
}
