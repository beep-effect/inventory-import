/**
 * Applies documentation edits to syntax-tree positions, from the end of the source toward the beginning.
 * The existing declaration and the parts of its block outside the edit keep their source spelling.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Node, createWrappedNode, ts } from "ts-morph"

import type { DocApi, DocRange } from "@beep/doc-model/DocModel.schema"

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
import { declarationDoc, isModuleBlock } from "./DocSource.rules.ts"

interface TwinNote {
  readonly offset: number
  readonly message: string
}

interface Edit {
  readonly start: number
  readonly end: number
  readonly text: string
}

function* nodesOf(root: ts.Node): Generator<ts.Node> {
  const pending = [root]
  while (A.isArrayNonEmpty(pending)) {
    const node = A.lastNonEmpty(pending)
    pending.pop()
    yield node
    const children = A.empty<ts.Node>()
    ts.forEachChild(node, (child) => {
      children.push(child)
    })
    for (const child of A.reverse(children)) pending.push(child)
  }
}

// An identifier can have exactly the range of its enclosing export specifier. Keep the first host.
const hostsIn = (file: ts.SourceFile) => {
  const nodes = Iterable.reduce(Iterable.drop(nodesOf(file), 1), HashMap.empty<string, ts.Node>(), (nodes, node) => {
    const key = `${node.getStart(file)}:${node.end}`
    return HashMap.has(nodes, key) ? nodes : HashMap.set(nodes, key, node)
  })
  return ([start, end]: DocRange) => HashMap.get(nodes, `${start}:${end}`)
}

// The statement a declaration sits in, and whether it shares that statement with others.
const statementOf = (node: ts.Node): { readonly parent: ts.Node; readonly shared: boolean } => {
  if (ts.isVariableDeclaration(node) && ts.isVariableDeclarationList(node.parent))
    return { parent: node.parent.parent, shared: node.parent.declarations.length > 1 }
  if (ts.isExportSpecifier(node)) return { parent: node.parent.parent, shared: node.parent.elements.length > 1 }
  return { parent: node, shared: false }
}

// The spaces and tabs before `start` on its line.
const indentAt = ({ file, start }: { readonly file: ts.SourceFile; readonly start: number }): string => {
  const lineStart = file.getLineStarts()[file.getLineAndCharacterOfPosition(start).line] ?? 0
  return /^[ \t]*/.exec(Str.slice(lineStart, start)(file.text))?.[0] ?? ""
}

const siteOf = (file: ts.SourceFile) => (node: ts.Node) => {
  const { parent, shared } = statementOf(node)
  const host = shared ? node : parent
  const at = host.getStart(file)
  const direct = declarationDoc(node)
  const doc = direct.pipe(
    O.orElse(() => declarationDoc(parent)),
    O.getOrUndefined
  )
  const own = doc !== undefined && (!shared || doc.end > parent.getStart(file))
  const start = own ? doc.pos : at
  const indent = indentAt({ file, start })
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

interface CategoryEdit extends Layout {
  readonly role: string
  readonly raw: string
}

// A block whose last fence never closes: the tag goes on the line before the fence opens.
const categoryBeforeOpenFence = ({ indent, nl, role, raw }: CategoryEdit): O.Option<string> =>
  O.map(
    A.findFirst(fenceStretches(raw), ([, end]) => end === raw.length),
    ([start]) => {
      const before = Str.slice(0, start)(raw)
      const prefix = /[^\r\n]*$/.exec(before)?.[0] ?? ""
      const lineStart = start - prefix.length
      if (lineStart !== 0)
        return `${Str.slice(0, lineStart)(raw)}${indent} * @category ${role}${nl}${Str.slice(lineStart)(raw)}`
      const gap = before === "/**" ? " " : ""
      return `${before}${gap}@category ${role}${nl}${indent} * ${Str.slice(start)(raw)}`
    }
  )

// A block closed on a line of its own: the tag goes last, after a blank line unless a tag is already last.
const categoryBeforeClose = ({ indent, nl, role, raw }: CategoryEdit): string => {
  const lines = Str.split(raw, /\r?\n/)
  const closing = lines[lines.length - 1] ?? ""
  if (lines.length <= 1 || !/^\s*\*\/$/.test(closing))
    return block({ indent, nl })([...blockLines(raw), "", `@category ${role}`])
  const gap = /^\s*\*\s*@/.test(lines[lines.length - 2] ?? "") ? [] : [`${indent} *`]
  return A.join([...A.dropRight(lines, 1), ...gap, `${indent} * @category ${role}`, closing], nl)
}

const withCategory =
  ({ indent, nl }: Layout) =>
  (role: string | null) =>
  (raw: string) => {
    if (Str.isEmpty(raw)) return role === null ? "" : `/** @category ${role} */`
    const edited = rewriteCategories(role)(raw)
    if (O.isSome(edited))
      return role === null && A.every(blockLines(edited.value), (line) => Str.isEmpty(Str.trim(line)))
        ? ""
        : edited.value
    if (role === null) return raw
    const edit = { indent, nl, role, raw }
    return O.getOrElse(categoryBeforeOpenFence(edit), () => categoryBeforeClose(edit))
  }

// Where the block's old lead ends: each of its lines found in turn after the line break and star before it.
const leadEnd = ({
  raw,
  old,
  start
}: {
  readonly raw: string
  readonly old: string
  readonly start: number
}): number => {
  let last = start
  for (const [index, line] of Str.split(old, "\n").entries()) {
    if (index > 0) last += /^\r?\n[ \t]*\* ?/.exec(Str.slice(last)(raw))?.[0].length ?? 0
    const trimmed = Str.trim(line)
    const offset = O.getOrElse(Str.indexOf(trimmed, last)(raw), () => -1)
    if (offset >= 0) last = offset + trimmed.length
  }
  return last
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
    return Str.slice(0, start)(raw) + lead + Str.slice(leadEnd({ raw, old, start }))(raw)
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

// Whether a space or tab sits just before or just after the block.
const spacedAround = ({ text, doc }: { readonly text: string; readonly doc: ts.JSDoc }): boolean =>
  /[ \t]/.test(text[doc.pos - 1] ?? "") || /[ \t]/.test(text[doc.end] ?? "")

// The edit that writes a block without its refused tags: the whole block and its line removed when nothing is left.
const tagEdit = (input: {
  readonly parsed: ts.SourceFile
  readonly doc: ts.JSDoc
  readonly raw: string
  readonly text: string
}): Edit => {
  const { parsed, doc, text } = input
  const empty = A.every(blockLines(text), (line) => Str.isEmpty(Str.trim(line)))
  const deletion = removeBlock(parsed)(doc)
  const spaced = spacedAround({ text: parsed.text, doc })
  const separated = !/[\r\n]/.test(input.raw) && spaced
  const widened = deletion.start < doc.pos || deletion.end > doc.end || separated
  return empty && widened ? deletion : { start: doc.pos, end: doc.end, text }
}

const refusedTagEdits = (parsed: ts.SourceFile): Result.Result<ReadonlyArray<Edit>, string> => {
  const checked = Iterable.map(Iterable.flatMap(nodesOf(parsed), attachedDocs), (doc) => {
    const raw = Str.slice(doc.pos, doc.end)(parsed.text)
    return Result.map(removeRefusedTags({ raw, doc, moduleHeader: isModuleBlock(doc) }), (text) =>
      text === raw ? O.none<Edit>() : O.some(tagEdit({ parsed, doc, raw, text }))
    )
  })
  return Result.all(Iterable.filter(checked, (edit) => Result.isFailure(edit) || O.isSome(edit.success))).pipe(
    Result.map(A.getSomes)
  )
}

const refusedPlan = (source: string) => (message: string) => ({
  text: source,
  places: 0,
  leftTwins: [],
  removedTwins: 0,
  problem: O.some(message)
})

// The source with the edits applied from its end, refused when two overlap or one leaves the source.
const appliedEdits = ({
  source,
  edits
}: {
  readonly source: string
  readonly edits: ReadonlyArray<Edit>
}): Result.Result<string, string> => {
  let text = source
  let before = source.length
  for (const { start, end, text: replacement } of A.sort(
    edits,
    Order.mapInput(Order.flip(Order.Number), (edit: Edit) => edit.start)
  )) {
    if (start < 0 || start >= end || end > before) return Result.fail("JSDoc block edits overlap or leave the source")
    text = Str.slice(0, start)(text) + replacement + Str.slice(end)(text)
    before = start
  }
  return Result.succeed(text)
}

const fixTags = (parsed: ts.SourceFile) => {
  const source = parsed.text
  const refused = refusedPlan(source)
  const edits = refusedTagEdits(parsed)
  if (Result.isFailure(edits)) return refused(edits.failure)
  const applied = appliedEdits({ source, edits: edits.success })
  if (Result.isFailure(applied)) return refused(applied.failure)
  const text = applied.success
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

const verifiedLead = ({
  apiFqn,
  description,
  replaceLead
}: {
  readonly apiFqn: string
  readonly description: string
  readonly replaceLead: (lead: string) => string
}): Result.Result<string, string> => {
  const lead = docWords(description)
  const next = replaceLead(lead)
  const written = readBlock(next).description.lead
  return Str.includes("*/")(lead) || written === null || docWords(written) !== lead
    ? Result.fail(`The description of ${apiFqn} cannot be written verbatim as a JSDoc paragraph`)
    : Result.succeed(next)
}

/**
 * Plans the edits to one file and counts twin blocks with prose absent from the retained value block.
 *
 * @category converting
 */
export const fixSource = (input: DocFixInput) => {
  const { kind, file, source, records } = input
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  if (kind === "tags") return fixTags(parsed)
  const host = hostsIn(parsed)
  const nl = Str.includes("\r\n")(source) ? "\r\n" : "\n"
  const refused = refusedPlan(source)
  const checked = Iterable.map(
    Iterable.filter(records, (api) => api.scope !== "Member"),
    (api) =>
      Result.gen(function* () {
        const node = O.getOrUndefined(host(api.source.range))
        if (node === undefined) return yield* Result.fail(`Cannot locate the declaration of ${api.apiFqn}`)
        const site = siteOf(parsed)(node)
        const { raw } = site
        const layout = { indent: site.indent, nl }
        const finish = (next: string) =>
          next === raw
            ? O.none<Edit>()
            : O.some({ start: site.start, end: site.end, text: next + (site.insert ? nl + site.indent : "") })
        if (kind === "leads") {
          const description = O.flatMap(
            O.liftPredicate(api, (one) => A.isReadonlyArrayNonEmpty(leadFindings(one))),
            annotationLead
          )
          if (O.isNone(description)) return { edit: O.none<Edit>(), twins: [] }
          const next = yield* verifiedLead({
            apiFqn: api.apiFqn,
            description: description.value,
            replaceLead: (lead) => withLead(layout)(lead)(raw)
          })
          return { edit: finish(next), twins: [] }
        }
        const blocksByTwin = yield* Result.all(
          Iterable.map(
            Iterable.filter(api.twins, (twin) => twin.hasBlock),
            (twin) => {
              const twinNode = O.getOrUndefined(host(twin.source.range))
              if (twinNode === undefined) return Result.fail(`Cannot locate the ${twin.form} twin of ${api.apiFqn}`)
              const blocks = twinDocs(twinNode)
              if (A.isReadonlyArrayEmpty(blocks))
                return Result.fail(`Cannot locate the block of the ${twin.form} twin of ${api.apiFqn}`)
              return Result.succeed(A.map(blocks, (block) => ({ block, form: twin.form })))
            }
          )
        )
        const [retained, twins] = A.mapAccum(
          A.flatten(blocksByTwin),
          raw,
          (next, { block, form }): readonly [string, Result.Result<Edit, TwinNote>] => {
            const twin = Str.slice(block.pos, block.end)(source)
            if (Str.isEmpty(next)) {
              const retained = O.exists(api.category, (facet) => facet.from === "Generated")
                ? twin
                : withCategory(layout)(null)(twin)
              return [Str.isEmpty(retained) ? "/** */" : retained, Result.succeed(removeBlock(parsed)(block))]
            }
            if (twinHasAdditionalWords({ twin, value: next })) {
              return [
                next,
                Result.fail({
                  offset: block.pos,
                  message: `${api.apiFqn}: the ${form} twin has words absent from the value's block. Move any useful extra wording into the value's JSDoc block, then remove the twin's block.`
                })
              ]
            }
            return [next, Result.succeed(removeBlock(parsed)(block))]
          }
        )
        const generated = O.filter(api.category, (facet) => facet.from === "Generated")
        const next = O.match(generated, {
          onNone: () => retained,
          onSome: (facet) => withCategory(layout)(facet.role)(retained)
        })
        return { edit: finish(next), twins }
      })
  )
  const plans = Result.all(
    Iterable.filter(
      checked,
      (plan) => Result.isFailure(plan) || O.isSome(plan.success.edit) || A.isReadonlyArrayNonEmpty(plan.success.twins)
    )
  )
  if (Result.isFailure(plans)) return refused(plans.failure)
  const edits = A.flatMap(plans.success, ({ edit, twins }) => A.appendAll(A.getSuccesses(twins), O.toArray(edit)))
  const leftTwins = A.flatMap(plans.success, ({ twins }) => A.getFailures(twins))
  const removedTwins = edits.length - A.countBy(plans.success, ({ edit }) => O.isSome(edit))
  let text = source
  for (const edit of A.sort(
    edits,
    Order.mapInput(Order.flip(Order.Number), (edit: Edit) => edit.start)
  ))
    text = Str.slice(0, edit.start)(text) + edit.text + Str.slice(edit.end)(text)
  return { text, places: edits.length, leftTwins, removedTwins, problem: O.none<string>() }
}

interface CompanionSite {
  readonly id: string
  readonly range: DocRange
  readonly expected: ReadonlyArray<string>
  readonly missing: ReadonlyArray<string>
}

const single = <T>(values: ReadonlyArray<T>) => (values.length === 1 ? A.head(values) : O.none<T>())

const examplesOf = (terms: ReadonlyArray<string>) =>
  A.join(
    A.map(A.take(terms, 2), (term) => "`" + term + "`"),
    " and "
  )

const tagOf = (node: ts.InterfaceDeclaration): O.Option<string> => {
  const tag = A.findFirst(
    A.fromIterable(node.members),
    (member) => ts.isPropertySignature(member) && ts.isIdentifier(member.name) && member.name.text === "type"
  )
  if (O.isNone(tag) || !ts.isPropertySignature(tag.value)) return O.none()
  const type = tag.value.type
  if (type === undefined || !ts.isLiteralTypeNode(type)) return O.none()
  const literal = type.literal
  return ts.isStringLiteral(literal) && /^[a-zA-Z0-9_-]+$/.test(literal.text) ? O.some(literal.text) : O.none()
}

const recordPurpose = (node: ts.InterfaceDeclaration): O.Option<string> => {
  const fields = A.flatMap(A.fromIterable(node.members), (member) =>
    ts.isPropertySignature(member) && ts.isIdentifier(member.name) ? [member.name.text] : []
  )
  if (A.isReadonlyArrayEmpty(fields)) return O.none()
  const names = examplesOf(fields)
  const tag = tagOf(node)
  if (O.isSome(tag)) {
    const label = "`" + tag.value + "`"
    const details = A.filter(fields, (field) => field !== "type")
    return O.some(
      "the " + label + (A.isReadonlyArrayEmpty(details) ? " type tag" : " record with " + examplesOf(details))
    )
  }
  return O.some(
    fields.length > 2 ? "fields such as " + names : "the " + names + (fields.length === 1 ? " field" : " fields")
  )
}

const aliasPurpose = (input: { readonly type: ts.TypeNode; readonly name: string }): O.Option<string> => {
  const { type, name } = input
  const value = type.getText()
  if (value === "string" || value === "number") {
    const subject = Str.toLowerCase(Str.replace(/([a-z0-9])([A-Z])/g, "$1 $2")(name))
    return O.some("the " + subject + " supplied as a " + value)
  }
  if (
    /^(?:"[A-Za-z0-9_-]+"|[A-Za-z_$][\w$]*\.Encoded|readonly \[string, (?:string|\.\.\.ReadonlyArray<string>)\])$/.test(
      value
    )
  )
    return O.some("the `" + value + "` input for " + name)
  return O.none()
}

// Copy only names and simple type syntax. A computed property or prose in a literal is not link text.
const encodedPurpose = (input: {
  readonly node: ts.Node
  readonly name: string
  readonly toInput: boolean
}): O.Option<string> => {
  const { node, name, toInput } = input
  const purpose = (what: string) => (toInput ? what : "the schema that checks " + what)
  if (ts.isInterfaceDeclaration(node)) return O.map(recordPurpose(node), purpose)
  if (!ts.isTypeAliasDeclaration(node)) return O.none()
  const type = node.type
  if (ts.isUnionTypeNode(type)) {
    const cases = A.map(A.fromIterable(type.types), (part) => part.getText())
    if (!A.every(cases, (part) => /^(?:"[A-Za-z0-9_-]+"|[A-Za-z_$][\w$]*(?:\.[\w$]+)*)$/.test(part))) return O.none()
    const names = examplesOf(cases)
    return O.some(
      (toInput ? "the input alternatives" : "the schema that distinguishes the cases") +
        (cases.length === 2 ? " " : " including ") +
        names
    )
  }
  return O.map(aliasPurpose({ type, name }), purpose)
}

const companionEdit = (input: {
  readonly source: string
  readonly start: number
  readonly end: number
  readonly to: string
  readonly purpose: string
  readonly nl: string
}): O.Option<Edit> => {
  const { start, end, source, to, purpose, nl } = input
  const raw = Str.slice(start, end)(source)
  const category = /^([ \t]*\* )@category [a-zA-Z-]+\r?$/m.exec(raw)
  if (
    category === null ||
    A.some(fenceStretches(raw), ([left, right]) => left <= category.index && category.index < right) ||
    !Str.startsWith("/**")(raw) ||
    !Str.endsWith("*/")(raw) ||
    Str.includes("@see {@link " + to + "}")(raw)
  )
    return O.none()
  const line = (category[1] ?? "") + "@see {@link " + to + "} for " + purpose
  return O.some({ start, end, text: Str.slice(0, category.index)(raw) + line + nl + Str.slice(category.index)(raw) })
}

const expectsOnly = (api: CompanionSite) => (id: string) => api.expected.length === 1 && api.expected[0] === id

const reciprocal = (sites: ReadonlyArray<CompanionSite>) => {
  const byId = A.groupBy(sites, (api) => api.id)
  const unique = (id: string) => single(byId[id] ?? [])
  return (api: CompanionSite): O.Option<CompanionSite> => {
    if (O.isNone(unique(api.id))) return O.none()
    return single(api.missing).pipe(
      O.filter(expectsOnly(api)),
      O.flatMap(unique),
      O.filter((other) => expectsOnly(other)(api.id))
    )
  }
}

interface CompanionInput {
  readonly source: string
  readonly file: string
  readonly moduleName: string
  readonly exports: ReadonlyArray<CompanionSite>
  readonly blocks: ReadonlyArray<{ readonly start: number; readonly end: number; readonly ids: ReadonlyArray<string> }>
}

const encodedName = (pair: { readonly from: string; readonly to: string }) => {
  const { from, to } = pair
  const toInput = to === from + ".Encoded"
  if (!toInput && from !== to + ".Encoded") return O.none()
  const name = toInput ? from : to
  return /^[A-Za-z_$][\w$]*$/.test(name) ? O.some({ name, to, toInput }) : O.none()
}

const pairOf = (input: CompanionInput) => {
  const { moduleName } = input
  const targetOf = reciprocal(input.exports)
  const prefix = moduleName + "."
  const local = (id: string) => {
    const qualified = Str.replace(/^[^:]+:[^:]+:/, "")(id)
    return Str.startsWith(prefix)(qualified) ? Str.slice(prefix.length)(qualified) : ""
  }
  return (api: CompanionSite) => {
    const target = targetOf(api)
    if (O.isNone(target)) return O.none()
    const to = local(target.value.id)
    if (A.countBy(input.exports, (other) => local(other.id) === to) !== 1) return O.none()
    return O.map(encodedName({ from: local(api.id), to }), (pair) => ({
      ...pair,
      range: pair.toInput ? target.value.range : api.range
    }))
  }
}

const companionFor = (input: CompanionInput) => {
  const { file, blocks, source } = input
  const host = hostsIn(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true))
  const pair = pairOf(input)
  const nl = Str.includes("\r\n")(source) ? "\r\n" : "\n"
  return (api: CompanionSite): O.Option<Edit> => {
    const target = pair(api)
    if (O.isNone(target)) return O.none()
    const site = single(A.filter(blocks, (block) => A.contains(block.ids, api.id)))
    if (O.isNone(site) || site.value.ids.length !== 1) return O.none()
    const { name, to, toInput, range } = target.value
    const encoded = host(range)
    if (O.isNone(encoded)) return O.none()
    const purpose = encodedPurpose({ node: encoded.value, name, toInput })
    if (O.isNone(purpose)) return O.none()
    return companionEdit({ ...site.value, source, to, purpose: purpose.value, nl })
  }
}

/**
 * Add purpose-bearing tags only for a unique reciprocal schema pair in the same module.
 * A shared block or an unfamiliar encoded shape stays available for manual editing.
 *
 * @category converting
 */
export const fixCompanions = (input: CompanionInput) => {
  const edits = A.getSomes(A.map(input.exports, companionFor(input)))
  return Result.map(appliedEdits({ source: input.source, edits }), (text) => ({ text, places: edits.length }))
}
