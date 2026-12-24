/**
 * Absence, starting values and clean-ups are settled by a schema, where a value enters or where its type is declared,
 * never by the code that uses it (the standard "Schema first", SF-3 to SF-5). A
 * fallback written at a call site is a rule nobody can find, and two call sites can disagree about it.
 *
 * **Details**
 *
 * What is counted, each by how it is written and by nothing else (`defaultsCode.ts`): a fallback (`??`, `??=`,
 * `||` and `||=` before a value written out, `getOrElse`, and outside a `.tsx` file a default given to a parameter or
 * a destructured name, an `onNone` arrow returning a number, empty string/array/object, null or undefined in
 * contract/domain/host, and direct or piped `Result.getOrThrow`/`Effect.runSync` calls in src outside tests), a
 * comparison with `null` or `undefined`,
 * a test if/ternary guarded by Option/Result/Exit, an unwrapped `S.optionalKey` in contract/domain/host, an Option
 * turned back into a missing value (`getOrUndefined`, `getOrNull`), and a trim or a change of case that is not
 * `SchemaGetter`'s or `SchemaTransformation`'s. The law does not judge whether a place is "really" a default: a law
 * that judges is argued with, and one that reads types costs the whole program on every run.
 *
 * The tree had about 2,000 such places when the law was written (`getOrElse` and `||` were counted a commit later, with
 * a baseline written anew, since without them a refused `x ?? 0` was written again as `O.getOrElse(x, () => 0)`), so it
 * holds a baseline (`defaults-baseline.json` at the root): for each file, how many of each kind it may hold. A file
 * with more than its baseline fails, and a file the baseline does not name may hold none. A file with fewer never
 * fails: `--write` lowers the baseline to what the tree holds, and never raises it (the first one, with no baseline
 * file yet, records the tree as it stands, and so does the first after the reader counts more: the baseline says in
 * `reads` what it was written for). So nobody is asked to clean a file to finish other work, nobody can add a place,
 * and the numbers only fall. A run over the whole tree also holds the baseline against main's, as the bans hold their
 * ledgers (`ledger.ts`): a file main's does not name, or a count above main's, is refused, so a commit that
 * raises the baseline beside the code cannot pass. Main's baseline written for a reader that counted less says nothing
 * of what this one counts, so then each line is held to what this reader finds in the file's code on main instead:
 * code nobody changed passes, and a place written since is still refused. The law is done when the baseline is empty
 * and is deleted.
 *
 * Given files, it parses only those and leaves the baseline's comparison to the run over the whole tree: git's lists
 * still cover the tree, but the run takes under half a second, most of it starting bun, so the same law can answer the
 * moment a file is edited (`beep hook defaults`) as well as before a commit. Where a file is over, the places
 * said are the ones its committed version does not have, so the line just written is the line named.
 *
 * A place that is where the rule wants it is not left in the baseline to be argued over: its file is named in
 * `exemptions` with the kinds and the reason, and those kinds are not counted there. So the baseline can still reach
 * empty, what stays on purpose is read in one list, and the same code in any other file is still refused. A file an
 * exemption names that is not there fails the run over the whole tree.
 *
 * A split, or a move git does not see as one, is carried by hand, as the ledgers carry it (`ledger.ts`): the
 * new file's line names the files main's baseline lists that its places came from, `{ "held": [2, 0, 0, 0], "from":
 * ["<the old file, from the root>"] }`. Against main, each path in `from` must be one main's baseline names, and the new
 * files carried from them may hold together no more of each kind than main's lines for them, less what those files
 * still hold. Once main names the new file, its line is held to main's like any other and its `from` is not read.
 * Without `from`, a branch that split files a baseline on another branch named turned main red, since the baseline
 * had no way to say the move.
 *
 * Left alone: the vendored kit and components, `.agents` and the tooling packages (this package reads
 * arguments and files, not the business's data).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { DefaultsKind } from "./internal/defaultsCode.ts"
import type { DefaultsPlace } from "./internal/defaultsCode.ts"
import { DefaultsRead, defaultsFindingFields, readDefaults, whatIsCounted } from "./internal/defaultsCode.ts"
import type { AtBase } from "./internal/ledger.ts"
import { atBase, atBaseIs, noBase } from "./internal/ledger.ts"
import { listedWithVendor, namedIn, ownListedFiles } from "./internal/listed.ts"
import { isVendoredUi, vendoredPathspecs } from "./internal/uiPackages.ts"

/**
 * The file the baseline is kept in, from the root.
 *
 * @category constants
 */
export const baselineFile = "defaults-baseline.json"

/** The order the baseline writes a file's four counts in. */
const kinds: ReadonlyArray<DefaultsKind> = ["Fallback", "Absence", "Unwrap", "Normalise"]

/**
 * One file whose places of some kinds are where the rule wants them, and why.
 *
 * @category models
 */
export interface DefaultsExemption {
  readonly file: string
  readonly kinds: ReadonlyArray<DefaultsKind>
  readonly why: string
}

/**
 * The files that keep places on purpose. A cell of a file the person reviews is read by a small function that returns
 * a value or a reason, and its trim or change of case is a proposal shown as before and after, never a silent decode
 * (cells keep their readers; no schema decodes a cell to a clean value). Code that reads a cell
 * lives in a file named here, and nowhere else.
 *
 * @category constants
 */
export const exemptions: ReadonlyArray<DefaultsExemption> = [
  {
    file: "packages/foundation/ui-system/ui/src/Json.rules.ts",
    kinds: ["Fallback"],
    why: "stringify is the synchronous edge a component's draw needs; its Effect.runSync encodes a value the codec cannot refuse (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/client/src/Api.runtime.ts",
    kinds: ["Fallback"],
    why: "The one Reactivity is made at module level, where atoms are made; its Effect.runSync runs an Effect that cannot fail (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/Xlsx.ts",
    kinds: ["Fallback"],
    why: "The workbook writer is the synchronous edge a download needs; its Effect.runSync is the codec's own run (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/review/src/Region/AtomContext.rules.ts",
    kinds: ["Fallback"],
    why: "AtomContext.get.self has no prior value on its first read; each owner supplies the exact original initial value (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/review/src/Region/TanStackTable.rules.ts",
    kinds: ["Fallback"],
    why: "TanStack leaf columns can be empty; the hook copy then retains the supplied table as its owner (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/review/src/Grid/TanStackVirtual.rules.ts",
    kinds: ["Fallback", "Unwrap"],
    why: "TanStack virtual items may be empty while counts catch up, and getScrollElement explicitly requires a nullable DOM element (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/catalog/web/src/Items/DataTable.rules.ts",
    kinds: ["Fallback"],
    why: "The vendored table hook requires numeric pageCount zero until the server supplies its first answer (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/catalog/web/test/support/webLocks.adapter.ts",
    kinds: ["Fallback"],
    why: "The browser Web Locks API specifies exclusive mode when request options omit mode (Benjamin, 2026-11-26)"
  },

  {
    file: "packages/foundation/ui-system/ui/test/support/Storage.twin.ts",
    kinds: ["Fallback"],
    why: "Browser Storage.getItem returns null for any missing key; this test twin shares that browser API boundary across all test pages (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/access/web/src/Session/Session.atoms.ts",
    kinds: ["Absence"],
    why: "the browser's own API: window and document are undefined where no page is (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/csv/src/internal/encoding.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/csv/src/internal/header.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/csv/src/internal/machine.ts",
    kinds: ["Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/csv/src/internal/sniff.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/internal/container.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/internal/formula.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/internal/numberFormat.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/internal/ooxml.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/internal/sheet.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/internal/workbookPart.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/xlsx/src/internal/writer.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/semver/src/internal/grammar.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/github-references/src/ClosingList.ts",
    kinds: ["Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/github-references/src/IssueReferences.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/iri/src/Iri.schema.ts",
    kinds: ["Fallback", "Absence", "Unwrap"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/jsonc/src/internal/scanner.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/toml/src/internal/scanner.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/yaml/src/internal/lexer.ts",
    kinds: ["Fallback", "Absence", "Unwrap"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/glob/src/internal/ast.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/glob/src/internal/braceExpressions.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/glob/src/internal/balancedMatch.ts",
    kinds: ["Absence", "Unwrap"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/glob/src/internal/minimatch.ts",
    kinds: ["Fallback", "Absence", "Unwrap", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blockParser.ts",
    kinds: ["Fallback", "Absence", "Unwrap"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blockTypes.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/atxHeading.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/code.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/fencedCode.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/footnoteDefinition.ts",
    kinds: ["Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/frontmatter.ts",
    kinds: ["Fallback", "Absence", "Unwrap"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/htmlBlock.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/linkReferenceDefinition.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/list.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/setextHeading.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/table.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/blocks/thematicBreak.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/entityMap.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlineNode.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlineParser.ts",
    kinds: ["Fallback", "Absence", "Unwrap"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlineRegistry.ts",
    kinds: ["Fallback", "Absence", "Unwrap"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/autolink.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/autolinkLiteral.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/codeSpan.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/emphasis.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/entity.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/footnoteReference.ts",
    kinds: ["Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/link.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/rawHtml.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/strikethrough.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/inlines/text.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/lineIndex.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/patterns.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/preprocess.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/rawInline.ts",
    kinds: ["Fallback", "Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/references.ts",
    kinds: ["Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/segments.ts",
    kinds: ["Absence"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/stringify.ts",
    kinds: ["Fallback", "Absence", "Normalise"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/foundation/modeling/markdown/src/internal/unescape.ts",
    kinds: ["Fallback"],
    why: "a reader of a file's bytes and markup: an Option for each byte, capture or position would cost the loop that reads every cell (Benjamin, 2026-11-26)"
  },

  {
    file: "packages/catalog/domain/src/Reading/values/Cell.value.ts",
    kinds: ["Absence"],
    why: "Cell.shown and Cell.formula stay keys left out because the table crosses the worker by postMessage, where an Option loses its prototype; shownOf and formulaOf read them as Options (Benjamin, 2026-11-25)"
  },
  {
    file: "packages/catalog/domain/src/Review/CellReading.rules.ts",
    kinds: ["Normalise"],
    why: "a file cell's reader: its clean-up is a proposal the person sees as before and after"
  },
  {
    file: "packages/catalog/domain/src/Review/CellRules.rules.ts",
    kinds: ["Normalise"],
    why: "the text a file cell gives the review: its trim is a proposal the person sees as before and after (Benjamin, 2026-11-23)"
  },
  {
    file: "packages/catalog/web/src/Items/ItemText.rules.ts",
    kinds: ["Normalise"],
    why: "how a reviewed cell's number, vendors and tags are shown: the trim is for display of the file's own text (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/catalog/domain/src/Review/ValueText.rules.ts",
    kinds: ["Normalise"],
    why: "how a cost, a count and a total are shown, moved from itemText.ts so the review's question reads them as Items does: the trim is for display of the file's own text (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/catalog/web/src/Review/WhyFlagged.component.tsx",
    kinds: ["Normalise"],
    why: "the file's own name and SKU shown beside why a row was flagged: the trim is for display of a reviewed cell (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/catalog/web/src/Review/CellDrafts.rules.ts",
    kinds: ["Normalise"],
    why: "the reader of what the person typed into a reviewed cell's repair box (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/catalog/web/src/Result/ResultTable.component.tsx",
    kinds: ["Normalise"],
    why: "a reviewed cell's whitespace made visible: the trim tells a value with spaces from one without (Benjamin, 2026-11-26)"
  },
  {
    file: "packages/catalog/contract/src/Item/SkuKey.rules.ts",
    kinds: ["Normalise"],
    why: "the key two rows are compared by, never shown as a fix; pure callers need it at once, and a schema decode would need S.decodeSync (Benjamin, 2026-11-23)"
  },
  {
    file: "packages/catalog/domain/src/Assistant/TableView.rules.ts",
    kinds: ["Normalise"],
    why: "the table assistant's words: compares words or headings the person typed or the file holds, never storing the cleaned text; a decode would leave an Option with no meaning to fall back from (Benjamin, 2026-11-23)"
  },
  {
    file: "packages/catalog/domain/src/Item/ItemSearch.rules.ts",
    kinds: ["Normalise"],
    why: "the search's words: compares words or headings the person typed or the file holds, never storing the cleaned text; a decode would leave an Option with no meaning to fall back from (Benjamin, 2026-11-23)"
  },
  {
    file: "packages/catalog/domain/src/Item/ItemPage.rules.ts",
    kinds: ["Normalise"],
    why: "the in-memory twin's search and filters, as the D1 adapter reads them: compares words or headings the person typed or the file holds, never storing the cleaned text; a decode would leave an Option with no meaning to fall back from (Benjamin, 2026-11-23)"
  },
  {
    file: "packages/catalog/domain/src/Reading/SheetLayout.rules.ts",
    kinds: ["Normalise"],
    why: "a sheet's header cells, read to find the header row: compares words or headings the person typed or the file holds, never storing the cleaned text; a decode would leave an Option with no meaning to fall back from (Benjamin, 2026-11-23)"
  },
  {
    file: "packages/catalog/domain/src/Review/Mapping.rules.ts",
    kinds: ["Normalise"],
    why: "a heading's key, matched to a field ignoring case, spaces and punctuation: compares words or headings the person typed or the file holds, never storing the cleaned text; a decode would leave an Option with no meaning to fall back from (Benjamin, 2026-11-23)"
  }
]

const Count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/** How many places of each kind one file may hold, in the order of `counts`. */
const Held = S.Tuple([Count, Count, Count, Count])
type Held = typeof Held.Type
const none: Held = [0, 0, 0, 0]

/** The paths a carried line came from: one at least, each a path main's baseline names. */
const FromPaths = S.NonEmptyArray(
  S.NonEmptyString.pipe(S.annotateKey({ description: "One path main's baseline names" }))
)

/** A file's line carried from files main's baseline names: a split, or a move git does not see as one. */
class Carried extends S.Opaque<Carried, { readonly brand: unique symbol }>()(
  S.Struct({
    held: Held.pipe(
      S.annotateKey({ description: "How many of each kind the file may hold, in the order of `counts`" })
    ),
    from: FromPaths.pipe(S.annotateKey({ description: "The files main's baseline names that its places came from" }))
  }).pipe($I.annotate("DefaultsCarried", { description: "A baseline line carried from files main names" }))
) {}
declare namespace Carried {
  export interface Encoded {
    readonly held: readonly [number, number, number, number]
    readonly from: A.NonEmptyReadonlyArray<string>
  }
}

/** A file's line as the law reads it: its four counts alone, or carried from files main's baseline names. */
const StoredLine = S.TaggedUnion({
  Alone: { held: Held.pipe(S.annotateKey({ description: "How many of each kind the file may hold" })) },
  Carried: {
    held: Held.pipe(S.annotateKey({ description: "How many of each kind the file may hold" })),
    from: FromPaths.pipe(S.annotateKey({ description: "The files main's baseline names that its places came from" }))
  }
})

/** A line stored as its four counts alone, read as `Alone`; written back as the counts. */
const AloneLine = Held.pipe(
  S.decodeTo(
    S.toType(StoredLine.cases.Alone),
    SchemaTransformation.transform({
      decode: (held: Held) => StoredLine.cases.Alone.make({ held }),
      encode: (line): Held => line.held
    })
  )
)

/** A line stored carried, read as `Carried`; written back as it was stored. */
const CarriedLine = Carried.pipe(
  S.decodeTo(
    S.toType(StoredLine.cases.Carried),
    SchemaTransformation.transform({
      decode: (carried: Carried) => StoredLine.cases.Carried.make({ held: carried.held, from: carried.from }),
      encode: (line) => Carried.make({ held: line.held, from: line.from })
    })
  )
)

/** A file's line: its four counts alone, or carried from files main's baseline names; stored as it always was. */
const BaselineLine = S.Union([AloneLine, CarriedLine]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("BaselineLine", { description: "A file's four counts, alone or carried from files main names" })
)
type BaselineLine = typeof BaselineLine.Type

/** What the four numbers of a file count, in order, as the baseline writes them. */
const Counts = S.Tuple([S.tag("Fallback"), S.tag("Absence"), S.tag("Unwrap"), S.tag("Normalise")])
type Counts = typeof Counts.Type

/**
 * The header of a baseline written before its words were PascalCase, read as the one written now: main's copy is
 * compared with the branch's, and no migration reaches a file on main before the branch is merged.
 */
// literal-case: the words a baseline written before the rename holds, read so main's copy still opens
const EarlierCounts = S.Tuple([
  // literal-case: historical header member in the defaults baseline
  S.Literal("fallback"),
  // literal-case: historical header member in the defaults baseline
  S.Literal("absence"),
  // literal-case: historical header member in the defaults baseline
  S.Literal("unwrap"),
  // literal-case: historical header member in the defaults baseline
  S.Literal("normalise")
])
type EarlierCounts = typeof EarlierCounts.Type

/** The header, as written now or as written before; read as the one written now, and written so. */
const CountsHeader = S.Union([
  Counts,
  EarlierCounts.pipe(
    S.decodeTo(
      S.toType(Counts),
      SchemaTransformation.transform({
        decode: (): Counts => ["Fallback", "Absence", "Unwrap", "Normalise"],
        encode: (): EarlierCounts => ["fallback", "absence", "unwrap", "normalise"]
      })
    )
  )
])

/** What a line lets its file hold. */
const heldOf = (line: BaselineLine): Held => line.held

/**
 * For each file, how many fallbacks, absence checks, unwraps and clean-ups it may still hold
 *
 * **Details**
 *
 * The baseline as it is stored. A file it does not name holds nothing, which is the state every file ends in.
 *
 * @see {@link DefaultsBaseline.Encoded} for fields such as `counts` and `reads`
 * @category models
 */
export class DefaultsBaseline extends S.Opaque<DefaultsBaseline, { readonly brand: unique symbol }>()(
  S.Struct({
    counts: CountsHeader.pipe(S.annotateKey({ description: "What the four numbers of a file count, in order" })),
    reads: S.Array(S.String).pipe(
      S.annotateKey({
        description: "What the reader counted when this was written. One written for less is written anew, not raised"
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    files: S.Record(S.String, BaselineLine).pipe(
      S.annotateKey({
        description: "Each file that still holds a place, from the root, with its four counts, alone or carried"
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    )
  }).pipe(
    $I.annotate("DefaultsBaseline", {
      description: "For each file, how many fallbacks, absence checks, unwraps and clean-ups it may still hold"
    })
  )
) {}

export declare namespace DefaultsBaseline {
  /**
   * The encoded value of `DefaultsBaseline`, written out: the baseline as its file holds it.
   *
   * @see {@link DefaultsBaseline} for the schema that checks fields such as `counts` and `reads`
   * @category models
   */
  export interface Encoded {
    readonly counts:
      | readonly ["Fallback", "Absence", "Unwrap", "Normalise"]
      | readonly ["fallback", "absence", "unwrap", "normalise"]
    readonly reads?: ReadonlyArray<string>
    readonly files?: {
      readonly [x: string]: readonly [number, number, number, number] | Carried.Encoded
    }
  }
}

// Whether a baseline was written for what the reader counts now.
const readsAsNow = (reads: ReadonlyArray<string>): boolean => A.join(reads, "\n") === A.join(whatIsCounted, "\n")

const ownCode = A.appendAll(
  A.map(
    [
      "scratchpad/**/*.ts",
      "scratchpad/**/*.tsx",
      "apps/*/src/**/*.ts",
      "apps/*/src/**/*.tsx",
      "apps/*/test/**/*.ts",
      "apps/*/test/**/*.tsx",
      "packages/**/src/**/*.ts",
      "packages/**/src/**/*.tsx",
      "packages/**/test/**/*.ts",
      "packages/**/test/**/*.tsx",
      "packages/client/**/*.ts",
      "packages/client/**/*.tsx",
      "packages/review/**/*.ts",
      "packages/review/**/*.tsx",
      "packages/foundation/ui-system/ui/**/*.ts",
      "packages/foundation/ui-system/ui/**/*.tsx"
    ],
    (pattern) => `:(glob)${pattern}`
  ),
  [...vendoredPathspecs, ":!packages/tooling", ":!.agents"]
)

/**
 * Whether the law reads a file, from the root: `ownCode` asked of one path. A law that reads where this one does not
 * asks it (`option-identity:check`), and
 * `Defaults.test.ts` holds it to a table of paths `ownCode` takes and leaves. Change the two together.
 *
 * **Details**
 *
 * decision: 2026-12-01-an-option-match-identity-is-a-fallback
 *
 * **Example** (Whether the law reads a file, from the root: ownCode asked of one path)
 *
 * ```ts
 * import { defaultsReads } from "./Defaults.check.ts"
 *
 * defaultsReads("apps/inventory/src/web/a.tsx") // => true
 * defaultsReads("packages/tooling/tool/cli/src/a.ts") // => false
 * ```
 *
 * @category predicates
 */
export const defaultsReads = (file: string): boolean =>
  (Str.endsWith(".ts")(file) || Str.endsWith(".tsx")(file)) &&
  !Str.startsWith("packages/tooling/")(file) &&
  !Str.startsWith(".agents/")(file) &&
  !isVendoredUi(file) &&
  /^(?:scratchpad\/|apps\/[^/]+\/(?:src|test)\/|packages\/(?:.+\/)?(?:src|test)\/|packages\/(?:client|review|foundation\/ui-system\/ui)\/)/.test(
    file
  )

/**
 * The tree holds to the defaults baseline, or each file over it and the places to change
 *
 * **Details**
 *
 * What the law says: the tree holds to the baseline, the baseline was lowered, or each file that holds more than it
 * may with the places to change.
 *
 * @see {@link DefaultsFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Below.Encoded`
 * @category models
 */
export const DefaultsFinding = S.TaggedUnion({
  Clean: {
    files: S.Int.pipe(S.annotateKey({ description: "How many files were read" })),
    held: Held.pipe(S.annotateKey({ description: "The places the files read still hold, by kind" }))
  },
  Below: { files: S.Int.pipe(S.annotateKey({ description: "How many files hold fewer places than their baseline" })) },
  Wrote: { files: S.Int.pipe(S.annotateKey({ description: "How many files the baseline names now" })) },
  NoWrite: {},
  Refused: {
    broken: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a file holds too many places, or only the baseline or git's list fails" })
    )
  },
  Ledger: {
    said: S.String.pipe(S.annotateKey({ description: "What the baseline says against the files and against main's" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a count rose or a file was added, which is code that breaks the rule" })
    )
  },
  Unlisted: { why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" })) },
  Unread: {
    file: S.String.pipe(S.annotateKey({ description: "The file the parser refused" })),
    why: S.String.pipe(S.annotateKey({ description: "What the parser said" }))
  },
  Over: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    kind: defaultsFindingFields.kind.pipe(S.annotateKey({ description: "The kind it holds too many of" })),
    now: S.Int.pipe(S.annotateKey({ description: "How many it holds" })),
    may: S.Int.pipe(S.annotateKey({ description: "How many its baseline allows" })),
    test: S.Boolean.pipe(S.annotateKey({ description: "Whether the file is a test, which is told another remedy" }))
  },
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    code: S.String.pipe(S.annotateKey({ description: "The code at that place" }))
  }
}).pipe(
  $I.annotate("DefaultsFinding", {
    description: "The tree holds to the defaults baseline, or each file over it and the places to change"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     */
    defaultsSentence: schema.match({
      Clean: ({ files, held }) =>
        files === 0
          ? out("defaults:check OK  no file named is one the law reads")
          : out(
              `defaults:check OK  ${files} files hold to the baseline (still held: ${A.join(
                A.map(A.zip(kinds, held), ([kind, count]) => `${count} ${defaultsWords[kind]}`),
                ", "
              )})`
            ),
      Below: ({ files }) =>
        out(`${files} files hold fewer places than their baseline: bun run beep laws defaults --write lowers it`),
      Wrote: ({ files }) => out(`defaults:check OK  ${baselineFile} lowered: it names ${files} files`),
      NoWrite: () =>
        err(
          `--write lowers the baseline for the whole tree and takes no file, and never raises it: nothing was written`
        ),
      Refused: ({ broken }) =>
        broken
          ? err(
              `defaults:check FAIL  code that settles absence, a starting value or a clean-up by itself. A schema settles it, where the value enters (docs/standards/schema-first.md):`
            )
          : err(`defaults:check FAIL  ${baselineFile}, or what the law reads, does not hold:`),
      Ledger: ({ said }) => err(said),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      Unread: ({ file, why }) => err(`${file}  not read: ${why}`),
      Over: ({ file, kind, may, now, test }) =>
        err(`${file}  holds ${now} ${defaultsWords[kind]}, and may hold ${may}: ${(test ? testRemedy : remedy)[kind]}`),
      At: ({ code, place }) => err(`  ${place}  ${shown(code)}`)
    })
  }))
)

export type DefaultsFinding = typeof DefaultsFinding.Type

export declare namespace DefaultsFinding {
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<DefaultsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `DefaultsFinding` in its serialized form, with `files`, `held`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
      readonly files: number
      readonly held: readonly [number, number, number, number]
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Below"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Below = Extract<DefaultsFinding, { readonly _tag: "Below" }>
  /**
   * The wire representation of the `Below` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Below {
    /**
     * The `Below` case of `DefaultsFinding` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Below"
      readonly files: number
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Wrote"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Wrote = Extract<DefaultsFinding, { readonly _tag: "Wrote" }>
  /**
   * The wire representation of the `Wrote` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Wrote {
    /**
     * The `Wrote` case of `DefaultsFinding` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Wrote"
      readonly files: number
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"NoWrite"`.
   *
   * @category models
   */
  export type NoWrite = Extract<DefaultsFinding, { readonly _tag: "NoWrite" }>
  /**
   * The wire representation of the `NoWrite` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoWrite {
    /**
     * The `NoWrite` case of `DefaultsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoWrite"
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Refused"`. Read the decoded payload from `broken`.
   *
   * @category models
   */
  export type Refused = Extract<DefaultsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `DefaultsFinding` in its serialized form, with `broken`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly broken: boolean
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Ledger"`.
   *
   * @category models
   */
  export type Ledger = Extract<DefaultsFinding, { readonly _tag: "Ledger" }>
  /**
   * The wire representation of the `Ledger` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ledger {
    /**
     * The `Ledger` case of `DefaultsFinding` in its serialized form, with `said`, `grew`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly said: string
      readonly grew: boolean
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<DefaultsFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `DefaultsFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<DefaultsFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `DefaultsFinding` in its serialized form, with `file`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly file: string
      readonly why: string
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"Over"`.
   *
   * @category models
   */
  export type Over = Extract<DefaultsFinding, { readonly _tag: "Over" }>
  /**
   * The wire representation of the `Over` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Over {
    /**
     * The `Over` case of `DefaultsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Over"
      readonly file: string
      readonly kind: "Fallback" | "Absence" | "Unwrap" | "Normalise"
      readonly now: number
      readonly may: number
      readonly test: boolean
    }
  }
  /**
   * Narrows `DefaultsFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<DefaultsFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `DefaultsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `DefaultsFinding` in its serialized form, with `place`, `code`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
      readonly code: string
    }
  }
  /**
   * The encoded form accepted by the `DefaultsFinding` schema.
   *
   * @see {@link DefaultsFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Below.Encoded`
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Below.Encoded
    | Wrote.Encoded
    | NoWrite.Encoded
    | Refused.Encoded
    | Ledger.Encoded
    | Unlisted.Encoded
    | Unread.Encoded
    | Over.Encoded
    | At.Encoded
}

/** Each kind as a finding line counts it. */
const defaultsWords: R.ReadonlyRecord<DefaultsKind, string> = {
  Fallback: "fallback",
  Absence: "absence",
  Unwrap: "unwrap",
  Normalise: "normalise"
}

/** What to write instead, for each kind: the line an agent reads the moment it wrote the place. */
const remedy: R.ReadonlyRecord<DefaultsKind, string> = {
  Fallback:
    "Keep an existing Option through to the renderer and use O.match there to render Some and None. Set a starting value on the schema (S.withConstructorDefault, S.withDecodingDefaultTypeKey), or decode missing input to an Option at the boundary (SF-5). The flagged patterns include a `??`, a `||` before a value, a getOrElse or an O.match whose onSome gives its value back, a zero-argument synchronous onNone expression arrow returning a number, empty string/array/object, null or undefined in contract/domain/host, a Result.getOrThrow or Effect.runSync call in src outside tests, and a default on a parameter or a destructured name.",
  Absence:
    "a comparison with null or undefined, or an unwrapped S.optionalKey in contract/domain/host. Give the optional key an OptionFrom*, a decoding default, absentAsNone or emptyWhenLeftOut wrapper. Decode the value where it enters (S.OptionFromOptionalKey, S.OptionFromNullOr, S.OptionFromNullishOr), then O.match, O.map or O.isSome; if it tells two cases apart, the type is a tagged union (SF-4, SF-6)",
  Unwrap:
    "O.getOrUndefined or O.getOrNull turns an Option back into a missing value. Keep the Option and O.match it where it is used",
  Normalise:
    "a trim or a change of case in code. Make it a transformation on the schema (S.decodeTo with SchemaTransformation.trim(), SchemaGetter.toUpperCase()), so the decoded type is already clean (SF-3)"
}
const testRemedy: R.ReadonlyRecord<DefaultsKind, string> = {
  ...remedy,
  Fallback:
    "a `??`, a getOrElse or an O.match whose onSome gives its value back in a test hides a value that is missing. Narrow with assertSome, assertDefined or assertSuccess from @effect/vitest/utils, which fail with the value",
  Absence:
    "a comparison with null or undefined, an unwrapped optionalKey, or an Option/Result/Exit guard in a test if or ternary. Narrow with assertSome, assertNone or assertDefined from @effect/vitest/utils; for Result use assertSuccess/assertFailure, and for Exit use assertExitSuccess/assertExitFailure"
}

/** One line of the code at a place: its first line, cut where a longer one would fill the screen. */
const shown = (code: string): string => {
  const first = A.headNonEmpty(Str.split("\n")(code))
  return first.length > 80 ? `${Str.slice(0, 77)(first)}...` : first
}

const countOf = (places: ReadonlyArray<DefaultsPlace>): Held => {
  const of = (kind: DefaultsKind): number => A.filter(places, (place) => place.kind === kind).length
  return [of("Fallback"), of("Absence"), of("Unwrap"), of("Normalise")]
}
const sum: {
  (b: Held): (a: Held) => Held
  (a: Held, b: Held): Held
} = dual(2, (a: Held, b: Held): Held => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]])
// What a file held on main and no longer holds here, kind by kind: what its carried lines may take.
const leftOf: {
  (still: Held): (was: Held) => Held
  (was: Held, still: Held): Held
} = dual(2, (was: Held, still: Held): Held => [
  Math.max(0, was[0] - still[0]),
  Math.max(0, was[1] - still[1]),
  Math.max(0, was[2] - still[2]),
  Math.max(0, was[3] - still[3])
])
const isTest = (file: string): boolean => Str.includes("/test/")(file) || Str.includes(".test.")(file)

// The places a file's committed version does not have: each old place takes one new place with the same code away,
// so a place whose line only moved is not said, and the place just written is.
const added: {
  (before: ReadonlyArray<DefaultsPlace>): (now: ReadonlyArray<DefaultsPlace>) => ReadonlyArray<DefaultsPlace>
  (now: ReadonlyArray<DefaultsPlace>, before: ReadonlyArray<DefaultsPlace>): ReadonlyArray<DefaultsPlace>
} = dual(2, (now: ReadonlyArray<DefaultsPlace>, before: ReadonlyArray<DefaultsPlace>): ReadonlyArray<DefaultsPlace> => {
  const remaining = A.reduce(before, HashMap.empty<string, number>(), (counts, place) =>
    HashMap.modifyAt(counts, place.code, (count) => O.some(O.getOrElse(count, () => 0) + 1))
  )
  const { fresh } = A.reduce(now, { remaining, fresh: Chunk.empty<DefaultsPlace>() }, (state, place) =>
    state.remaining.pipe(
      HashMap.get(place.code),
      O.match({
        onNone: () => ({ ...state, fresh: Chunk.append(state.fresh, place) }),
        onSome: (count) => ({
          ...state,
          remaining:
            count === 1
              ? HashMap.remove(state.remaining, place.code)
              : HashMap.set(state.remaining, place.code, count - 1)
        })
      })
    )
  )
  return Chunk.toReadonlyArray(fresh)
})

const encodeKey = S.encodeEffect(S.fromJsonString(S.String))

const BaselineJson = S.fromJsonString(DefaultsBaseline).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The files the law read at `commit`, or what git said when it could not list them: every file the commit holds,
 * empty ones too (an empty `vendor.json` still marks a kit), as a difference from the empty tree, which takes the same
 * pathspecs as `git ls-files`. Any code but 0 is a list git could not give, never an empty one. `--name-only` prints
 * no colour and the run is from the root, so `--no-color` and `--no-relative` only spell that out.
 */
const readScope = Effect.fn("Defaults.readScope")(function* (
  commit: string
): Effect.fn.Return<Result.Result<ReadonlyArray<string>, string>, RepoError, Repo> {
  const repo = yield* Repo
  const empty = yield* repo.run("git", ["hash-object", "-t", "tree", "--stdin"], { cwd: repo.root, stdin: "" })
  if (empty.code !== 0) {
    const said = yield* readLine(empty.stderr)
    const unlisted: Result.Result<ReadonlyArray<string>, string> = Result.fail(said)
    return unlisted
  }
  const emptyTree = yield* readLine(empty.stdout)
  const listedAt = (pathspec: ReadonlyArray<string>) =>
    Effect.flatMap(
      repo.run(
        "git",
        [
          "diff",
          "--name-only",
          "-z",
          "--no-renames",
          "--no-color",
          "--no-relative",
          emptyTree,
          commit,
          "--",
          ...pathspec
        ],
        { cwd: repo.root }
      ),
      Effect.fnUntraced(function* (answer): Effect.fn.Return<Result.Result<ReadonlyArray<string>, string>> {
        if (answer.code !== 0) {
          const said = yield* readLine(answer.stderr)
          return Result.fail(said)
        }
        const entries = yield* readEntries(answer.stdout)
        return Result.succeed(entries)
      })
    )
  const listed = yield* listedAt(ownCode)
  const vendored = yield* listedAt([":(glob)packages/**/vendor.json"])
  return Result.all([listed, vendored]).pipe(Result.map(([own, kit]) => ownListedFiles(own, kit)))
})

/** One thing the baseline says against the files or main's, and whether it is code that breaks the rule. */
const Said = DefaultsFinding.cases.Ledger

/** The baseline's lines for files the law reads no more: each named, with where the file moved when git saw it move. */
const missingLines = (input: {
  readonly now: R.ReadonlyRecord<string, Held>
  readonly write: boolean
  readonly base: AtBase
  readonly inScope: ReadonlyArray<string>
  readonly present: ReadonlyArray<string>
}): ReadonlyArray<DefaultsFinding.Ledger> => {
  const { base, now } = input
  // Gone is what the law's list does not hold, as the rename credit reads it: a stray file git ignores at that path is
  // no file of the law's, here and in CI alike.
  const gone = input.write
    ? []
    : A.filter(A.sort(R.keys(now), Order.String), (file) => !A.contains(input.present, file))
  // A line whose file moved to one the law reads goes with it at the next `--write`; one moved out of what the law
  // reads (a declaration file, the kit) is only taken off.
  const movedTo = R.fromEntries(
    A.filterMap(atBaseIs.Found(base) ? R.toEntries(base.renamed) : [], ([to, from]) =>
      A.contains(input.inScope, to) ? Result.succeed([from, to] as const) : Result.failVoid
    )
  )
  return A.map(gone, (file) =>
    Said.make({
      said: O.match(R.get(movedTo, file), {
        onNone: () =>
          `${file}  is in ${baselineFile} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off (bun run beep laws defaults --write), so a new file at its path inherits nothing`,
        onSome: (to) =>
          `${file}  is in ${baselineFile} but was renamed to ${to}: bun run beep laws defaults --write moves its line`
      }),
      grew: false
    })
  )
}

/** Counts as a line of the baseline writes them: `[1, 0, 0, 2]`. */
const told = (counts: Held) => `[${A.join(A.map(counts, String), ", ")}]`

/** The carried lines, said once together, when they take more of a kind than main's lines for their sources leave. */
const overCreditOf = ({
  carried,
  demand,
  credit,
  sources
}: {
  readonly carried: ReadonlyArray<string>
  readonly demand: Held
  readonly credit: Held
  readonly sources: ReadonlyArray<string>
}): ReadonlyArray<DefaultsFinding.Ledger> =>
  A.isReadonlyArrayNonEmpty(carried) && A.some(A.zip(demand, credit), ([want, has]) => want > has)
    ? [
        Said.make({
          said: `${A.join(
            carried,
            ", "
          )}  are carried at ${told(demand)} in ${baselineFile}, above the ${told(credit)} main's lines for ${A.join(sources, ", ")} leave: a carried line takes no more than its files held`,
          grew: true
        })
      ]
    : []

/** The files the law read at the base: none needed when main's baseline was written by this reader. */
const scopeAt = Effect.fnUntraced(function* ({
  sameReader,
  commit
}: {
  readonly sameReader: boolean
  readonly commit: string
}): Effect.fn.Return<Result.Result<ReadonlyArray<string>, string>, RepoError, Repo> {
  if (sameReader) return Result.succeed([])
  return yield* readScope(commit)
})

/**
 * What the baseline says against the files there are and against main's (`base`: where this branch left it; on a
 * push, the commit CI names): each file it names that is not there, so a new file at that path inherits no allowance
 * (unless `--write` is about to take its line off, or move it to the file it was renamed to); each file main's does
 * not name, under the name it had there; and each count above main's. Main with no baseline yet is not compared.
 *
 * Main's baseline written for what the reader counted before it counted more (its `reads`) holds numbers of fewer
 * things, so its lines say nothing of these. Then each line is held instead to what this reader finds in the file as
 * it stood at the base, kind by kind: code nobody changed passes, and a place written since is refused, in the same
 * push that widens the reader.
 */
const againstMain = Effect.fn("Defaults.againstMain")(function* (input: {
  readonly now: R.ReadonlyRecord<string, Held>
  readonly carried: R.ReadonlyRecord<string, Carried["from"]>
  readonly write: boolean
  readonly base: AtBase
  readonly inScope: ReadonlyArray<string>
  readonly present: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<DefaultsFinding.Ledger>, RepoError, Repo> {
  const repo = yield* Repo
  const { base, now } = input
  const missing = missingLines(input)
  if (atBaseIs.Refused(base)) return A.append(missing, Said.make({ said: base.problem, grew: false }))
  if (atBaseIs.NoBase(base) || O.isNone(base.text)) return missing
  const was = BaselineJson.decodeOption(base.text.value)
  if (O.isNone(was)) {
    return A.append(
      missing,
      Said.make({ said: `${baselineFile} on main is not a baseline, so it could not be compared`, grew: false })
    )
  }
  const sameReader = readsAsNow(was.value.reads)
  // With another reader, only a file the law read at the base is held to what it held there: one that came in from
  // the kit, the registry's components or the tooling holds places nobody counted, and is new to the law.
  const scopeThere = yield* scopeAt({ sameReader, commit: base.commit })
  if (Result.isFailure(scopeThere)) {
    return A.append(
      missing,
      Said.make({
        said: `${baselineFile} could not be compared with main: git could not list the files at the base (${scopeThere.failure})`,
        grew: false
      })
    )
  }
  // What a file held on main: its line in main's baseline, or with another reader what this one finds in it there.
  const heldThere = Effect.fn("Defaults.heldThere")(function* (
    old: string
  ): Effect.fn.Return<O.Option<Held>, RepoError> {
    if (sameReader) return O.map(R.get(was.value.files, old), heldOf)
    if (!A.contains(scopeThere.success, old)) return O.none<Held>()
    const shown = yield* repo.run("git", ["show", `${base.commit}:${old}`], { cwd: repo.root })
    return shown.code === 0
      ? O.some(countOf(DefaultsRead.placesIn(readDefaults({ file: old, source: shown.stdout }))))
      : O.none<Held>()
  })
  const compared = yield* Effect.forEach(
    R.toEntries(now),
    Effect.fnUntraced(function* ([file, counts]): Effect.fn.Return<ReadonlyArray<DefaultsFinding.Ledger>, RepoError> {
      // A file renamed since then is held at what main held it under its old name.
      const there = yield* R.get(base.renamed, file).pipe(
        O.getOrElse(() => file),
        heldThere
      )
      return O.match(there, {
        onNone: () =>
          R.has(input.carried, file)
            ? []
            : [
                Said.make({
                  said: O.match(R.get(base.retaken, file), {
                    onNone: () =>
                      `${file}  is in ${baselineFile} but not on main: a baseline only loses files. Fix the file instead`,
                    onSome: (old) =>
                      `${file}  is in ${baselineFile} but not on main: it was moved from ${old}, and a file is at ${old} again, which keeps what main held there, so this one starts from nothing. Fix the file instead`
                  }),
                  grew: true
                })
              ],
        onSome: (may) =>
          A.some(A.zip(counts, may), ([held, mainHolds]) => held > mainHolds)
            ? [
                Said.make({
                  said: sameReader
                    ? `${file}  is held at ${told(counts)} in ${baselineFile}, above the ${told(may)} main holds it to: a number only falls`
                    : `${file}  is held at ${told(counts)} in ${baselineFile}, above the ${told(may)} this reader finds in it on main (main's baseline counts less, so the file is held to its code there): a number only falls`,
                  grew: true
                })
              ]
            : []
      })
    }),
    { concurrency: 1 }
  )
  // The lines main does not name that say where their places came from: together they take no more of each kind than
  // main's lines for those files held, less what those files still hold here.
  const newlyCarried = yield* Effect.filter(
    R.toEntries(R.intersection(input.carried, now, (from) => from)),
    ([file]) =>
      R.get(base.renamed, file).pipe(
        O.getOrElse(() => file),
        heldThere,
        Effect.map(O.isNone)
      ),
    { concurrency: 1 }
  )
  const sources = A.dedupe(A.flatMap(newlyCarried, ([, from]) => from))
  const sourceHeld = yield* Effect.forEach(
    sources,
    (from) => Effect.map(heldThere(from), (there) => ({ from, there })),
    { concurrency: 1 }
  )
  const unnamed = A.flatMap(sourceHeld, ({ from, there }) =>
    O.isNone(there)
      ? [
          Said.make({
            said: `${from}  is named in a carried line's from in ${baselineFile}, but main's baseline does not name it: carry places only from files main lists, or fix the file instead`,
            grew: true
          })
        ]
      : []
  )
  const holdsNow = (file: string): Held => O.getOrElse(R.get(now, file), () => none)
  // A source still holds its own line here, and the line of each file git sees as renamed from it, which takes the
  // source's allowance already: neither is lent again.
  const stillHeld = (from: string): Held =>
    atBaseIs.Found(base)
      ? R.reduce(base.renamed, holdsNow(from), (total, was, to) =>
          was === from && to !== from ? sum(total, holdsNow(to)) : total
        )
      : holdsNow(from)
  const credit = A.reduce(sourceHeld, none, (total, { from, there }) =>
    O.match(there, {
      onNone: () => total,
      onSome: (mainHeld) => sum(total, leftOf(mainHeld, stillHeld(from)))
    })
  )
  const demand = A.reduce(newlyCarried, none, (total, [file]) => sum(total, holdsNow(file)))
  const overCredit = overCreditOf({ carried: A.map(newlyCarried, ([file]) => file), demand, credit, sources })
  return A.flatten([missing, A.flatten(compared), unnamed, overCredit])
})

/** Where this branch left main, read only when a baseline is kept. */
const baseOf = ({
  kept,
  present
}: {
  readonly kept: boolean
  readonly present: ReadonlyArray<string>
}): Effect.Effect<AtBase, RepoError, Repo> => (kept ? atBase(baselineFile, present) : Effect.succeed(noBase))

/** What the whole tree's run holds the baseline to: main's, or a word that it was written for fewer things. */
const againstWhen = Effect.fnUntraced(function* (input: {
  readonly kept: boolean
  readonly narrowed: boolean
  readonly stale: boolean
  readonly main: Parameters<typeof againstMain>[0]
}): Effect.fn.Return<ReadonlyArray<DefaultsFinding.Ledger>, RepoError, Repo> {
  if (!input.kept || input.narrowed) return []
  if (!input.stale) return yield* againstMain(input.main)
  if (input.main.write) return []
  return [
    Said.make({
      said: `${baselineFile} was written before the law counted what it counts now (${A.join(whatIsCounted, ", ")}): bun run beep laws defaults --write records the tree anew`,
      grew: false
    })
  ]
})

/** The exemptions that name no file the law reads, said only by a run over the whole tree. */
const orphanedOf = ({
  narrowed,
  exempt,
  files
}: {
  readonly narrowed: boolean
  readonly exempt: ReadonlyArray<DefaultsExemption>
  readonly files: ReadonlyArray<string>
}): ReadonlyArray<string> =>
  narrowed
    ? []
    : A.map(
        A.filter(exempt, (one) => !A.contains(files, one.file)),
        (one) =>
          `${one.file}  is named in the law's exemptions but is not a file the law reads: take it off the list (Defaults.check.ts)`
      )

/** The files over what they may hold, none while a first `--write` records the tree. */
const overOf = <Counted extends { readonly count: Held; readonly may: Held }>({
  write,
  kept,
  stale,
  counted
}: {
  readonly write: boolean
  readonly kept: boolean
  readonly stale: boolean
  readonly counted: ReadonlyArray<Counted>
}): ReadonlyArray<Counted> => {
  // The first `--write`, with no baseline file yet, records the tree as it stands: nothing can be over nothing kept.
  const starting = write && (!kept || stale)
  return starting ? [] : A.filter(counted, (one) => A.some(A.zip(one.count, one.may), ([now, may]) => now > may))
}

/** Whether the run is broken: a place over its line, or a baseline that grew against main's. */
const isBroken = ({
  places,
  against
}: {
  readonly places: ReadonlyArray<DefaultsFinding>
  readonly against: ReadonlyArray<DefaultsFinding.Ledger>
}): boolean => A.isReadonlyArrayNonEmpty(places) || A.some(against, (one) => one.grew)

/** Writes the baseline anew from the files that hold places, each carried line with its sources. */
const writeBaseline = Effect.fnUntraced(function* ({
  holding,
  carried,
  baselinePath
}: {
  readonly holding: ReadonlyArray<{ readonly file: string; readonly count: Held }>
  readonly carried: R.ReadonlyRecord<string, Carried["from"]>
  readonly baselinePath: string
}): Effect.fn.Return<ReadonlyArray<DefaultsFinding>, RepoError | S.SchemaError, Repo> {
  const repo = yield* Repo
  const lines = yield* Effect.forEach(
    A.sortWith(
      holding,
      (one) => one.file,
      (a, b) => (a < b ? -1 : a > b ? 1 : 0)
    ),
    Effect.fnUntraced(function* (one): Effect.fn.Return<string, S.SchemaError> {
      const key = yield* encodeKey(one.file)
      const counts = `[${A.join(A.map(one.count, String), ", ")}]`
      const from = R.get(carried, one.file)
      if (O.isNone(from)) return `    ${key}: ${counts}`
      const paths = yield* Effect.forEach(from.value, (path) => encodeKey(path), { concurrency: 1 })
      // As the formatter lays it out, so a written baseline passes the format check.
      return `    ${key}: {\n      "held": ${counts},\n      "from": [${A.join(paths, ", ")}]\n    }`
    }),
    { concurrency: 1 }
  )
  const reads = yield* Effect.forEach(whatIsCounted, (one) => encodeKey(one), { concurrency: 1 })
  const body = A.isArrayNonEmpty(lines) ? `{\n${A.join(lines, ",\n")}\n  }` : "{}"
  yield* repo.write(
    baselinePath,
    `{\n  "counts": ["Fallback", "Absence", "Unwrap", "Normalise"],\n  "reads": [\n    ${A.join(reads, ",\n    ")}\n  ],\n  "files": ${body}\n}\n`
  )
  return A.of<DefaultsFinding>(DefaultsFinding.cases.Wrote.make({ files: holding.length }))
})

/** A clean run: the files read and what they hold, and how many hold fewer than their line allows. */
const settled = (input: {
  readonly counted: ReadonlyArray<{ readonly count: Held; readonly may: Held }>
  readonly files: number
}): ReadonlyArray<DefaultsFinding> => {
  const below = A.filter(input.counted, (one) => A.some(A.zip(one.count, one.may), ([now, may]) => now < may)).length
  const clean = DefaultsFinding.cases.Clean.make({
    files: input.files,
    held: A.reduce(input.counted, none, (total, one) => sum(total, one.count))
  })
  return below > 0
    ? A.make<[DefaultsFinding, DefaultsFinding]>(clean, DefaultsFinding.cases.Below.make({ files: below }))
    : A.of<DefaultsFinding>(clean)
}

/**
 * Checks the files against the baseline, or with `write` lowers the baseline to what the tree holds.
 *
 * **Details**
 *
 * File names resolve from the root or the current folder. Omitting them scans every file. Writing a lower baseline
 * requires a full scan and fails if any file exceeds its allowance. The caller supplies the exemptions explicitly,
 * so a test can name the files in its own tree.
 *
 * @category programs
 */
export const defaults: {
  /**
   * Data-last. Refusing to rewrite a workspace baseline from one file.
   *
   * **Example** (Refusing to rewrite a workspace baseline from one file)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import { defaults } from "./Defaults.check.ts"
   * import { inGitTree } from "../../../test/support/tree.ts"
   *
   * const file = "packages/items/src/value.ts"
   * const run = defaults({ write: true, exempt: [] })([file])
   * const findings = await Effect.runPromise(inGitTree(R.singleton(file, "export const count = 1"), run))
   * A.map(findings, (finding) => finding._tag) // => ["NoWrite"]
   * ```
   */
  (options: {
    readonly write: boolean
    readonly exempt: ReadonlyArray<DefaultsExemption>
  }): (self: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<DefaultsFinding>, RepoError | S.SchemaError, Repo>
  /**
   * Data-first. Counting a clean file in the requested scope.
   *
   * **Example** (Counting a clean file in the requested scope)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import { defaults } from "./Defaults.check.ts"
   * import { inGitTree } from "../../../test/support/tree.ts"
   *
   * const file = "packages/items/src/value.ts"
   * const run = defaults([file], { write: false, exempt: [] })
   * const findings = await Effect.runPromise(inGitTree(R.singleton(file, "export const count = 1"), run))
   * const files = A.flatMap(findings, (finding) => finding._tag === "Clean" ? [finding.files] : [])
   * files // => [1]
   * ```
   */
  (
    self: ReadonlyArray<string>,
    options: { readonly write: boolean; readonly exempt: ReadonlyArray<DefaultsExemption> }
  ): Effect.Effect<ReadonlyArray<DefaultsFinding>, RepoError | S.SchemaError, Repo>
} = dual(
  2,
  Effect.fn("Defaults.defaults")(function* (
    only: ReadonlyArray<string>,
    { write, exempt }: { readonly write: boolean; readonly exempt: ReadonlyArray<DefaultsExemption> }
  ): Effect.fn.Return<ReadonlyArray<DefaultsFinding>, RepoError | S.SchemaError, Repo> {
    const repo = yield* Repo
    const listed = yield* listedWithVendor({ code: ownCode, zeroTerminated: true })
    if (Result.isFailure(listed)) {
      return A.make<[DefaultsFinding, DefaultsFinding]>(
        DefaultsFinding.cases.Refused.make({ broken: false }),
        DefaultsFinding.cases.Unlisted.make({ why: listed.failure })
      )
    }
    const narrowed = A.isReadonlyArrayNonEmpty(only)
    if (write && narrowed) return A.of<DefaultsFinding>(DefaultsFinding.cases.NoWrite.make({}))
    const code = yield* readEntries(listed.success.code)
    const vendor = yield* readEntries(listed.success.vendor)
    const inScope = ownListedFiles(code, vendor)
    // A named file is read as the caller wrote it: from the root, from the folder the command runs in, or in full.
    const asked = A.map(only, (file) => repo.relative(repo.resolve(repo.cwd, file), repo.root))
    const baselinePath = repo.join(repo.root, baselineFile)
    const kept = yield* repo.exists(baselinePath)
    const stored = kept ? yield* Effect.asSome(repo.json(DefaultsBaseline)(baselinePath)) : O.none()
    const lines = O.match(stored, { onNone: (): DefaultsBaseline["files"] => ({}), onSome: (one) => one.files })
    const baseline: R.ReadonlyRecord<string, Held> = R.map(lines, heldOf)
    // An edit can inherit a moved file's allowance only when nothing took its old name.
    // Keep those possible credits in the presence check even if only the new name was requested.
    const candidates = A.match(asked, {
      onEmpty: () => inScope,
      onNonEmpty: (names) => A.filter(inScope, (file) => A.contains(names, file) || R.has(baseline, file))
    })
    const present = yield* Effect.filter(candidates, (file) => repo.exists(repo.join(repo.root, file)), {
      concurrency: 1
    })
    const files = namedIn({ asked, listed: present })
    const carried: R.ReadonlyRecord<string, Carried["from"]> = R.filterMap(lines, (line) =>
      BaselineLine.guards.Carried(line) ? Result.succeed(line.from) : Result.failVoid
    )
    // A baseline written before the reader counted more holds numbers of fewer things: every file would be over it for
    // code nobody touched. `--write` records the tree anew, as it does with no baseline, and until then the run says so.
    const stale = O.exists(stored, (one) => !readsAsNow(one.reads))
    // The base is read once: the whole tree's run holds the baseline against it, and every run follows a file renamed
    // since, so a file moved with `git mv` keeps its line's allowance and `--write` moves the line.
    const base = yield* baseOf({ kept, present })
    // Given files, the law leaves the baseline to the run over the whole tree.
    const against = yield* againstWhen({
      kept,
      narrowed,
      stale,
      main: { now: baseline, carried, write, base, inScope, present }
    })
    const isExempt: {
      (kind: DefaultsKind): (file: string) => boolean
      (file: string, kind: DefaultsKind): boolean
    } = dual(2, (file: string, kind: DefaultsKind): boolean =>
      A.some(exempt, (one) => one.file === file && A.contains(one.kinds, kind))
    )
    // An exemption outlives its file only by mistake, and a new file at that path would inherit it.
    // Held against the files that are there, not git's list: a file deleted and not yet staged is still in the index.
    const orphaned = orphanedOf({ narrowed, exempt, files })
    const read = yield* Effect.forEach(
      files,
      (file) =>
        Effect.map(repo.text(repo.join(repo.root, file)), (source) => {
          const one = readDefaults({ file, source })
          return {
            file,
            unread: DefaultsRead.complaintOf(one),
            found: A.filter(DefaultsRead.placesIn(one), (place) => !isExempt(file, place.kind))
          }
        }),
      { concurrency: 1 }
    )
    const unread = A.flatMap(read, (one) =>
      O.match(one.unread, {
        onNone: () => [],
        onSome: (why) => [DefaultsFinding.cases.Unread.make({ file: one.file, why })]
      })
    )
    const counted = A.map(read, (one) => ({
      ...one,
      count: countOf(one.found),
      // A file the baseline names holds to its line; a renamed one to its old name's (atBase keeps only a move whose old
      // name the law lists no file at); any other may hold none.
      may: R.get(baseline, one.file).pipe(
        O.orElse(() =>
          O.flatMap(atBaseIs.Found(base) ? R.get(base.renamed, one.file) : O.none(), (was) => R.get(baseline, was))
        ),
        O.getOrElse(() => none)
      )
    }))
    const over = overOf({ write, kept, stale, counted })
    const problems = yield* Effect.forEach(
      over,
      Effect.fnUntraced(function* (one): Effect.fn.Return<ReadonlyArray<DefaultsFinding>, RepoError> {
        // What the file held when it was last committed says which places are new; a file never committed has none.
        const committed = yield* repo.run("git", ["show", `HEAD:${one.file}`], { cwd: repo.root })
        const before =
          committed.code === 0 ? DefaultsRead.placesIn(readDefaults({ file: one.file, source: committed.stdout })) : []
        const overs = A.flatMap(A.zip(kinds, A.zip(one.count, one.may)), ([kind, [now, may]]) => {
          if (now <= may) return []
          const ofKind = A.filter(one.found, (place) => place.kind === kind)
          const fresh = added(
            ofKind,
            A.filter(before, (place) => place.kind === kind)
          )
          const said: ReadonlyArray<DefaultsPlace> = A.isReadonlyArrayNonEmpty(fresh) ? fresh : ofKind
          return A.prepend<DefaultsFinding, DefaultsFinding>(
            A.map(said, (place) =>
              DefaultsFinding.cases.At.make({ place: `${one.file}:${place.line}`, code: place.code })
            ),
            DefaultsFinding.cases.Over.make({ file: one.file, kind, now, may, test: isTest(one.file) })
          )
        })
        // A move whose old name the law lists a file at again lends it nothing, and the reader is told why while git sees
        // the move (once the file at the old name is staged it sees no move but a new file, and lends nothing
        // either). A moved file with a line of its own is held to that line, and the move is not what it is over.
        const retaken = O.filter(
          atBaseIs.Found(base) ? R.get(base.retaken, one.file) : O.none(),
          () => !R.has(baseline, one.file)
        )
        return O.match(retaken, {
          onNone: () => overs,
          onSome: (old) =>
            A.prepend<DefaultsFinding, DefaultsFinding>(
              overs,
              Said.make({
                said: `${one.file}  was moved from ${old}, and a file is at ${old} again, which keeps that name's line, so this one may hold none`,
                grew: false
              })
            )
        })
      }),
      { concurrency: 1 }
    )
    const places = A.flatten(problems)
    const failures = A.flatten<ReadonlyArray<ReadonlyArray<DefaultsFinding>>>([
      against,
      A.map(orphaned, (said) => Said.make({ said, grew: false })),
      unread,
      places
    ])
    if (A.isReadonlyArrayNonEmpty(failures)) {
      return A.prepend<DefaultsFinding, DefaultsFinding>(
        failures,
        DefaultsFinding.cases.Refused.make({ broken: isBroken({ places, against }) })
      )
    }
    const holding = A.filter(counted, (one) => A.some(one.count, (count) => count > 0))
    if (write) return yield* writeBaseline({ holding, carried, baselinePath })
    return settled({ counted, files: files.length })
  })
)
