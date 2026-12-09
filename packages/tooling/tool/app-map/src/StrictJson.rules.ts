/**
 * Read JSON text the way a strict reader does: an object that names one key twice is not one value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

const decodeKey = S.decodeOption(S.fromJsonString(S.String))

/**
 * Whether JSON text names a key twice in one object, at any depth
 *
 * **Details**
 *
 * `JSON.parse` keeps the last of two equal keys, so the value a guard judged and the text a server reads can differ.
 * Keys are compared as they decode (`"a"` and `"a"` are one key). Text that is not JSON is not judged here: a
 * schema decode refuses it.
 *
 * **Example** (A frame whose first tag a decoder would drop)
 *
 * ```ts
 * import { hasDuplicateKeys } from "./StrictJson.rules.ts"
 *
 * hasDuplicateKeys('{"tag":"Items.create","tag":"Items.watch"}')
 * // => true
 * ```
 *
 * @category predicates
 */
export const hasDuplicateKeys = (text: string): boolean => {
  // Each open container, innermost last: its keys so far for an object, none for an array.
  let open: ReadonlyArray<O.Option<MutableHashSet.MutableHashSet<string>>> = []
  let expectKey = false
  let index = 0
  while (index < text.length) {
    const char = text[index]
    if (char === '"') {
      let end = index + 1
      while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1
      if (expectKey) {
        const keys = O.flatten(A.last(open))
        const key = decodeKey(Str.slice(index, end + 1)(text))
        if (O.isNone(keys) || O.isNone(key) || MutableHashSet.has(keys.value, key.value)) return true
        MutableHashSet.add(keys.value, key.value)
        expectKey = false
      }
      index = end + 1
      continue
    }
    if (char === "{") {
      open = A.append(open, O.some(MutableHashSet.empty<string>()))
      expectKey = true
    } else if (char === "[") {
      open = A.append(open, O.none())
      expectKey = false
    } else if (char === "}" || char === "]") {
      open = A.dropRight(open, 1)
      expectKey = false
    } else if (char === ",") expectKey = A.last(open).pipe(O.flatten, O.isSome)
    index += 1
  }
  return false
}
