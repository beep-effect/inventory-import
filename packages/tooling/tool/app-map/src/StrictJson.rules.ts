/**
 * Read JSON text the way a strict reader does: an object that names one key twice is not one value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

const decodeKey = S.decodeOption(S.fromJsonString(S.String))

// Each open container, innermost last (its keys so far for an object, none for an array), and whether a string read
// next is a key.
interface Scan {
  readonly open: ReadonlyArray<O.Option<MutableHashSet.MutableHashSet<string>>>
  readonly expectKey: boolean
}

// The index of the quote that closes the string opening at `start`, past each escaped character.
const stringEnd = ({ text, start }: { readonly text: string; readonly start: number }): number => {
  let end = start + 1
  while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1
  return end
}

// Adds a key's text to the innermost object's keys: false when no object is open, the key does not decode, or the
// object already has it.
const addKey = ({ scan, quoted }: { readonly scan: Scan; readonly quoted: string }): boolean => {
  const keys = O.flatten(A.last(scan.open))
  const key = decodeKey(quoted)
  if (O.isNone(keys) || O.isNone(key) || MutableHashSet.has(keys.value, key.value)) return false
  MutableHashSet.add(keys.value, key.value)
  return true
}

const close = (scan: Scan): Scan => ({ open: A.dropRight(scan.open, 1), expectKey: false })

// What each structural character does to the scan; any other character outside a string leaves it as it is.
const structural: Readonly<Record<string, (scan: Scan) => Scan>> = {
  "{": (scan) => ({ open: A.append(scan.open, O.some(MutableHashSet.empty<string>())), expectKey: true }),
  "[": (scan) => ({ open: A.append(scan.open, O.none()), expectKey: false }),
  "}": close,
  "]": close,
  ",": (scan) => ({ open: scan.open, expectKey: A.last(scan.open).pipe(O.flatten, O.isSome) })
}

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
  let scan: Scan = { open: [], expectKey: false }
  let index = 0
  while (index < text.length) {
    const char = text[index] ?? ""
    if (char !== '"') {
      scan = O.match(R.get(structural, char), { onNone: () => scan, onSome: (step) => step(scan) })
      index += 1
      continue
    }
    const end = stringEnd({ text, start: index })
    if (scan.expectKey) {
      if (!addKey({ scan, quoted: Str.slice(index, end + 1)(text) })) return true
      scan = { open: scan.open, expectKey: false }
    }
    index = end + 1
  }
  return false
}
