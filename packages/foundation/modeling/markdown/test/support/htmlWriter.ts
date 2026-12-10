/**
 * Test-only HTML writer for CommonMark spec corpus assertions.
 *
 * **Details**
 *
 * The product ships no HTML — this exists solely so the CommonMark spec corpus
 * can be asserted by normalized-HTML equivalence, which is the same trick
 * mdast-util-from-markdown uses to prove itself.
 *
 * Every rendering rule here is a direct port of commonmark.js@0.31.2 `html`
 * and `renderer`, including the escaping (`escapeXml` from `common`) and the
 * URL normalization (`normalizeURI`, which delegates to `mdurl@2.0.0`'s
 * `encode`). Where this file departs from that source it says so and says why.
 * Do not "clean up" a rule here without checking it against the upstream file
 * — these rules decide all 652 corpus verdicts, and a tidier rule that
 * disagrees with commonmark.js is a bug.
 *
 * commonmark.js is BSD-2-Clause, Copyright (c) 2014-2020 John MacFarlane.
 * mdurl is MIT, Copyright (c) 2015 Vitaly Puzrin, Alex Kocharin.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type {
  Blockquote,
  Code,
  Definition,
  FlowContent,
  FootnoteDefinition,
  FootnoteReference,
  Heading,
  ImageReference,
  LinkReference,
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  Table,
  TableAlign,
  TableCell
} from "@beep/markdown/MarkdownNode"
import * as BStr from "@beep/utils/Str"

import type { DocumentChild } from "./tree.ts"
import { flowNodes } from "./tree.ts"

const reXmlSpecial = /[&<>"]/g

const XML_ESCAPES: Readonly<Record<string, string>> = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;"
})

const trimCodec = S.decodeResult(S.String.pipe(S.decodeTo(S.String, SchemaTransformation.trim())))
const lowerCodec = S.decodeResult(S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toLowerCase())))
const upperCodec = S.decodeResult(S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toUpperCase())))

/** Trim leading and trailing whitespace via schema transformation. */
export const decodeTrim = (value: string): string => Result.getOrThrow(trimCodec(value))

/** Lowercase a string via schema transformation. */
export const decodeLower = (value: string): string => Result.getOrThrow(lowerCodec(value))

const decodeUpper = (value: string): string => Result.getOrThrow(upperCodec(value))

const replaceUnsafeChar = (s: string): string => {
  const escaped = XML_ESCAPES[s]
  return P.isUndefined(escaped) ? s : escaped
}

/**
 * commonmark.js `common` `escapeXml`: the four XML specials, nothing
 * else. Notably it does NOT escape `'`.
 */
export const escapeXml = (s: string): string => BStr.replaceAllWith(s, reXmlSpecial, replaceUnsafeChar)

// Ported from mdurl@2.0.0 encode (MIT).
const ENCODE_DEFAULT_CHARS = ";/?:@&=+$,-_.!~*'()#"

const ASCII_ALPHANUMERIC = /^[0-9a-z]$/i

const encodeAsciiUnit = (args: { readonly ch: string; readonly code: number }): string =>
  ASCII_ALPHANUMERIC.test(args.ch) || Str.includes(args.ch)(ENCODE_DEFAULT_CHARS)
    ? args.ch
    : `%${pipe(args.code.toString(16), decodeUpper, Str.padStart(2, "0"))}`

const ASCII_ENCODING: Readonly<Record<string, string>> = Object.freeze(
  R.fromEntries(
    A.makeBy(128, (code) => {
      const ch = String.fromCharCode(code)
      return [ch, encodeAsciiUnit({ ch, code })] as const
    })
  )
)

const URI_TOKEN = /%[0-9a-f]{2}|[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]|[\s\S]/gi
const PERCENT_ESCAPE = /^%[0-9a-f]{2}$/i
const LONE_SURROGATE = /^[\ud800-\udfff]$/
const encodedReplacementChar = "%EF%BF%BD"

const encodeUriToken = (token: string): string => {
  if (PERCENT_ESCAPE.test(token)) return token
  if (LONE_SURROGATE.test(token)) return encodedReplacementChar
  const encoded = ASCII_ENCODING[token]
  return P.isUndefined(encoded) ? encodeURIComponent(token) : encoded
}

/**
 * commonmark.js `normalizeURI` — `mdurl.encode` with its default character
 * set, falling back to the input if it throws.
 */
export const normalizeUri = (uri: string): string =>
  Result.match(
    Result.try(() => BStr.replaceAllWith(uri, URI_TOKEN, encodeUriToken)),
    {
      onFailure: () => uri,
      onSuccess: (normalized) => `${normalized}`
    }
  )

const LABEL_WHITESPACE = /[ \t\r\n]+/g

/**
 * commonmark.js `inlines` `normalizeReference`, minus the bracket slice
 * (an mdast `identifier` carries no brackets).
 *
 * The `toLowerCase().toUpperCase()` pair is not redundant: it is commonmark's
 * Unicode case-folding trick, and it is why `ẞ` and `ß` match. Applying it to
 * both sides of the lookup means a tree whose identifiers were normalized
 * lowercase (mdast's convention) and one normalized uppercase both resolve.
 */
export const normalizeLabel = (label: string): string =>
  pipe(label, decodeTrim, Str.replace(LABEL_WHITESPACE, " "), decodeLower, decodeUpper)

const collectFirstByLabel = <N extends Definition | FootnoteDefinition>(args: {
  readonly root: Root
  readonly isKind: (node: FlowContent) => node is N
}): MutableHashMap.MutableHashMap<string, N> => {
  const definitions = MutableHashMap.empty<string, N>()
  for (const node of A.filter(flowNodes(args.root.children), args.isKind)) {
    const key = normalizeLabel(node.identifier)
    if (!MutableHashMap.has(definitions, key)) MutableHashMap.set(definitions, key, node)
  }
  return definitions
}

const isDefinition = (node: FlowContent): node is Definition => node.type === "definition"

const isFootnoteDefinition = (node: FlowContent): node is FootnoteDefinition => node.type === "footnoteDefinition"

// Ported from cmark-gfm 0.29.0.gfm.13 tagfilter (BSD-2-Clause).
const TAGFILTER_TAG_NAMES = [
  "title",
  "textarea",
  "style",
  "xmp",
  "iframe",
  "noembed",
  "noframes",
  "script",
  "plaintext"
] as const

const TAGFILTER_RE = new RegExp(`<(/?(?:${A.join(TAGFILTER_TAG_NAMES, "|")}))(?=[ \\t\\n\\v\\f\\r>]|/>)`, "gi")

/**
 * GFM's tagfilter extension: escapes the leading `<` of the nine disallowed
 * raw-HTML tag names (case-insensitively, opening or closing form), leaving
 * everything else — including the tag's own `>` — untouched. This is an
 * OUTPUT concern only: the parse tree keeps `Html` node values verbatim, and
 * this filter runs at render time when the `gfm` option is set.
 *
 * Ported from cmark-gfm's `tagfilter`.
 */
export const applyTagfilter = (value: string): string => Str.replace(TAGFILTER_RE, "&lt;$1")(value)

type Attr = readonly [name: string, value: string]

type WriterStep = (writer: HtmlWriter) => void

const skip: WriterStep = () => {}

const flowStep = Match.type<FlowContent>().pipe(
  Match.discriminatorsExhaustive("type")({
    paragraph:
      (node): WriterStep =>
      (writer) =>
        writer.paragraph({ node, tight: false }),
    heading:
      (node): WriterStep =>
      (writer) =>
        writer.heading(node),
    thematicBreak: (): WriterStep => (writer) => writer.thematicBreak(),
    blockquote:
      (node): WriterStep =>
      (writer) =>
        writer.blockquote(node),
    list:
      (node): WriterStep =>
      (writer) =>
        writer.list(node),
    code:
      (node): WriterStep =>
      (writer) =>
        writer.codeBlock(node),
    html:
      (node): WriterStep =>
      (writer) =>
        writer.htmlBlock(node.value),
    table:
      (node): WriterStep =>
      (writer) =>
        writer.table(node),
    definition: () => skip,
    footnoteDefinition: () => skip,
    mdxFlowExpression: () => skip,
    mdxJsxFlowElement: () => skip
  })
)

const phrasingStep = Match.type<PhrasingContent>().pipe(
  Match.discriminatorsExhaustive("type")({
    text:
      (node): WriterStep =>
      (writer) =>
        writer.out(node.value),
    break: (): WriterStep => (writer) => writer.lineBreak(),
    inlineCode:
      (node): WriterStep =>
      (writer) =>
        writer.inlineCode(node.value),
    html:
      (node): WriterStep =>
      (writer) =>
        writer.htmlInline(node.value),
    emphasis:
      (node): WriterStep =>
      (writer) =>
        writer.wrapped({ tagname: "em", children: node.children }),
    strong:
      (node): WriterStep =>
      (writer) =>
        writer.wrapped({ tagname: "strong", children: node.children }),
    delete:
      (node): WriterStep =>
      (writer) =>
        writer.wrapped({ tagname: "del", children: node.children }),
    link:
      (node): WriterStep =>
      (writer) =>
        writer.link({ url: node.url, title: node.title, children: node.children }),
    image:
      (node): WriterStep =>
      (writer) =>
        writer.image({ url: node.url, title: node.title, alt: P.isUndefined(node.alt) ? "" : node.alt }),
    linkReference:
      (node): WriterStep =>
      (writer) =>
        writer.linkReference(node),
    imageReference:
      (node): WriterStep =>
      (writer) =>
        writer.imageReference(node),
    footnoteReference:
      (node): WriterStep =>
      (writer) =>
        writer.footnoteReference(node),
    mdxJsxTextElement: () => skip,
    mdxTextExpression: () => skip
  })
)

const REFERENCE_SUFFIX: {
  readonly [K in LinkReference["referenceType"]]: (label: string) => string
} = {
  shortcut: () => "",
  collapsed: () => "[]",
  full: (label) => `[${label}]`
}

const isFlowContent = (child: DocumentChild): child is FlowContent =>
  child.type !== "frontmatter" && child.type !== "mdxjsEsm"

class HtmlWriter {
  private readonly _buffer = MutableRef.make("")
  private readonly _lastOut = MutableRef.make("\n")
  private readonly _disableTags = MutableRef.make(0)
  private readonly definitions: MutableHashMap.MutableHashMap<string, Definition>
  private readonly footnoteDefinitions: MutableHashMap.MutableHashMap<string, FootnoteDefinition>
  private readonly gfm: boolean
  private readonly footnoteIndex = MutableHashMap.empty<string, number>()
  private readonly footnoteRefCount = MutableHashMap.empty<string, number>()
  private readonly _footnoteOrder = MutableRef.make<ReadonlyArray<FootnoteDefinition>>([])
  private readonly _nextFootnoteIndex = MutableRef.make(1)

  constructor(root: Root, gfm: boolean) {
    this.definitions = collectFirstByLabel({ root, isKind: isDefinition })
    this.footnoteDefinitions = collectFirstByLabel({ root, isKind: isFootnoteDefinition })
    this.gfm = gfm
  }

  private get buffer(): string {
    return MutableRef.get(this._buffer)
  }

  private set buffer(value: string) {
    MutableRef.set(this._buffer, value)
  }

  private get lastOut(): string {
    return MutableRef.get(this._lastOut)
  }

  private set lastOut(value: string) {
    MutableRef.set(this._lastOut, value)
  }

  private get disableTags(): number {
    return MutableRef.get(this._disableTags)
  }

  private set disableTags(value: number) {
    MutableRef.set(this._disableTags, value)
  }

  private get footnoteOrder(): ReadonlyArray<FootnoteDefinition> {
    return MutableRef.get(this._footnoteOrder)
  }

  private get nextFootnoteIndex(): number {
    return MutableRef.get(this._nextFootnoteIndex)
  }

  private set nextFootnoteIndex(value: number) {
    MutableRef.set(this._nextFootnoteIndex, value)
  }

  private lit(s: string): void {
    this.buffer += s
    this.lastOut = s
  }

  out(s: string): void {
    this.lit(escapeXml(s))
  }

  private cr(): void {
    if (this.lastOut !== "\n") {
      this.lit("\n")
    }
  }

  private tag(args: {
    readonly name: string
    readonly attrs?: ReadonlyArray<Attr>
    readonly selfclosing?: boolean
  }): void {
    if (this.disableTags > 0) {
      return
    }
    this.buffer += `<${args.name}`
    if (P.isNotUndefined(args.attrs)) {
      for (const [attrName, attrValue] of args.attrs) {
        this.buffer += ` ${attrName}="${attrValue}"`
      }
    }
    if (args.selfclosing === true) {
      this.buffer += " /"
    }
    this.buffer += ">"
    this.lastOut = ">"
  }

  private raw(value: string): string {
    return this.gfm ? applyTagfilter(value) : value
  }

  render(root: Root): string {
    this.renderFlow(A.filter(root.children, isFlowContent))
    this.renderFootnoteSection()
    return this.buffer
  }

  private renderFlow(nodes: ReadonlyArray<FlowContent>): void {
    for (const node of nodes) flowStep(node)(this)
  }

  private renderPhrasing(nodes: ReadonlyArray<PhrasingContent>): void {
    for (const node of nodes) phrasingStep(node)(this)
  }

  paragraph(args: { readonly node: Paragraph; readonly tight: boolean }): void {
    if (args.tight) {
      this.renderPhrasing(args.node.children)
      return
    }
    this.cr()
    this.tag({ name: "p" })
    this.renderPhrasing(args.node.children)
    this.tag({ name: "/p" })
    this.cr()
  }

  heading(node: Heading): void {
    const tagname = `h${node.depth}`
    this.cr()
    this.tag({ name: tagname })
    this.renderPhrasing(node.children)
    this.tag({ name: `/${tagname}` })
    this.cr()
  }

  thematicBreak(): void {
    this.cr()
    this.tag({ name: "hr", selfclosing: true })
    this.cr()
  }

  htmlBlock(value: string): void {
    this.cr()
    this.lit(this.raw(value))
    this.cr()
  }

  blockquote(node: Blockquote): void {
    this.cr()
    this.tag({ name: "blockquote" })
    this.cr()
    this.renderFlow(node.children)
    this.cr()
    this.tag({ name: "/blockquote" })
    this.cr()
  }

  list(node: List): void {
    const tagname = node.ordered === true ? "ol" : "ul"
    const attrs: ReadonlyArray<Attr> =
      P.isNotUndefined(node.start) && node.start !== 1 ? [["start", String(node.start)]] : []
    const tight = node.spread !== true

    this.cr()
    this.tag({ name: tagname, attrs })
    this.cr()
    for (const item of node.children) {
      this.listItem({ node: item, tight })
    }
    this.cr()
    this.tag({ name: `/${tagname}` })
    this.cr()
  }

  private listItem(args: { readonly node: ListItem; readonly tight: boolean }): void {
    this.tag({ name: "li" })
    if (P.isNotUndefined(args.node.checked)) {
      this.lit(
        args.node.checked
          ? '<input type="checkbox" checked="" disabled="" /> '
          : '<input type="checkbox" disabled="" /> '
      )
    }
    for (const child of args.node.children) {
      if (child.type === "paragraph") {
        this.paragraph({ node: child, tight: args.tight })
      } else {
        this.renderFlow([child])
      }
    }
    this.tag({ name: "/li" })
    this.cr()
  }

  codeBlock(node: Code): void {
    const attrs: ReadonlyArray<Attr> =
      P.isNotUndefined(node.lang) && Str.isNonEmpty(node.lang) ? [["class", languageClass(escapeXml(node.lang))]] : []
    this.cr()
    this.tag({ name: "pre" })
    this.tag({ name: "code", attrs })
    this.out(node.value)
    this.tag({ name: "/code" })
    this.tag({ name: "/pre" })
    this.cr()
  }

  table(node: Table): void {
    this.cr()
    this.tag({ name: "table" })
    const align: ReadonlyArray<TableAlign | null> = P.isUndefined(node.align) ? [] : node.align
    const [header, ...body] = node.children
    if (P.isNotUndefined(header)) {
      this.cr()
      this.lit("<thead>")
      this.cr()
      this.tableRow({ row: header, isHeader: true, align })
      this.cr()
      this.lit("</thead>")
    }
    A.forEach(body, (row, rowIndex) => {
      this.cr()
      if (rowIndex === 0) {
        this.lit("<tbody>")
        this.cr()
      }
      this.tableRow({ row, isHeader: false, align })
    })
    if (A.isReadonlyArrayNonEmpty(body)) {
      this.cr()
      this.lit("</tbody>")
    }
    this.cr()
    this.tag({ name: "/table" })
    this.cr()
  }

  private tableRow(args: {
    readonly row: Table["children"][number]
    readonly isHeader: boolean
    readonly align: ReadonlyArray<TableAlign | null>
  }): void {
    this.tag({ name: "tr" })
    A.forEach(args.row.children, (cell, cellIndex) => {
      const cellAlign = args.align[cellIndex]
      this.tableCell({ node: cell, isHeader: args.isHeader, align: P.isUndefined(cellAlign) ? null : cellAlign })
    })
    this.cr()
    this.tag({ name: "/tr" })
  }

  private tableCell(args: {
    readonly node: TableCell
    readonly isHeader: boolean
    readonly align: TableAlign | null
  }): void {
    const attrs: ReadonlyArray<Attr> = P.isNull(args.align) ? [] : [["align", args.align]]
    this.cr()
    this.tag({ name: args.isHeader ? "th" : "td", attrs })
    this.renderPhrasing(args.node.children)
    this.tag({ name: args.isHeader ? "/th" : "/td" })
  }

  lineBreak(): void {
    this.tag({ name: "br", selfclosing: true })
    this.cr()
  }

  inlineCode(value: string): void {
    this.tag({ name: "code" })
    this.out(value)
    this.tag({ name: "/code" })
  }

  htmlInline(value: string): void {
    this.lit(this.raw(value))
  }

  wrapped(args: { readonly tagname: string; readonly children: ReadonlyArray<PhrasingContent> }): void {
    this.tag({ name: args.tagname })
    this.renderPhrasing(args.children)
    this.tag({ name: `/${args.tagname}` })
  }

  link(args: {
    readonly url: string
    readonly title: string | undefined
    readonly children: ReadonlyArray<PhrasingContent>
  }): void {
    const attrs: ReadonlyArray<Attr> = [["href", escapeXml(normalizeUri(args.url))], ...titleAttr(args.title)]
    this.tag({ name: "a", attrs })
    this.renderPhrasing(args.children)
    this.tag({ name: "/a" })
  }

  image(args: { readonly url: string; readonly title: string | undefined; readonly alt: string }): void {
    if (this.disableTags === 0) {
      this.lit(`<img src="${escapeXml(normalizeUri(args.url))}" alt="`)
    }
    this.disableTags += 1
    this.lit(escapeXml(args.alt))
    this.disableTags -= 1
    if (this.disableTags === 0) {
      if (P.isNotUndefined(args.title) && Str.isNonEmpty(args.title)) {
        this.lit(`" title="${escapeXml(args.title)}`)
      }
      this.lit('" />')
    }
  }

  linkReference(node: LinkReference): void {
    this.definitions.pipe(
      MutableHashMap.get(normalizeLabel(node.identifier)),
      O.match({
        onNone: () => {
          this.out("[")
          this.renderPhrasing(node.children)
          this.out("]")
          this.out(REFERENCE_SUFFIX[node.referenceType](P.isUndefined(node.label) ? node.identifier : node.label))
        },
        onSome: (definition) => this.link({ url: definition.url, title: definition.title, children: node.children })
      })
    )
  }

  imageReference(node: ImageReference): void {
    const alt = P.isUndefined(node.alt) ? "" : node.alt
    this.definitions.pipe(
      MutableHashMap.get(normalizeLabel(node.identifier)),
      O.match({
        onNone: () => {
          this.out(`![${alt}]`)
          this.out(REFERENCE_SUFFIX[node.referenceType](P.isUndefined(node.label) ? node.identifier : node.label))
        },
        onSome: (definition) => this.image({ url: definition.url, title: definition.title, alt })
      })
    )
  }

  footnoteReference(node: FootnoteReference): void {
    const key = normalizeLabel(node.identifier)
    this.footnoteDefinitions.pipe(
      MutableHashMap.get(key),
      O.match({
        onNone: () => this.out(`[^${P.isUndefined(node.label) ? node.identifier : node.label}]`),
        onSome: (definition) => this.resolvedFootnoteReference({ key, definition })
      })
    )
  }

  private footnoteNumber(args: { readonly key: string; readonly definition: FootnoteDefinition }): number {
    if (!MutableHashMap.has(this.footnoteIndex, args.key)) {
      const index = this.nextFootnoteIndex
      this.nextFootnoteIndex += 1
      MutableHashMap.set(this.footnoteIndex, args.key, index)
      MutableRef.update(this._footnoteOrder, A.append(args.definition))
      return index
    }
    return this.footnoteIndex.pipe(MutableHashMap.get(args.key), O.getOrThrow)
  }

  private resolvedFootnoteReference(args: { readonly key: string; readonly definition: FootnoteDefinition }): void {
    const index = this.footnoteNumber(args)
    const refIx = this.footnoteRefCount.pipe(
      MutableHashMap.get(args.key),
      O.match({
        onNone: () => 1,
        onSome: (count) => count + 1
      })
    )
    MutableHashMap.set(this.footnoteRefCount, args.key, refIx)

    const escId = escapeXml(normalizeUri(args.definition.identifier))
    this.lit(`<sup class="footnote-ref"><a href="#fn-${escId}" id="fnref-${escId}`)
    if (refIx > 1) {
      this.lit(`-${refIx}`)
    }
    this.lit(`" data-footnote-ref>${index}</a></sup>`)
  }

  private renderFootnoteSection(): void {
    if (A.isReadonlyArrayEmpty(this.footnoteOrder)) {
      return
    }
    this.cr()
    this.lit('<section class="footnotes" data-footnotes>')
    this.cr()
    this.lit("<ol>")
    this.cr()
    for (const definition of this.footnoteOrder) {
      this.footnoteDefinitionItem(definition)
    }
    this.lit("</ol>")
    this.cr()
    this.lit("</section>")
    this.cr()
  }

  private footnoteDefinitionItem(node: FootnoteDefinition): void {
    const escId = escapeXml(normalizeUri(node.identifier))
    this.cr()
    this.tag({ name: "li", attrs: [["id", `fn-${escId}`]] })
    this.cr()

    const backrefHtml = this.buildFootnoteBackref({ node, escId })
    const last = A.last(node.children)
    const backrefParagraph = O.filter(last, (child): child is Paragraph => child.type === "paragraph")
    O.match(backrefParagraph, {
      onNone: () => {
        this.renderFlow(node.children)
        this.lit(backrefHtml)
        this.cr()
      },
      onSome: (paragraph) => {
        this.renderFlow(A.dropRight(node.children, 1))
        this.footnoteParagraph({ node: paragraph, backrefHtml })
      }
    })

    this.tag({ name: "/li" })
    this.cr()
  }

  private footnoteParagraph(args: { readonly node: Paragraph; readonly backrefHtml: string }): void {
    this.cr()
    this.tag({ name: "p" })
    this.renderPhrasing(args.node.children)
    this.lit(" ")
    this.lit(args.backrefHtml)
    this.tag({ name: "/p" })
    this.cr()
  }

  /** Ported from cmark-gfm's `S_put_footnote_backref` (html). */
  private buildFootnoteBackref(args: { readonly node: FootnoteDefinition; readonly escId: string }): string {
    const key = normalizeLabel(args.node.identifier)
    const index = this.footnoteIndex.pipe(
      MutableHashMap.get(key),
      O.match({
        onNone: () => "undefined",
        onSome: (n) => String(n)
      })
    )
    const first = `<a href="#fnref-${args.escId}" class="footnote-backref" data-footnote-backref data-footnote-backref-idx="${index}" aria-label="Back to reference ${index}">↩</a>`
    const repeat = (useIndex: number): string =>
      ` <a href="#fnref-${args.escId}-${useIndex}" class="footnote-backref" data-footnote-backref data-footnote-backref-idx="${index}-${useIndex}" aria-label="Back to reference ${index}-${useIndex}">↩<sup class="footnote-ref">${useIndex}</sup></a>`
    return this.footnoteRefCount.pipe(
      MutableHashMap.get(key),
      O.match({
        onNone: () => first,
        onSome: (useCount) => (useCount < 2 ? first : first + A.join(A.map(A.range(2, useCount), repeat), ""))
      })
    )
  }
}

const LANGUAGE_PREFIX = /^language-/

const languageClass = (escapedLang: string): string =>
  LANGUAGE_PREFIX.test(escapedLang) ? escapedLang : `language-${escapedLang}`

const titleAttr = (title: string | undefined): ReadonlyArray<Attr> =>
  P.isNotUndefined(title) && Str.isNonEmpty(title) ? [["title", escapeXml(title)]] : []

/**
 * Renders a document to spec-conventional HTML, the form the CommonMark and
 * GFM conformance corpora expect. Compare results with {@link normalizeHtml},
 * never directly — the corpus's expected output differs from this writer's
 * in insignificant whitespace.
 *
 * Reference nodes are resolved here, against the {@link Definition} and
 * {@link FootnoteDefinition} nodes found anywhere in the tree, because the
 * parser emits them unresolved.
 *
 * `options.gfm` renders under the `gfm` dialect: it applies the tagfilter to
 * raw `Html` node values. It defaults to `false` (plain CommonMark rendering,
 * matching the `commonmark` dialect's conformance corpus) and is purely an
 * output-time decision — the parse tree is identical either way.
 */
export const renderHtml: {
  (root: Root, options?: { readonly gfm?: boolean }): string
  (options?: { readonly gfm?: boolean }): (root: Root) => string
} = dual(
  (args) => P.hasProperty(args[0], "type"),
  (root: Root, options?: { readonly gfm?: boolean }): string => new HtmlWriter(root, options?.gfm === true).render(root)
)
