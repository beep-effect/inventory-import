/**
 * Checks each export's written categories against the role in its documentation record.
 * A member belongs to its owner and a folded twin has no record of its own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DocApi } from "@beep/doc-model/DocModel.schema"
import { DocCategory } from "@beep/doc-model/DocModel.schema"

import { blockLines, docWords, rewriteCategories } from "../Docs/DocBlock.rules.ts"

/**
 * The separately held counts for the category of an export.
 *
 * @category constants
 */
export const categoryRules = ["missing", "outside", "different", "duplicate", "twin-words"] as const

const twinWords = (raw: string) => {
  const body = O.getOrElse(rewriteCategories(null)(raw), () => raw)
  return docWords(A.join(blockLines(body), " "))
}

const wordCharacter = "[\\p{L}\\p{M}\\p{N}\\p{Pc}]"

/**
 * A documented twin stays for review when the retained block lacks its passage.
 *
 * @category predicates
 */
export const twinHasAdditionalWords = (blocks: { readonly twin: string; readonly value: string }) => {
  const twin = twinWords(blocks.twin)
  if (Str.isEmpty(twin)) return false
  const passage = Str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")(twin)
  return !new RegExp(`(?<!${wordCharacter})${passage}(?!${wordCharacter})`, "u").test(twinWords(blocks.value))
}

/**
 * Each category finding on an export, including repeated and empty tags.
 *
 * @category getters
 */
export const categoryFindings = (api: DocApi) => {
  if (api.scope === "Member") return []
  const tags = [...O.toArray(api.tags.category), ...(api.tags.extraCategories ?? [])]
  type Finding = { readonly rule: (typeof categoryRules)[number]; readonly message: string }
  if (A.isReadonlyArrayEmpty(tags))
    return [{ rule: "missing", message: "Public JSDoc must include @category" }] satisfies Array<Finding>
  const found = A.flatMap(tags, (tag): Array<Finding> => [
    ...(!S.is(DocCategory)(tag)
      ? [
          {
            rule: "outside" as const,
            message: Str.isEmpty(tag)
              ? "@category must include a value"
              : `@category ${tag} is outside the thirteen roles`
          }
        ]
      : []),
    ...(O.isSome(api.category) && api.category.value.from === "Generated" && api.category.value.role !== tag
      ? [{ rule: "different" as const, message: `Write @category ${api.category.value.role} for this declaration` }]
      : [])
  ])
  return tags.length > 1
    ? A.prepend(found, { rule: "duplicate" as const, message: "JSDoc blocks may contain at most one @category tag" })
    : found
}
