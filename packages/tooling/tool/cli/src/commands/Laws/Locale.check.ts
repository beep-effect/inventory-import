/**
 * Four locale laws over per-package ledgers. Each uses the shared listed finding schema and the Repo service.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { directionRule, formatRule, messageRule, pluralRule } from "./Locale.data.ts"
import { shapesLeftOut } from "./Shapes.check.ts"
import { isWordsRead } from "./Words.check.ts"
import { ledgerShard } from "./internal/ledger.ts"
import type { ListedSpec } from "./internal/listed.ts"
import {
  directionOffsets,
  formatOffsets,
  messageOffsets,
  pluralOffsets,
  readsFormatting
} from "./internal/localeCode.ts"
import type { UiPackage } from "./internal/uiPackages.ts"
import { vendoredFolders } from "./internal/uiPackages.ts"

const readerTextLeftOut = [
  ...shapesLeftOut,
  "packages/tooling/",
  "packages/infra/",
  "apps/inventory/cli/",
  "apps/docs/",
  "packages/foundation/modeling/semver/",
  "packages/foundation/modeling/tsconfig/",
  "packages/foundation/modeling/github-commands/",
  "packages/foundation/modeling/github-references/",
  "packages/foundation/modeling/github-reporting/",
  "packages/foundation/modeling/iri/",
  "packages/foundation/modeling/jsonc/",
  "packages/foundation/modeling/npm-spec/",
  "packages/foundation/modeling/package-json/",
  "packages/foundation/modeling/jsonl/",
  "packages/foundation/modeling/toml/",
  "packages/foundation/modeling/glob/",
  "packages/foundation/modeling/managed-section/",
  "packages/foundation/modeling/sbom/",
  "packages/foundation/modeling/rdf/",
  "packages/foundation/modeling/spdx/",
  "packages/foundation/modeling/lockfiles/",
  "packages/foundation/modeling/text/",
  "packages/foundation/modeling/markdown/",
  "packages/foundation/modeling/yaml/"
]

/** Reader formatting goes through the shared locale package and catalogs are checked against their cases.
 * Repository tooling, deployment code and the app CLI stay English under the docs-and-cli-stay-english decision, and so
 * do the ported modeling libraries, each folder named, whose messages are for developers.
 *
 * @category constants
 */
export const formatSpec: ListedSpec = {
  check: "locale-format:check",
  rule: formatRule,
  instead:
    "Use the reader’s Formatters and language tag. Check catalog literals with satisfies against their cases and pass formatted money as plain text",
  ledger: O.some(ledgerShard("locale-format")),
  leftOut: readerTextLeftOut,
  readsFile: readsFormatting,
  leavesHashedKit: true,
  offsets: formatOffsets,
  exceptions: []
}

/** Plural words in the app come from the catalog. The docs-and-cli-stay-english decision keeps repository tooling,
 * deployment code and the app CLI in English, so these sources choose their own plural forms.
 *
 * @category constants
 */
export const pluralSpec: ListedSpec = {
  check: "plural-helpers:check",
  rule: pluralRule,
  instead: "Write the count and its alternatives in the message catalog",
  ledger: O.some(ledgerShard("plural-helpers")),
  leftOut: readerTextLeftOut,
  leavesHashedKit: true,
  offsets: pluralOffsets,
  exceptions: []
}

/**
 * Schema annotations describe values and a catalog words their issues.
 *
 * @category constants
 */
export const messageSpec: ListedSpec = {
  check: "schema-messages:check",
  rule: messageRule,
  instead: "Remove the message annotation and word the issue from its case",
  ledger: O.some(ledgerShard("schema-messages")),
  leftOut: readerTextLeftOut,
  leavesHashedKit: true,
  offsets: messageOffsets,
  exceptions: []
}

/**
 * The direction law reads the same house UI sources as the words law.
 *
 * @category constructors
 */
export const directionSpecFor = (packages: ReadonlyArray<UiPackage>): ListedSpec => ({
  readsFile: isWordsRead(packages),
  check: "direction-classes:check",
  rule: directionRule,
  instead: "Use the logical start or end utility for this margin, padding, inset, alignment, border or corner",
  ledger: O.some(ledgerShard("direction-classes")),
  leftOut: [...shapesLeftOut, ...vendoredFolders],
  leavesHashedKit: true,
  offsets: directionOffsets,
  exceptions: []
})
