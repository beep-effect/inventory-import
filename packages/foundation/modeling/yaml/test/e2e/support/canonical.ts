/**
 * Canonical YAML output normalisation helpers shared across compliance test
 * suites. The yaml-test-suite's `out.yaml` fixtures follow libyaml's canonical
 * conventions, which differ slightly from a direct `stringifyDocument` result;
 * these helpers bridge the gap without leaking convention knowledge into the
 * library proper.
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { YamlMap, YamlScalar, YamlSeq } from "@beep/yaml/YamlNode"
import type { RawYamlDocument } from "@beep/yaml/YamlRawDocument"

const DQ_SHORT_ESCAPES: Readonly<Record<string, string>> = {
  "\\": "\\\\",
  '"': '\\"',
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t"
}

const DQ_CONTROL_ESCAPES = R.fromEntries(
  A.makeBy(0x20, (code) => [String.fromCharCode(code), `\\x${Str.padStart(2, "0")(code.toString(16))}`])
)

const DQ_ESCAPES: Readonly<Record<string, string>> = { ...DQ_CONTROL_ESCAPES, ...DQ_SHORT_ESCAPES }

function renderSingleLineDoubleQuoted(s: string): string {
  let out = ""
  for (let i = 0; i < s.length; i++) {
    const ch = Str.slice(i, i + 1)(s)
    out = O.match(R.get(DQ_ESCAPES, ch), { onNone: () => out + ch, onSome: (escape) => out + escape })
  }
  return `"${out}"`
}

interface SingleDocContext {
  readonly doc: RawYamlDocument
  readonly output: string
  readonly root: RawYamlDocument["contents"]
  readonly source: string
}

type SingleDocRule = (ctx: SingleDocContext) => string | undefined

const isYamlScalar = S.is(YamlScalar)
const isYamlSeq = S.is(YamlSeq)
const isYamlMap = S.is(YamlMap)

const isNonEmpty = (value: string | undefined): boolean => P.isNotUndefined(value) && Str.isNonEmpty(value)

const isBlockScalarStyle = (style: YamlScalar["style"]): boolean =>
  style === "block-literal" || style === "block-folded"

const isBareScalar = (root: SingleDocContext["root"]): boolean =>
  isYamlScalar(root) && !isNonEmpty(root.tag) && !isNonEmpty(root.anchor)

const reservedDirectiveOwnLineStart: SingleDocRule = ({ doc, output, root, source }) =>
  isBareScalar(root) &&
  doc.hasDocumentStart &&
  hasReservedDirective(doc) &&
  hadDocStartOnOwnLine(source) &&
  Str.startsWith("--- ")(output)
    ? `---\n${Str.slice(4)(output)}`
    : undefined

const explicitIndentBlockSeqStart: SingleDocRule = ({ output, root, source }) =>
  isYamlSeq(root) &&
  root.style === "block" &&
  hasExplicitIndentInMapValue(root, source) &&
  !Str.startsWith("---")(output)
    ? `---\n${output}`
    : undefined

const flowMapIndicatorKeyStart: SingleDocRule = ({ output, root, source }) =>
  isYamlMap(root) && sourceHasFlowAtRoot(source) && !Str.startsWith("---")(output) && /^[?][A-Za-z]/.test(output)
    ? `---\n${output}`
    : undefined

const isolatedFlowColonStart: SingleDocRule = ({ output, root, source }) =>
  (isYamlMap(root) || isYamlSeq(root)) && sourceHasFlowWithIsolatedColon(source) && !Str.startsWith("---")(output)
    ? `---\n${output}`
    : undefined

const foldedTrailingBlanksDrop: SingleDocRule = ({ output, root, source }) =>
  isYamlScalar(root) &&
  root.style === "block-folded" &&
  typeof root.value === "string" &&
  !Str.includes("\n")(Str.replace(/\n$/, "")(root.value)) &&
  sourceHasMultipleTrailingBlanks(source) &&
  Str.startsWith("--- >")(output)
    ? Str.slice(4)(output)
    : undefined

interface ScalarRoot {
  readonly root: YamlScalar
  readonly output: string
  readonly firstAfter: string
}

type ScalarRootRule = (scalar: ScalarRoot) => string | undefined

const tabbedBlockScalarToDoubleQuoted: ScalarRootRule = ({ root, firstAfter }) =>
  (firstAfter === "|" || firstAfter === ">") &&
  typeof root.value === "string" &&
  /\n\t/.test(root.value) &&
  isBlockScalarStyle(root.style)
    ? `${renderSingleLineDoubleQuoted(root.value)}\n`
    : undefined

const singleQuotedDashesDrop: ScalarRootRule = ({ root, output, firstAfter }) =>
  firstAfter === "'" &&
  typeof root.value === "string" &&
  !Str.includes("\n")(root.value) &&
  Str.startsWith("---")(root.value)
    ? Str.slice(4)(output)
    : undefined

const plainSafeDoubleQuotedUnquote: ScalarRootRule = ({ root, output }) =>
  root.style === "double-quoted" &&
  root.sourceMultiline === true &&
  typeof root.value === "string" &&
  !Str.includes("\n")(root.value) &&
  isPlainSafe(root.value)
    ? `--- ${root.value}${Str.endsWith("\n")(output) ? "\n" : ""}`
    : undefined

const multiLineQuotedDrop: ScalarRootRule = ({ root, output, firstAfter }) =>
  typeof root.value === "string" && Str.includes("\n")(root.value) && (firstAfter === "'" || firstAfter === '"')
    ? Str.slice(4)(output)
    : undefined

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-canonical-normalizer-emulates-libyaml.md
const SCALAR_ROOT_RULES: ReadonlyArray<ScalarRootRule> = [
  tabbedBlockScalarToDoubleQuoted,
  singleQuotedDashesDrop,
  plainSafeDoubleQuotedUnquote,
  multiLineQuotedDrop
]

const scalarRootCanonical: SingleDocRule = ({ output, root }) => {
  if (!isYamlScalar(root) || !Str.startsWith("--- ")(output)) return undefined
  const firstAfter = Str.slice(4, 5)(output)
  for (const rule of SCALAR_ROOT_RULES) {
    const rewritten = rule({ root, output, firstAfter })
    if (P.isNotUndefined(rewritten)) return rewritten
  }
  return undefined
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-canonical-normalizer-emulates-libyaml.md
const SINGLE_DOC_RULES: ReadonlyArray<SingleDocRule> = [
  reservedDirectiveOwnLineStart,
  explicitIndentBlockSeqStart,
  flowMapIndicatorKeyStart,
  isolatedFlowColonStart,
  foldedTrailingBlanksDrop,
  scalarRootCanonical
]

/**
 * Apply canonical single-doc conventions: libyaml's canonical emitter
 * differs from a direct `stringifyDocument` in several cases. See the decision
 * `canonical-normalizer-emulates-libyaml` for the fixture IDs behind each rule.
 */
export function applySingleDocCanonical(output: string, doc: RawYamlDocument, source: string): string
export function applySingleDocCanonical(doc: RawYamlDocument, source: string): (output: string) => string
export function applySingleDocCanonical(
  ...args: [output: string, doc: RawYamlDocument, source: string] | [doc: RawYamlDocument, source: string]
): string | ((output: string) => string) {
  return dual<
    (
      ...args: [output: string, doc: RawYamlDocument, source: string] | [doc: RawYamlDocument, source: string]
    ) => string | ((output: string) => string),
    (output: string, doc: RawYamlDocument, source: string) => string
  >(3, function applySingleDocCanonical(output: string, doc: RawYamlDocument, source: string): string {
    const ctx: SingleDocContext = { doc, output, root: doc.contents, source }
    for (const rule of SINGLE_DOC_RULES) {
      const rewritten = rule(ctx)
      if (P.isNotUndefined(rewritten)) return rewritten
    }
    return output
  })(...args)
}

/**
 * Apply canonical multi-doc conventions on top of the joined per-doc output.
 */
export function applyMultiDocCanonical(output: string, docs: ReadonlyArray<RawYamlDocument>): string
export function applyMultiDocCanonical(docs: ReadonlyArray<RawYamlDocument>): (output: string) => string
export function applyMultiDocCanonical(
  ...args: [output: string, docs: ReadonlyArray<RawYamlDocument>] | [docs: ReadonlyArray<RawYamlDocument>]
): string | ((output: string) => string) {
  return dual<
    (
      ...args: [output: string, docs: ReadonlyArray<RawYamlDocument>] | [docs: ReadonlyArray<RawYamlDocument>]
    ) => string | ((output: string) => string),
    (output: string, docs: ReadonlyArray<RawYamlDocument>) => string
  >(2, (output: string, docs: ReadonlyArray<RawYamlDocument>): string =>
    closeTrailingEmptyDocument(splitTaggedDocumentStarts(output, docs), docs)
  )(...args)
}

const hasLocalTagDirective = (doc: RawYamlDocument): boolean =>
  A.some(doc.directives, (dir) => dir.name === "TAG" && dir.parameters[0] === "!")

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-canonical-normalizer-emulates-libyaml.md
const needsTaggedStartSplit = (docs: ReadonlyArray<RawYamlDocument>): boolean =>
  docs.length >= 2 && A.every(docs, (d) => d.hasDocumentStart) && A.some(docs, hasLocalTagDirective)

const splitSegment =
  (docs: ReadonlyArray<RawYamlDocument>) =>
  (segment: string, idx: number): string => {
    const doc = docs[idx]
    return P.isUndefined(doc) || P.isNull(doc.contents) ? segment : splitDocStartFromTaggedScalar(segment)
  }

const splitTaggedDocumentStarts: {
  (output: string, docs: ReadonlyArray<RawYamlDocument>): string
  (docs: ReadonlyArray<RawYamlDocument>): (output: string) => string
} = dual(2, (output: string, docs: ReadonlyArray<RawYamlDocument>): string => {
  if (!needsTaggedStartSplit(docs)) return output
  const segments = splitMultiDocOutput(output, docs)
  return P.isNull(segments) ? output : A.join(A.map(segments, splitSegment(docs)), "")
})

const isOpenEmptyDocument = (doc: RawYamlDocument | undefined): boolean =>
  P.isNotUndefined(doc) && P.isNull(doc.contents) && doc.hasDocumentStart && !doc.hasDocumentEnd

const closeTrailingEmptyDocument: {
  (output: string, docs: ReadonlyArray<RawYamlDocument>): string
  (docs: ReadonlyArray<RawYamlDocument>): (output: string) => string
} = dual(2, (output: string, docs: ReadonlyArray<RawYamlDocument>): string =>
  docs.length >= 2 &&
  isOpenEmptyDocument(docs[docs.length - 1]) &&
  A.some(A.dropRight(docs, 1), (d) => P.isNotNull(d.contents)) &&
  Str.endsWith("---\n")(output)
    ? `${output}...\n`
    : output
)

const splitMultiDocOutput: {
  (output: string, docs: ReadonlyArray<RawYamlDocument>): string[] | null
  (docs: ReadonlyArray<RawYamlDocument>): (output: string) => string[] | null
} = dual(2, (output: string, docs: ReadonlyArray<RawYamlDocument>): string[] | null => {
  const segments: string[] = []
  let pos = 0
  const documentStart = /---/g
  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i]
    if (P.isUndefined(doc)) return null
    const isLast = i === docs.length - 1
    if (isLast) {
      segments.push(Str.slice(pos)(output))
      break
    }
    documentStart.lastIndex = pos + 3
    const next = documentStart.exec(output)
    if (P.isNull(next)) return null
    segments.push(Str.slice(pos, next.index)(output))
    pos = next.index
  }
  return segments
})

function splitDocStartFromTaggedScalar(segment: string): string {
  return O.match(Str.match(/^(---) (!<[^>]+>) (.*)$/m)(segment), {
    onSome: ([whole, dashes, tag, rest]) => Str.replace(whole, `${dashes} ${tag}\n${rest}`)(segment),
    onNone: () =>
      O.match(Str.match(/^(---) (![^ \n]+) (.*)$/m)(segment), {
        onSome: ([whole, dashes, tag, rest]) => Str.replace(whole, `${dashes}\n${tag} ${rest}`)(segment),
        onNone: () => segment
      })
  })
}

function hasReservedDirective(doc: RawYamlDocument): boolean {
  return A.some(doc.directives, (d) => d.name !== "YAML" && d.name !== "TAG")
}

function hadDocStartOnOwnLine(source: string): boolean {
  const lines = Str.split("\n")(source)
  for (const line of lines) {
    if (line === "---") return true
    if (Str.startsWith("--- ")(line) && line.length > 4) return false
  }
  return false
}

const hasExplicitIndentInMapValue: {
  (seq: YamlSeq, source: string): boolean
  (source: string): (seq: YamlSeq) => boolean
} = dual(2, (seq: YamlSeq, source: string): boolean =>
  A.some(
    seq.items,
    (item) => isYamlMap(item) && A.some(item.items, (pair) => isExplicitIndentBlockScalar(pair.value, source))
  )
)

const isExplicitIndentBlockScalar: {
  (value: unknown, source: string): boolean
  (source: string): (value: unknown) => boolean
} = dual(2, (value: unknown, source: string): boolean => {
  if (!isYamlScalar(value) || !isBlockScalarStyle(value.style)) return false
  const region = Str.slice(value.offset, value.offset + Math.min(value.length, 6))(source)
  return /^[|>][1-9]/.test(region)
})

function sourceHasFlowAtRoot(source: string): boolean {
  const lines = Str.split("\n")(source)
  for (const line of lines) {
    const trimmed = Str.replace(/^\s+/, "")(line)
    if (Str.isEmpty(trimmed) || Str.startsWith("#")(trimmed) || trimmed === "---" || Str.startsWith("%")(trimmed)) {
      continue
    }
    return Str.startsWith("{")(trimmed) || Str.startsWith("[")(trimmed)
  }
  return false
}

function sourceHasFlowWithIsolatedColon(source: string): boolean {
  return O.match(Str.search(/[{[]/)(source), {
    onNone: () => false,
    onSome: (flowOpen) => {
      const scan: FlowColonScan = {
        depth: MutableRef.make(0),
        escapeNext: MutableRef.make(false),
        inFlow: MutableRef.make(false),
        inString: MutableRef.make(false),
        stringCh: MutableRef.make(""),
        text: MutableRef.make("")
      }
      for (let i = flowOpen; i < source.length; i++) {
        if (stepFlowColonScan(scan, Str.slice(i, i + 1)(source))) return true
      }
      return false
    }
  })
}

interface FlowColonScan {
  readonly depth: MutableRef.MutableRef<number>
  readonly escapeNext: MutableRef.MutableRef<boolean>
  readonly inFlow: MutableRef.MutableRef<boolean>
  readonly inString: MutableRef.MutableRef<boolean>
  readonly stringCh: MutableRef.MutableRef<string>
  readonly text: MutableRef.MutableRef<string>
}

const stepFlowColonScan: {
  (scan: FlowColonScan, ch: string): boolean
  (ch: string): (scan: FlowColonScan) => boolean
} = dual(2, (scan: FlowColonScan, ch: string): boolean => {
  if (MutableRef.get(scan.inString)) {
    stepQuotedFlowChar(scan, ch)
    appendFlowText(scan, ch)
    return false
  }
  if (isQuoteChar(ch)) {
    MutableRef.set(scan.inString, true)
    MutableRef.set(scan.stringCh, ch)
    appendFlowText(scan, ch)
    return false
  }
  if (isFlowOpen(ch)) {
    MutableRef.increment(scan.depth)
    MutableRef.set(scan.inFlow, true)
  }
  appendFlowText(scan, ch)
  return isFlowClose(ch) && closeFlowCollection(scan)
})

const isQuoteChar = (ch: string): boolean => ch === '"' || ch === "'"

const isFlowOpen = (ch: string): boolean => ch === "{" || ch === "["

const isFlowClose = (ch: string): boolean => ch === "}" || ch === "]"

const stepQuotedFlowChar: {
  (scan: FlowColonScan, ch: string): void
  (ch: string): (scan: FlowColonScan) => void
} = dual(2, (scan: FlowColonScan, ch: string): void => {
  if (MutableRef.get(scan.escapeNext)) {
    MutableRef.set(scan.escapeNext, false)
  } else if (ch === "\\" && MutableRef.get(scan.stringCh) === '"') {
    MutableRef.set(scan.escapeNext, true)
  } else if (ch === MutableRef.get(scan.stringCh)) {
    MutableRef.set(scan.inString, false)
  }
})

const appendFlowText: {
  (scan: FlowColonScan, ch: string): void
  (ch: string): (scan: FlowColonScan) => void
} = dual(2, (scan: FlowColonScan, ch: string): void => {
  if (MutableRef.get(scan.inFlow)) MutableRef.update(scan.text, (current) => current + ch)
})

function closeFlowCollection(scan: FlowColonScan): boolean {
  MutableRef.decrement(scan.depth)
  if (MutableRef.get(scan.depth) !== 0) return false
  if (/\n[ \t]*:[ \t]*\n/.test(MutableRef.get(scan.text))) return true
  MutableRef.set(scan.inFlow, false)
  MutableRef.set(scan.text, "")
  return false
}

function sourceHasMultipleTrailingBlanks(source: string): boolean {
  return O.exists(Str.match(/\n+$/)(source), (m) => m[0].length >= 3)
}

const PLAIN_UNSAFE_FIRST_CHARS = "?:-{}[],#&*!|>'\"%@`"

function isPlainSafe(s: string): boolean {
  if (Str.isEmpty(s)) return false
  if (/^[ \t]|[ \t]$/.test(s)) return false
  if (Str.includes(Str.slice(0, 1)(s))(PLAIN_UNSAFE_FIRST_CHARS)) return false
  const parsesAsKeyOrComment = /:(?: |$)/.test(s) || Str.includes(" #")(s)
  return !parsesAsKeyOrComment
}
