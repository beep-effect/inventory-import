/**
 * Applies documentation edits to syntax-tree positions, from the end of the source toward the beginning.
 * The existing declaration and the parts of its block outside the edit keep their source spelling.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Node, createWrappedNode, ts } from "ts-morph"

import { annotationLead, leadFindings } from "../Laws/DocAnnotationLeads.check.ts"
import { twinHasAdditionalWords } from "../Laws/DocCategories.check.ts"
import {
  blockLines,
  docWords,
  fenceStretches,
  readBlock,
  removeRefusedTags,
  rewriteCategories
} from "./DocBlock.rules.ts"
import type { DocApi, DocRange } from "./DocModel.schema.ts"
import { declarationDoc, isModuleBlock } from "./DocSource.rules.ts"

interface Edit {
  readonly start: number
  readonly end: number
  readonly text: string
}

// Locate declaration hosts once; an identifier can have exactly the range of its enclosing export specifier.
const hostsIn = (file: ts.SourceFile) => {
  const nodes = MutableHashMap.empty<string, ts.Node>()
  const visit = (node: ts.Node): void => {
    const key = `${node.getStart(file)}:${node.end}`
    if (!MutableHashMap.has(nodes, key)) MutableHashMap.set(nodes, key, node)
    ts.forEachChild(node, visit)
  }
  ts.forEachChild(file, visit)
  return ([start, end]: DocRange) => MutableHashMap.get(nodes, `${start}:${end}`)
}

const siteOf = (file: ts.SourceFile) => (node: ts.Node) => {
  const variables =
    ts.isVariableDeclaration(node) && ts.isVariableDeclarationList(node.parent) ? node.parent : undefined
  const exports = ts.isExportSpecifier(node) ? node.parent : undefined
  const parent = variables?.parent ?? exports?.parent ?? node
  const shared = (variables?.declarations.length ?? exports?.elements.length ?? 0) > 1
  const host = shared ? node : parent
  const at = host.getStart(file)
  const direct = declarationDoc(node)
  const doc = direct.pipe(
    O.orElse(() => declarationDoc(parent)),
    O.getOrUndefined
  )
  const own = doc !== undefined && (!shared || doc.end > parent.getStart(file))
  const start = own ? doc.pos : at
  const indent =
    /^[ \t]*/.exec(
      Str.slice(file.getLineStarts()[file.getLineAndCharacterOfPosition(start).line] ?? 0, start)(file.text)
    )?.[0] ?? ""
  return {
    raw: doc === undefined ? "" : Str.slice(doc.pos, doc.end)(file.text),
    start,
    end: own ? doc.end : at,
    indent,
    insert: !own
  }
}

interface Layout {
  readonly indent: string
  readonly nl: string
}

const block =
  ({ indent, nl }: Layout) =>
  (lines: ReadonlyArray<string>) =>
    A.join(
      ["/**", ...A.map(lines, (line) => `${indent} *${Str.isNonEmpty(line) ? ` ${line}` : ""}`), `${indent} */`],
      nl
    )

const withCategory =
  ({ indent, nl }: Layout) =>
  (role: string | null) =>
  (raw: string) => {
    if (Str.isEmpty(raw)) return role === null ? "" : `/** @category ${role} */`
    const edited = rewriteCategories(role)(raw)
    if (O.isSome(edited)) {
      return role === null && A.every(blockLines(edited.value), (line) => Str.isEmpty(Str.trim(line)))
        ? ""
        : edited.value
    }
    if (role === null) return raw
    const unclosed = A.findFirst(fenceStretches(raw), ([, end]) => end === raw.length)
    if (O.isSome(unclosed)) {
      const [start] = unclosed.value
      const before = Str.slice(0, start)(raw)
      const prefix = /[^\r\n]*$/.exec(before)?.[0] ?? ""
      const lineStart = start - prefix.length
      if (lineStart === 0) {
        const gap = before === "/**" ? " " : ""
        return `${before}${gap}@category ${role}${nl}${indent} * ${Str.slice(start)(raw)}`
      }
      return `${Str.slice(0, lineStart)(raw)}${indent} * @category ${role}${nl}${Str.slice(lineStart)(raw)}`
    }
    const lines = Str.split(raw, /\r?\n/)
    const closing = lines[lines.length - 1] ?? ""
    if (lines.length > 1 && /^\s*\*\/$/.test(closing)) {
      const gap = /^\s*\*\s*@/.test(lines[lines.length - 2] ?? "") ? [] : [`${indent} *`]
      return A.join([...A.dropRight(lines, 1), ...gap, `${indent} * @category ${role}`, closing], nl)
    }
    return block({ indent, nl })([...blockLines(raw), "", `@category ${role}`])
  }

const withLead =
  ({ indent, nl }: Layout) =>
  (lead: string) =>
  (raw: string) => {
    if (Str.isEmpty(raw)) return `/** ${lead} */`
    const old = readBlock(raw).description.lead
    const body = Str.slice(3, -2)(raw)
    const first = /[^\s*]/.exec(body)
    if (first === null) return `/** ${lead} */`
    // Skip only the structural star at the start of a physical line; bold headings belong to the body.
    const prefix = /^(?:[ \t]*\r?\n[ \t]*\* ?)*[ \t]*/.exec(body)?.[0] ?? ""
    const start = 3 + prefix.length
    if (old === null)
      return Str.slice(0, start)(raw) + lead + nl + indent + " *" + nl + indent + " * " + Str.slice(start)(raw)
    let last = start
    for (const [index, line] of Str.split(old, "\n").entries()) {
      if (index > 0) last += /^\r?\n[ \t]*\* ?/.exec(Str.slice(last)(raw))?.[0].length ?? 0
      const trimmed = Str.trim(line)
      const offset = O.getOrElse(Str.indexOf(trimmed, last)(raw), () => -1)
      if (offset >= 0) last = offset + trimmed.length
    }
    return Str.slice(0, start)(raw) + lead + Str.slice(last)(raw)
  }

// TypeScript's JSDoc lookup returns only the last block on a declaration.
const attachedDocs = (node: ts.Node): ReadonlyArray<ts.JSDoc> => {
  const wrapped = createWrappedNode(node)
  return Node.isJSDocable(wrapped) ? A.map(wrapped.getJsDocs(), ({ compilerNode }) => compilerNode) : []
}

const twinDocs = (node: ts.Node): ReadonlyArray<ts.JSDoc> =>
  A.reverse(
    A.filter(attachedDocs(node), (doc) => !A.some(doc.tags ?? [], (tag) => tag.tagName.text === "packageDocumentation"))
  )

const removeBlock =
  (parsed: ts.SourceFile) =>
  (doc: ts.JSDoc): Edit => {
    const { pos: start, end } = doc
    const lineStart = parsed.getLineStarts()[parsed.getLineAndCharacterOfPosition(start).line] ?? 0
    const after = /^[ \t]*\r?\n/.exec(Str.slice(end)(parsed.text))
    const wholeLine = after !== null && /^[ \t]*$/.test(Str.slice(lineStart, start)(parsed.text))
    return {
      start: wholeLine ? lineStart : start,
      end: wholeLine ? end + after[0].length : end,
      text: ""
    }
  }

const refusedTagEdits = (parsed: ts.SourceFile): Result.Result<ReadonlyArray<Edit>, string> => {
  const edits = A.empty<Edit>()
  let problem: string | undefined
  const visit = (node: ts.Node): void => {
    if (problem !== undefined) return
    for (const doc of attachedDocs(node)) {
      const raw = Str.slice(doc.pos, doc.end)(parsed.text)
      const removed = removeRefusedTags({ raw, doc, moduleHeader: isModuleBlock(doc) })
      if (Result.isFailure(removed)) {
        problem = removed.failure
        return
      }
      const text = removed.success
      if (text === raw) continue
      const empty = A.every(blockLines(text), (line) => Str.isEmpty(Str.trim(line)))
      const deletion = removeBlock(parsed)(doc)
      const separated =
        !/[\r\n]/.test(raw) &&
        (/[ \t]/.test(parsed.text[doc.pos - 1] ?? "") || /[ \t]/.test(parsed.text[doc.end] ?? ""))
      edits.push(
        empty && (deletion.start < doc.pos || deletion.end > doc.end || separated)
          ? deletion
          : { start: doc.pos, end: doc.end, text }
      )
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed)
  return problem === undefined ? Result.succeed(edits) : Result.fail(problem)
}

const refusedPlan = (source: string) => (message: string) => ({
  text: source,
  places: 0,
  leftTwins: [],
  removedTwins: 0,
  problem: O.some(message)
})

const fixTags = (parsed: ts.SourceFile) => {
  const source = parsed.text
  const refused = refusedPlan(source)
  const edits = refusedTagEdits(parsed)
  if (Result.isFailure(edits)) return refused(edits.failure)
  let text = source
  let before = source.length
  for (const { start, end, text: replacement } of A.sort(
    edits.success,
    Order.mapInput(Order.flip(Order.Number), (edit: Edit) => edit.start)
  )) {
    if (start < 0 || start >= end || end > before) return refused("JSDoc block edits overlap or leave the source")
    text = Str.slice(0, start)(text) + replacement + Str.slice(end)(text)
    before = start
  }
  if (A.isReadonlyArrayNonEmpty(edits.success)) {
    const repeated = refusedTagEdits(ts.createSourceFile(parsed.fileName, text, ts.ScriptTarget.Latest, true))
    if (Result.isFailure(repeated)) return refused(repeated.failure)
    if (A.isReadonlyArrayNonEmpty(repeated.success)) return refused("Refused tag removals would require another pass")
  }
  return { text, places: edits.success.length, leftTwins: [], removedTwins: 0, problem: O.none<string>() }
}

/**
 * The source, records and selected repair for one file.
 *
 * @category models
 */
export interface DocFixInput {
  readonly kind: "categories" | "leads" | "tags"
  readonly file: string
  readonly source: string
  readonly records: ReadonlyArray<DocApi>
}

/**
 * Plans the edits to one file and counts twin blocks with prose absent from the retained value block.
 *
 * @category getters
 */
export const fixSource = (input: DocFixInput) => {
  const { kind, file, source, records } = input
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  if (kind === "tags") return fixTags(parsed)
  const host = hostsIn(parsed)
  const nl = Str.includes("\r\n")(source) ? "\r\n" : "\n"
  const edits = A.empty<Edit>()
  const leftTwins: Array<{ readonly offset: number; readonly message: string }> = []
  let removedTwins = 0
  const refused = refusedPlan(source)
  for (const api of records) {
    if (api.scope === "Member") continue
    const node = O.getOrUndefined(host(api.source.range))
    if (node === undefined) return refused(`Cannot locate the declaration of ${api.apiFqn}`)
    const site = siteOf(parsed)(node)
    let next = site.raw
    if (kind === "categories") {
      for (const twin of api.twins) {
        if (!twin.hasBlock) continue
        const twinNode = O.getOrUndefined(host(twin.source.range))
        if (twinNode === undefined) return refused(`Cannot locate the ${twin.form} twin of ${api.apiFqn}`)
        const blocks = twinDocs(twinNode)
        if (A.isReadonlyArrayEmpty(blocks))
          return refused(`Cannot locate the block of the ${twin.form} twin of ${api.apiFqn}`)
        for (const block of blocks) {
          const raw = Str.slice(block.pos, block.end)(source)
          if (Str.isEmpty(next)) {
            const retained = O.exists(api.category, (facet) => facet.from === "Generated")
              ? raw
              : withCategory({ indent: site.indent, nl })(null)(raw)
            next = Str.isEmpty(retained) ? "/** */" : retained
          } else if (twinHasAdditionalWords({ twin: raw, value: next })) {
            leftTwins.push({
              offset: block.pos,
              message: `${api.apiFqn}: the ${twin.form} twin has words absent from the value's block. Move any useful extra wording into the value's JSDoc block, then remove the twin's block.`
            })
            continue
          }
          removedTwins++
          edits.push(removeBlock(parsed)(block))
        }
      }
      if (O.isSome(api.category) && api.category.value.from === "Generated") {
        next = withCategory({ indent: site.indent, nl })(api.category.value.role)(next)
      }
    } else if (A.isReadonlyArrayNonEmpty(leadFindings(api))) {
      const description = O.getOrUndefined(annotationLead(api))
      if (description !== undefined) {
        const lead = docWords(description)
        next = withLead({ indent: site.indent, nl })(lead)(next)
        const written = readBlock(next).description.lead
        if (Str.includes("*/")(lead) || written === null || docWords(written) !== lead)
          return refused(`The description of ${api.apiFqn} cannot be written verbatim as a JSDoc paragraph`)
      }
    }
    if (next !== site.raw)
      edits.push({ start: site.start, end: site.end, text: next + (site.insert ? nl + site.indent : "") })
  }
  let text = source
  for (const edit of A.sort(
    edits,
    Order.mapInput(Order.flip(Order.Number), (edit: Edit) => edit.start)
  ))
    text = Str.slice(0, edit.start)(text) + edit.text + Str.slice(edit.end)(text)
  return { text, places: edits.length, leftTwins, removedTwins, problem: O.none<string>() }
}
