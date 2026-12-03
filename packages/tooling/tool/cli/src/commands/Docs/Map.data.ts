/**
 * The words of the map page that no registry holds: its frontmatter and opening, and the words before each section.
 * The rows are the module kinds' registry and guides, and the standards' frontmatter and numbered rules.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

/**
 * The page, from the repository's root.
 *
 * @category data
 */
export const mapPage = "docs/map.md"

/**
 * The page before its first section: its frontmatter, its heading and how it is written.
 *
 * @category data
 */
export const mapStart: string = A.join(
  [
    "---",
    "type: Reference",
    'title: "The map"',
    'description: "Generated from the structure: every module kind with what it holds, the layers that hold it, the one file to copy and the laws that hold it; and every standard with its numbered rules counted; goals and explorations are described in their own indexes."',
    "---",
    "",
    "# The map",
    "",
    "Written by `bun run beep docs map --write` from the module kinds' registry (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`), each kind's guide beside it (`KindGuides.data.ts`), the laws of `bun run beep laws`, the standards' frontmatter and numbered rules (explorations/ideal-architecture/decisions/2026-12-03-the-map-is-a-generated-docs-map-md.md). Never edit this page by hand: change the registry, a guide or a document, then run the command. `bun run docs:check` refuses a page that is behind them, a file to copy that is not there or is of another kind, and a law that `bun run beep laws` does not have. [The reference point](reference.md) says which commit to read it at."
  ],
  "\n"
)

/**
 * The module kinds' section: its heading and the words before its table.
 *
 * @category data
 */
export const kindsBefore: string = A.join(
  [
    "## Module kinds",
    "",
    "A file's ending says what it is. Each row is one ending: what a file of it declares, the layers whose packages may hold it, the one file to copy when you write another, and the laws of `bun run check` that hold it (`bun run beep laws <law>` runs one). `laws block-files` refuses a file whose ending is not one of these, or that sits in a layer its row does not name. A kind no file of the repository has yet names no file to copy."
  ],
  "\n"
)

/**
 * The standards' section: its heading and the words before its table.
 *
 * @category data
 */
export const standardsBefore: string = A.join(
  [
    "## Standards",
    "",
    "The rules in `docs/standards/`, one file a subject, each with what it covers. A numbered rule (`## XX-N.`) ends with one line: `Check:` and the command that holds it, or `Judged:` and who judges it; `bun run docs:check` refuses a rule with neither (explorations/ideal-architecture/decisions/2026-12-03-every-numbered-rule-ends-with-its-check-or-who-judges-it.md). A standard with none numbered yet waits for its ids."
  ],
  "\n"
)

/**
 * Where the goals and explorations are described: their own indexes, linked, never listed here, so a new goal or
 * exploration leaves the map as it is.
 *
 * @category data
 */
export const foldersSection: string = A.join(
  [
    "## Goals and explorations",
    "",
    "Not listed here: a goal or an exploration changes the map in no way. [Goals](../goals/README.md) says how a goal packet is laid out and what its statuses mean; [Explorations](../explorations/README.md) says the same of an exploration, and how one graduates into goals. A folder whose goal is done or dropped, or whose exploration graduated or dropped, stays where it is, and its research and decisions stay binding."
  ],
  "\n"
)
