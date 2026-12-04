/**
 * Render the Effect module index as one Markdown slice per need and a README
 * listing the slices and the excluded modules.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow } from "effect/Function"
import * as O from "effect/Option"
import * as SemVer from "effect/SemVer"
import * as Str from "effect/String"

import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
import type { EffectModuleEntry, EffectModuleExclusion, EffectModuleIndex } from "./EffectIdioms.schema.ts"
import { EffectNeed } from "./EffectIdioms.schema.ts"
import { EFFECT_NEED_TITLES } from "./EffectModuleNeeds.data.ts"

/**
 * Directory, relative to the repository root, that holds the generated
 * module index.
 *
 * @category configuration
 */
export const EFFECT_MODULE_INDEX_DIRECTORY = ".agents/skills/effect-first-development/references/module-index"

/**
 * Text a row shows when the module ships no summary sentence.
 *
 * @category configuration
 */
export const NO_SUMMARY = "(no summary shipped)"

/**
 * Escape a value for one Markdown table cell: pipes are backslashed and
 * line breaks become spaces.
 *
 * **Details**
 *
 * `text` — Free text that may hold pipes or line breaks.
 *
 * Returns text safe to place between two `|` separators.
 *
 *
 * @category formatting
 */
export const tableCell: (text: string) => string = flow(Str.replaceAll("|", "\\|"), Str.replace(/\s*\n\s*/g, " "))

/**
 * The slice file a need renders into.
 *
 * **Details**
 *
 * `need` — The need whose slice file to name.
 *
 * Returns the file name inside {@link EFFECT_MODULE_INDEX_DIRECTORY}.
 *
 *
 * @category formatting
 */
export const needSliceFile = (need: EffectNeed): string => `${need}.md`

const generatedNotice = (index: EffectModuleIndex): string =>
  `Generated from effect ${SemVer.format(index.effectVersion)} by \`bun run beep effect-idioms index --write\`. Do not edit by hand.`

const moduleRow = (entry: EffectModuleEntry): string => {
  const summary = tableCell(O.match(entry.summary, { onNone: () => NO_SUMMARY, onSome: (text) => text }))
  const overlay = O.match(entry.overlay, { onNone: () => "", onSome: (name) => `\`${name}\`` })
  return `| \`${entry.specifier}\` | ${summary} | ${overlay} |`
}

const sliceLines = (rows: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.match(rows, {
    onEmpty: () => ["No installed module answers this need."],
    onNonEmpty: (nonEmpty) => ["| Module | Summary | Repo home |", "| --- | --- | --- |", ...nonEmpty]
  })

const sliceFile: {
  (need: EffectNeed): (index: EffectModuleIndex) => IdiomIndexFile
  (index: EffectModuleIndex, need: EffectNeed): IdiomIndexFile
} = dual(2, (index: EffectModuleIndex, need: EffectNeed): IdiomIndexFile => {
  const rows = A.map(
    A.filter(index.modules, (entry) => A.contains(entry.needs, need)),
    moduleRow
  )
  return IdiomIndexFile.make({
    file: needSliceFile(need),
    entries: A.length(rows),
    content: A.join(
      [`# Effect module index: ${EFFECT_NEED_TITLES[need]}`, "", generatedNotice(index), "", ...sliceLines(rows), ""],
      "\n"
    )
  })
})

const exclusionRow = (excluded: EffectModuleExclusion): string =>
  `| \`${excluded.specifier}\` | ${tableCell(excluded.reason)} |`

const exclusionLines = (index: EffectModuleIndex): ReadonlyArray<string> =>
  A.match(index.excluded, {
    onEmpty: () => ["No installed module is excluded."],
    onNonEmpty: (excluded) => ["| Module | Reason |", "| --- | --- |", ...A.map(excluded, exclusionRow)]
  })

const sliceRow = ([need, file]: readonly [EffectNeed, IdiomIndexFile]): string =>
  `| ${tableCell(EFFECT_NEED_TITLES[need])} | [${file.file}](${file.file}) | ${file.entries} |`

const readmeFile: {
  (slices: ReadonlyArray<IdiomIndexFile>): (index: EffectModuleIndex) => IdiomIndexFile
  (index: EffectModuleIndex, slices: ReadonlyArray<IdiomIndexFile>): IdiomIndexFile
} = dual(2, (index: EffectModuleIndex, slices: ReadonlyArray<IdiomIndexFile>): IdiomIndexFile =>
  IdiomIndexFile.make({
    file: "README.md",
    entries: 0,
    content: A.join(
      [
        "# Effect module index",
        "",
        generatedNotice(index),
        "",
        "Every public module of the installed `effect` package and every installed `@effect/*` package, grouped by the need it answers, so finding the module for a need is one lookup: `bun run beep effect-idioms lookup resilience`. A module that answers several needs is listed in each of their slices.",
        "",
        "To regenerate after an Effect bump, run `bun run beep effect-idioms index --write` and commit the result. The needs of each module, the excluded modules and the repo homes come from the curated tables in `packages/tooling/tool/cli/src/commands/EffectIdioms/EffectModuleNeeds.data.ts`; the generator fails while an installed module is in neither the needs nor the exclusion table, or a table names a module that is not installed. `bun run beep effect-idioms index --check` fails when these files differ from what the installed packages would generate, and the repo-cli test `EffectIdiomsIndex.test.ts` makes the same comparison.",
        "",
        `A summary is the first sentence of the module's leading documentation comment in its installed \`src\` file. An \`@effect/*\` package whose \`src/index.ts\` has no prose falls back to its \`package.json\` description; a module with neither shows ${NO_SUMMARY}. The Repo home column names the \`@beep/*\` workspace package the repo uses for that need instead of, or on top of, the Effect module.`,
        "",
        "| Need | Slice | Modules |",
        "| --- | --- | --- |",
        ...A.map(A.zip(EffectNeed.literals, slices), sliceRow),
        "",
        "## Excluded modules",
        "",
        ...exclusionLines(index),
        ""
      ],
      "\n"
    )
  })
)

/**
 * Render the module index into one slice per need, in need order, then the
 * README, with no timestamps or paths.
 *
 * **Details**
 *
 * `index` — The classified module index.
 *
 * Returns the twenty-two need slices, then `README.md`.
 *
 *
 * @category formatting
 */
export const renderEffectModuleIndexFiles = (index: EffectModuleIndex): ReadonlyArray<IdiomIndexFile> => {
  const slices = A.map(EffectNeed.literals, (need) => sliceFile(index, need))
  return A.append(slices, readmeFile(index, slices))
}
