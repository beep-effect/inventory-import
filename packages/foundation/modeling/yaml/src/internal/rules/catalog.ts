/**
 * The catalogue of the built-in lint rules, by rule id. Each rule id appears once, and the catalogue is the only place a built-in rule is registered.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import type * as S from "effect/Schema"

import type { YamlRule } from "../../YamlLintRule.schema.ts"
import { colonSpacing, colonSpacingOptions } from "./colonSpacing.ts"
import { commentsSpacing, commentsSpacingOptions } from "./commentsSpacing.ts"
import { documentEnd, documentEndOptions } from "./documentEnd.ts"
import { documentStart, documentStartOptions } from "./documentStart.ts"
import { emptyLines, emptyLinesOptions } from "./emptyLines.ts"
import { eofNewline, eofNewlineOptions } from "./eofNewline.ts"
import { hyphenSpacing, hyphenSpacingOptions } from "./hyphenSpacing.ts"
import { indentation, indentationOptions } from "./indentation.ts"
import { keyDuplicates, keyDuplicatesOptions } from "./keyDuplicates.ts"
import { lineLength, lineLengthOptions } from "./lineLength.ts"
import { parseValidity, parseValidityOptions } from "./parseValidity.ts"
import { quotedStrings, quotedStringsOptions } from "./quotedStrings.ts"
import { trailingSpaces, trailingSpacesOptions } from "./trailingSpaces.ts"
import { truthy, truthyOptions } from "./truthy.ts"

const schemaPairedRuleCatalog: ReadonlyArray<readonly [YamlRule, S.Codec<unknown, unknown>]> = [
  [parseValidity, parseValidityOptions],
  [lineLength, lineLengthOptions],
  [trailingSpaces, trailingSpacesOptions],
  [emptyLines, emptyLinesOptions],
  [eofNewline, eofNewlineOptions],
  [documentStart, documentStartOptions],
  [documentEnd, documentEndOptions],
  [keyDuplicates, keyDuplicatesOptions],
  [quotedStrings, quotedStringsOptions],
  [truthy, truthyOptions],
  [commentsSpacing, commentsSpacingOptions],
  [colonSpacing, colonSpacingOptions],
  [hyphenSpacing, hyphenSpacingOptions],
  [indentation, indentationOptions]
]

/**
 * The built-in rules, in catalog order (parse-validity is rule `#1`).
 *
 * **Example** (Inspect the first built-in rule)
 *
 * ```ts
 * import { builtinRules } from "./catalog.ts";
 *
 * console.log(builtinRules[0]?.id); // parse-validity
 * ```
 *
 * @category constants
 */
export const builtinRules: ReadonlyArray<YamlRule> = A.map(schemaPairedRuleCatalog, ([rule]) => rule)

/**
 * Per-rule options schemas in catalog order, matching {@link builtinRules}.
 *
 * **Example** (Inspect the first options entry)
 *
 * ```ts
 * import { builtinOptionsEntries } from "./catalog.ts";
 *
 * console.log(builtinOptionsEntries[0]?.[0]); // parse-validity
 * ```
 *
 * @category constants
 */
export const builtinOptionsEntries: ReadonlyArray<readonly [string, S.Codec<unknown, unknown>]> = A.map(
  schemaPairedRuleCatalog,
  ([rule, options]) => [rule.id, options]
)

/**
 * Per-rule options schemas — the rule-aware half of config validation.
 *
 * **Details**
 *
 * The map and ordered rule list are derived from the same catalog, so every
 * built-in rule is registered with an options schema.
 *
 * **Example** (Find the colon-spacing options schema)
 *
 * ```ts
 * import { builtinOptionsSchemas } from "./catalog.ts";
 * import * as HashMap from "effect/HashMap";
 *
 * console.log(HashMap.has(builtinOptionsSchemas, "colon-spacing")); // true
 * ```
 *
 * @category constants
 */
export const builtinOptionsSchemas = HashMap.fromIterable(builtinOptionsEntries)
