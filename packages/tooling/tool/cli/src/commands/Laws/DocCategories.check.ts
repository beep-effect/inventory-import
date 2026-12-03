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

import { blockLines, docWords } from "../Docs/DocBlock.rules.ts"
import type { DocApi } from "../Docs/DocModel.schema.ts"
import { DocCategory } from "../Docs/DocModel.schema.ts"

/**
 * The separately held counts for the category of an export.
 *
 * @category constants
 */
export const categoryRules = ["missing", "outside", "different", "duplicate", "twin-words"] as const

// A category inside a fenced example is part of the example.
const twinWords = (raw: string) => {
  let fenced = false
  let category = false
  const lines = A.filter(blockLines(raw), (line) => {
    const content = Str.trim(line)
    if (Str.startsWith("```")(content)) {
      fenced = !fenced
      category = false
      return true
    }
    if (fenced) return true
    if (Str.isEmpty(content) || /^@[A-Za-z][\w-]*(?:\s|$)/.test(content)) category = /^@category(?:\s|$)/.test(content)
    return !category
  })
  return docWords(A.join(lines, " "))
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
  const found: Array<{ readonly rule: (typeof categoryRules)[number]; readonly message: string }> = []
  if (A.isReadonlyArrayEmpty(tags)) found.push({ rule: "missing", message: "Public JSDoc must include @category" })
  if (tags.length > 1) found.push({ rule: "duplicate", message: "JSDoc blocks may contain at most one @category tag" })
  A.forEach(tags, (tag) => {
    if (!S.is(DocCategory)(tag))
      found.push({
        rule: "outside",
        message: Str.isEmpty(tag) ? "@category must include a value" : `@category ${tag} is outside the thirteen roles`
      })
    if (O.isSome(api.category) && api.category.value.from === "Generated" && api.category.value.role !== tag) {
      found.push({ rule: "different", message: `Write @category ${api.category.value.role} for this declaration` })
    }
  })
  return found
}
