/**
 * Applies only changes whose evidence lies inside a verified source comment.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"
import { ts } from "ts-morph"

import { DocCategory } from "@beep/doc-model/DocModel.schema"

import { RepoError } from "../../Cli.errors.ts"
import { docGotchas, readBlock } from "./DocBlock.rules.ts"

/**
 * A parser-confirmed source comment and its exact location in a file.
 *
 * @category models
 */
export interface LoopComment {
  readonly start: number
  readonly end: number
  readonly line: number
  readonly text: string
  readonly kind: "DocBlock" | "ProseComment"
  readonly code: string
  readonly fingerprint: string
}

/**
 * A confirmed finding joined with its source comment and the fixer's replacement for its evidence.
 *
 * @category models
 */
export interface ConfirmedCommentEdit {
  readonly line: number
  readonly text: string
  readonly kind: LoopComment["kind"]
  readonly evidence: string
  readonly replacement: string
  readonly requiresCategoryChange?: boolean
}

const lineEnding = /[\r\n\u2028\u2029]/
const protectedLine =
  /^\/\/\s*(?:\/|(?:hazard|decision|literal-case):|[@#]|(?:oxlint|eslint|biome|prettier|istanbul|c8|v8)[\s:-])/i
const gotchasLine = /\*\*Gotchas[^\r\n]*\*\*/i
const preservedSections = (text: string) => [
  // The next tag or closing delimiter contributes its line prefix to the range.
  // Compare the warning through its last content line, including all internal spacing.
  ...A.map(docGotchas(text), ({ start, end }) =>
    Str.replace(/(?:\r?\n[\t ]*\*?[\t ]*)+$/, "")(Str.slice(start, end)(text))
  ),
  ...A.filter(Str.split("\n")(text), (line) => /^\s*\*?\s*decision:/.test(line))
]

const compilerTags = (text: string) => {
  const parsed = ts.createSourceFile("documentation.ts", `${text}\nconst documented = 0`, ts.ScriptTarget.Latest)
  return A.flatMap(parsed.statements, (statement) =>
    A.getSomes(
      A.map(ts.getJSDocTags(statement), (tag) =>
        tag.tagName.text === "category" || tag.tagName.text === "see" || tag.tagName.text === "example"
          ? O.none()
          : O.some(tag.getText(parsed))
      )
    )
  )
}

interface CodeFrame {
  readonly children: ReadonlyArray<ts.Node>
  readonly index: number
  readonly parent: CodeFrame | undefined
}

const codeParts = (root: ts.Node): ReadonlyArray<string | number> => {
  const parts = Iterable.unfold<CodeFrame, ReadonlyArray<string | number>>(
    { children: [root], index: 0, parent: undefined },
    (frame) => {
      const node = frame.children[frame.index]
      if (node === undefined) return frame.parent === undefined ? O.none() : O.some([[-1], frame.parent])
      const sibling = { ...frame, index: frame.index + 1 }
      if (ts.isJSDoc(node)) return O.some([[], sibling])
      const start = ts.isToken(node) ? [node.kind, node.getText()] : [node.kind]
      return O.some([start, { children: node.getChildren(), index: 0, parent: sibling }])
    }
  )
  return A.fromIterable(Iterable.flatten(parts))
}

const contextOf = (input: { readonly source: ts.SourceFile; readonly start: number; readonly end: number }) => {
  const { source, start, end } = input
  const containing = A.findFirst(source.statements, (node) => node.getStart(source) <= start && end <= node.end)
  const previous = A.findLast(source.statements, (node) => node.end <= start)
  const inline = O.filter(previous, (node) => !lineEnding.test(Str.slice(node.end, start)(source.text)))
  const follows = A.findFirst(source.statements, (node) => end <= node.getStart(source))
  const statement = containing.pipe(
    O.orElse(() => inline),
    O.orElse(() => follows),
    O.orElse(() => previous),
    O.getOrElse((): ts.Node => source)
  )
  return {
    code: statement.getText(source),
    fingerprint: A.join(
      A.map(codeParts(statement), (part) => (P.isNumber(part) ? `N${part}:` : `S${part.length}:${part}`)),
      ""
    )
  }
}

/**
 * Reads only actual doc and line comments from TypeScript source, leaving tooling directives and hazards out.
 *
 * @category getters
 */
export const loopComments = (input: { readonly file: string; readonly source: string }) => {
  const { file, source } = input
  const parsed = parseSync(file, source)
  if (A.isReadonlyArrayNonEmpty(parsed.errors)) return O.none()
  const lines = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  return O.some(
    A.getSomes(
      A.map(parsed.comments, ({ start, end, type }) => {
        const text = Str.slice(start, end)(source)
        const place = { text, start, end, line: lines.getLineAndCharacterOfPosition(start).line + 1 }
        if (type === "Block" && Str.startsWith("/**")(text))
          return O.some<LoopComment>({ ...place, kind: "DocBlock", code: "", fingerprint: "" })
        if (type === "Line" && Str.isNonEmpty(Str.trim(Str.slice(2)(text))) && !protectedLine.test(text))
          return O.some<LoopComment>({ ...place, kind: "ProseComment", ...contextOf({ source: lines, start, end }) })
        return O.none()
      })
    )
  )
}

interface Stretch {
  readonly start: number
  readonly end: number
  readonly replacement: string
}

interface PriorStretch {
  readonly stretch: Stretch
  readonly earlier: PriorStretch | undefined
}

const priorStretches = (last: PriorStretch | undefined) =>
  Iterable.unfold(last, (next) => (next === undefined ? O.none() : O.some([next.stretch, next.earlier])))

const fromEnd = Order.mapInput(Order.flip(Order.Number), (edit: Stretch) => edit.start)

const spliced = (input: { readonly source: string; readonly stretches: ReadonlyArray<Stretch> }) =>
  A.reduce(
    A.sort(input.stretches, fromEnd),
    input.source,
    (source, { start, end, replacement }) => Str.slice(0, start)(source) + replacement + Str.slice(end)(source)
  )

// A prose comment's replacement: removed, or one `//` line that is not protected.
const validProse = (after: string): boolean =>
  Str.isEmpty(after) || (Str.startsWith("//")(after) && !lineEnding.test(after) && !protectedLine.test(after))

// A block comment removed whole: only when it holds no gotchas line, preserved section or compiler tag.
const removable = (text: string): boolean =>
  !gotchasLine.test(text) &&
  A.isReadonlyArrayEmpty(preservedSections(text)) &&
  A.isReadonlyArrayEmpty(compilerTags(text))

const sameTexts = A.makeEquivalence<string>((left, right) => left === right)

// Whether a text is one whole doc block, opened with `/**` and closed only at its end.
const isOneBlock = (after: string): boolean =>
  Str.startsWith("/**")(after) && O.getOrElse(Str.indexOf("*/", 2)(after), () => -1) === after.length - 2

// A block comment's replacement keeps its gotchas, preserved sections and compiler tags.
const keepsBlock = ({ after, text }: { readonly text: string; readonly after: string }): boolean =>
  isOneBlock(after) &&
  readBlock(after).description.gotchas === readBlock(text).description.gotchas &&
  sameTexts(preservedSections(text), preservedSections(after)) &&
  sameTexts(compilerTags(text), compilerTags(after))

const validComment = (input: { readonly comment: LoopComment; readonly after: string }) => {
  const { comment, after } = input
  if (comment.kind === "ProseComment") return validProse(after)
  if (Str.isEmpty(after)) return removable(comment.text)
  return keepsBlock({ text: comment.text, after })
}

const replacementText = (input: { readonly comment: LoopComment; readonly stretches: ReadonlyArray<Stretch> }) => {
  const edited = spliced({ source: input.comment.text, stretches: input.stretches })
  return input.comment.kind === "ProseComment" &&
    Str.startsWith("//")(edited) &&
    Str.isEmpty(Str.trim(Str.slice(2)(edited)))
    ? ""
    : edited
}

const resolvesCategory = (input: {
  readonly before: string
  readonly after: string
  readonly edits: ReadonlyArray<ConfirmedCommentEdit>
}): boolean => {
  if (!A.some(input.edits, (edit) => edit.requiresCategoryChange === true)) return true
  const category = readBlock(input.after).tags.category
  return DocCategory.is(category) && category !== readBlock(input.before).tags.category
}

const removal = (input: { readonly source: string; readonly comment: LoopComment }): Stretch => {
  const { source, comment } = input
  const prefix = Str.slice(0, comment.start)(source)
  const suffix = Str.slice(comment.end)(source)
  const left = O.getOrElse(Str.match(/[\t ]*$/)(prefix), () => [""])[0]
  const right = O.getOrElse(Str.match(/^[\t ]*(?:\r\n|[\r\n\u2028\u2029]|$)/)(suffix), () => [""])[0]
  const start = comment.start - left.length
  const alone = start === 0 || lineEnding.test(Str.slice(start - 1, start)(source))
  return { start, end: comment.end + (alone ? right.length : 0), replacement: "" }
}

/**
 * Validates the full batch before producing the replacement file text.
 *
 * **Details**
 *
 * Each anchor must occur once inside its confirmed comment. The output must preserve comment boundaries, protected
 * warnings, and the TypeScript syntax tree outside documentation.
 *
 * @category programs
 */
export const fixLoopComments = Effect.fn("Docs.fixLoopComments")(function* (input: {
  readonly file: string
  readonly source: string
  readonly edits: ReadonlyArray<ConfirmedCommentEdit>
}): Effect.fn.Return<string, RepoError> {
  const { file, source, edits } = input
  const refuse = (message: string) => RepoError.make({ path: file, message })
  const comments = loopComments({ file, source })
  if (O.isNone(comments)) return yield* refuse("Cannot read source comments in this file")
  const groups = A.groupBy(edits, (edit) => `${edit.line}:${edit.kind}:${edit.text}`)
  const replacements = yield* Effect.forEach(
    R.values(groups),
    Effect.fnUntraced(function* (group): Effect.fn.Return<Stretch, RepoError> {
      const target = group[0]
      const matches = A.filter(
        comments.value,
        (comment) => comment.line === target.line && comment.kind === target.kind && comment.text === target.text
      )
      if (matches.length !== 1) return yield* refuse(`Invalid or changed comment target at line ${target.line}`)
      const comment = matches[0]
      if (comment === undefined) return yield* refuse(`Missing comment target at line ${target.line}`)
      const stretches = yield* Effect.reduce(
        group,
        (): PriorStretch | undefined => undefined,
        Effect.fnUntraced(function* (
          prior,
          { evidence, replacement }
        ): Effect.fn.Return<PriorStretch | undefined, RepoError> {
          const at = Str.indexOf(evidence)(comment.text)
          if (Str.isEmpty(evidence) || O.isNone(at) || O.isSome(Str.indexOf(evidence, at.value + 1)(comment.text)))
            return yield* refuse(`Finding evidence at line ${target.line} does not identify one exact place`)
          const end = at.value + evidence.length
          if (Iterable.some(priorStretches(prior), (other) => at.value < other.end && end > other.start))
            return yield* refuse(`Finding evidence overlaps at line ${target.line}`)
          if (A.some(docGotchas(comment.text), (span) => at.value < span.end && end > span.start))
            return yield* refuse(`Finding evidence touches a protected warning at line ${target.line}`)
          if (replacement === evidence)
            return yield* refuse(`Replacement leaves the finding at line ${target.line} unchanged`)
          return { stretch: { start: at.value, end, replacement }, earlier: prior }
        })
      )
      const after = replacementText({ comment, stretches: A.fromIterable(priorStretches(stretches)) })
      if (!validComment({ comment, after }))
        return yield* refuse(`Replacement changes a protected warning or comment boundary at line ${target.line}`)
      if (!resolvesCategory({ before: comment.text, after, edits: group }))
        return yield* refuse(`Replacement leaves the category finding unresolved at line ${target.line}`)
      return Str.isEmpty(after)
        ? removal({ source, comment })
        : { start: comment.start, end: comment.end, replacement: after }
    }),
    { concurrency: 1 }
  )
  const next = spliced({ source, stretches: replacements })
  if (
    O.isNone(loopComments({ file, source: next })) ||
    !A.makeEquivalence<string | number>((left, right) => left === right)(
      codeParts(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)),
      codeParts(ts.createSourceFile(file, next, ts.ScriptTarget.Latest, true))
    )
  )
    return yield* refuse("Replacement changes the file's TypeScript syntax")
  return next
})
