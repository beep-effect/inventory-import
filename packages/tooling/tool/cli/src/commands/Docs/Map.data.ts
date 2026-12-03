/**
 * The words of `docs/map.md` that no registry holds: its frontmatter and opening, and the words before each section.
 * The rows are the module kinds' registry and guides, the standards' frontmatter and numbered rules, and the goals' and explorations' frontmatter
 * (goals/reference-grade, step 10).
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
    'description: "Generated from the structure: every module kind with what it holds, the layers that hold it, the one file to copy and the laws that hold it; every standard; and which goal and exploration folders are active and which are archive."',
    "---",
    "",
    "# The map",
    "",
    "Written by `bun run beep docs map --write` from the module kinds' registry (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`), each kind's guide beside it (`KindGuides.data.ts`), the laws of `bun run beep laws`, the standards' frontmatter and numbered rules, and the goals' and explorations' frontmatter (explorations/ideal-architecture/decisions/2026-12-03-the-map-is-a-generated-docs-map-md.md). Never edit this page by hand: change the registry, a guide or a document, then run the command. `bun run docs:check` refuses a page that is behind them, a file to copy that is not there or is of another kind, and a law that `bun run beep laws` does not have. [The reference point](reference.md) says which commit to read it at."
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
 * The folders' section: its heading and the words on what is active and what is archive.
 *
 * @category data
 */
export const foldersBefore: string = A.join(
  [
    "## Goals and explorations",
    "",
    "A goal is work with a definition of done (`goals/README.md`); an exploration is a question being shaped (`explorations/README.md`). A folder is **archive** when its goal is done or dropped, or its exploration graduated or dropped: it stays where it is, its research and decisions stay binding, and no work is taken from it. Every other folder is **active**."
  ],
  "\n"
)
