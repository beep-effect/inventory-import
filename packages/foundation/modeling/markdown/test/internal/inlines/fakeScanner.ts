import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"

import type { InlineNode } from "../../../src/internal/inlineNode.ts"
import { makeInlineNode } from "../../../src/internal/inlineNode.ts"
import type { Bracket, Delimiter, InlineScanner } from "../../../src/internal/inlineTypes.ts"
import { matchFrom, unitAt } from "../../../src/internal/patterns.ts"

/**
 * A scanner over `subject` at offset 0 that links nothing, recording each
 * appended node's value in `emitted`.
 *
 * @category constructors
 */
export const fakeScanner = (subject: string): InlineScanner & { readonly emitted: ReadonlyArray<string> } => {
  const emitted: Array<string> = []
  const posRef = MutableRef.make(0)
  const delimitersRef = MutableRef.make<Delimiter | undefined>(undefined)
  const bracketsRef = MutableRef.make<Bracket | undefined>(undefined)
  const scanner: InlineScanner & { readonly emitted: ReadonlyArray<string> } = {
    emitted,
    subject,
    get pos() {
      return MutableRef.get(posRef)
    },
    set pos(value: number) {
      MutableRef.set(posRef, value)
    },
    refmap: HashMap.empty(),
    footnoteLabels: HashSet.empty(),
    get delimiters() {
      return MutableRef.get(delimitersRef)
    },
    set delimiters(value: Delimiter | undefined) {
      MutableRef.set(delimitersRef, value)
    },
    get brackets() {
      return MutableRef.get(bracketsRef)
    },
    set brackets(value: Bracket | undefined) {
      MutableRef.set(bracketsRef, value)
    },
    peek: () => unitAt(subject, scanner.pos),
    match: (pattern) => matchFrom(scanner, pattern),
    matchAhead: () => undefined,
    hasAhead: () => false,
    closingBacktickRun: dual(2, (_from: number, _length: number): number | undefined => undefined),
    append: (node) => {
      emitted.push(node.value)
    },
    appendText: dual(3, (value: string, from: number, to: number): InlineNode => {
      emitted.push(value)
      return makeInlineNode("text", from, to, value)
    }),
    lastChild: () => undefined,
    unputText: () => false,
    trimTrailingSpaces: () => 0,
    removeDelimiter: () => {},
    addBracket: dual(3, (_node: InlineNode, _index: number, _image: boolean): void => {}),
    removeBracket: () => {},
    deactivateLinkOpeners: () => {},
    processEmphasis: () => {}
  }
  return scanner
}
