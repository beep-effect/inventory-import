/**
 * The corpus reader's pure rules: which paths are documents, a document's frontmatter read by the YAML parser (not the
 * line reader `Frontmatter` of `Text.schema.ts`), its body's links resolved against the file that holds them, and the
 * documents made one graph.
 *
 * **Details**
 *
 * The one thing not to break: nothing here reads the disk. A document is made from its path, its text and the paths
 * git holds, so a test hands each rule a text and the answer is the same on every machine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { YAMLMap } from "yaml"
import { LineCounter, isAlias, isMap, isScalar, isSeq, parseDocument } from "yaml"

import {
  Body,
  BodyLink,
  CorpusFolder,
  Document,
  DocumentGraph,
  Edge,
  Frontmatter,
  KnownPaths,
  LinkTarget,
  UnreadDocument
} from "./Corpus.schema.ts"
import { fieldEdges } from "./FieldLinks.rules.ts"
import { readBody } from "./Markdown.rules.ts"
import { planSteps } from "./PlanChanges.check.ts"

/**
 * The folder of the corpus a path is a document of: a Markdown file under `docs/`, `goals/`, `explorations/` or the
 * root `decisions/`. None for any other path.
 *
 * @category getters
 */
export const corpusFolderOf = (path: string): O.Option<CorpusFolder> =>
  Str.endsWith(".md")(path)
    ? O.flatMap(A.head(Str.split("/")(path)), (first) => CorpusFolder.decodeUnknownOption(first))
    : O.none()

/**
 * The paths a link may name, from every file git holds: each file, each folder above one, and the documents.
 *
 * @category constructors
 */
export const knownOf = (files: ReadonlyArray<string>): KnownPaths => {
  const folders = A.flatMap(files, (file) => {
    const segments = A.dropRight(Str.split("/")(file), 1)
    return A.map(segments, (_, index) => A.join(A.take(segments, index + 1), "/"))
  })
  return KnownPaths.make({
    files: HashSet.fromIterable(A.appendAll(files, folders)),
    documents: HashSet.fromIterable(A.filter(files, (file) => O.isSome(corpusFolderOf(file))))
  })
}

/** Whether a line is a frontmatter fence: `---`, white space after it allowed. */
const isFence = (line: string): boolean => /^---[ \t]*$/.test(line)

/** A byte-order mark that may open a file. */
const byteOrderMark = String.fromCharCode(0xfeff)

/** The frontmatter block a file opens with: none, one never closed, or one closed at a line index. */
type Block = Data.TaggedEnum<{
  readonly None: {}
  readonly Unclosed: {}
  readonly Closed: { readonly closing: number }
}>
const Block = Data.taggedEnum<Block>()

/** The frontmatter block a file opens with, and the line index of its closing fence when it has one. */
const blockOf = (lines: ReadonlyArray<string>): Block =>
  O.exists(A.head(lines), (first) => isFence(Str.startsWith(byteOrderMark)(first) ? Str.slice(1)(first) : first))
    ? O.match(A.findFirstIndex(A.drop(lines, 1), isFence), {
        onNone: () => Block.Unclosed(),
        onSome: (index) => Block.Closed({ closing: index + 1 })
      })
    : Block.None()

/** The lines of a text. */
const linesOf = (text: string): ReadonlyArray<string> => Str.split(/\r?\n/)(text)

/**
 * A document's body: the text after the closing fence of its frontmatter, or the whole text when it has no closed
 * block.
 *
 * @category getters
 */
export const bodyOf = (text: string): Body => {
  const lines = linesOf(text)
  const whole = (): Body => Body.make({ first: 1, text })
  return Block.$match(blockOf(lines), {
    None: whole,
    Unclosed: whole,
    Closed: ({ closing }) => Body.make({ first: closing + 2, text: A.join(A.drop(lines, closing + 1), "\n") })
  })
}

/** What a YAML document that is no mapping holds, at the line its content starts on (the opening fence's next). */
const holdsOf = (input: { readonly contents: unknown; readonly line: number }): Frontmatter =>
  isSeq(input.contents)
    ? Frontmatter.cases.NotMapping.make({ line: input.line, holds: "List" })
    : isScalar(input.contents) || isAlias(input.contents)
      ? Frontmatter.cases.NotMapping.make({ line: input.line, holds: "Scalar" })
      : Frontmatter.cases.NotMapping.make({ line: input.line, holds: "Empty" })

/** What the parser said when it could not turn a block into values: its message, or a sentence of ours. */
const thrownSaid = (cause: unknown): string =>
  P.hasProperty(cause, "message") && P.isString(cause.message) && /\S/.test(cause.message)
    ? cause.message
    : "the YAML parser could not turn the block into values"

/**
 * The fields of a mapping as the parser gives them, decoded as a record: the parser's reason when it cannot give them
 * (too many aliases, say), none when they are no record.
 */
const fieldsOf = (toJs: () => unknown): Result.Result<O.Option<{ readonly [key: string]: unknown }>, string> =>
  pipe(
    Result.try({ try: toJs, catch: thrownSaid }),
    Result.map((value) => S.decodeUnknownOption(S.Record(S.String, S.Unknown))(value))
  )

/** What a scalar key's value is, said, in the order the kinds are tried. */
const scalarKinds: ReadonlyArray<readonly [P.Predicate<unknown>, string]> = [
  [P.isNullish, "nothing"],
  [P.isNumber, "a number"],
  [P.isBoolean, "true or false"]
]

/** What a key that is no scalar is, said, in the order the kinds are tried. */
const nodeKinds: ReadonlyArray<readonly [P.Predicate<unknown>, string]> = [
  [isAlias, "an alias"],
  [isSeq, "a list"],
  [isMap, "a mapping"]
]

const saidBy =
  (kinds: ReadonlyArray<readonly [P.Predicate<unknown>, string]>) =>
  (value: unknown): O.Option<string> =>
    O.map(
      A.findFirst(kinds, ([is]) => is(value)),
      ([, said]) => said
    )

/** What a key that is not text is, said. */
const keySaid = (key: unknown): string =>
  isScalar(key)
    ? O.getOrElse(saidBy(scalarKinds)(key.value), () => "a value that is not text")
    : O.getOrElse(saidBy(nodeKinds)(key), () => "nothing")

/** The first offset of a YAML node, when the parser gave it one. */
const startOf = (node: unknown): O.Option<number> =>
  isScalar(node) || isAlias(node) || isSeq(node) || isMap(node)
    ? O.flatMap(O.fromNullishOr(node.range), (range) => A.head(range))
    : O.none()

/**
 * A document's frontmatter as the YAML parser reads it: absent when the file does not open with `---`, unparsed when
 * the block is never closed, has a fence with white space after its `---` (OKF 0.3 asks for exactly `---`), is no YAML,
 * or has a key that is not text (the line and the reason), a block that is no
 * mapping (at the line its content starts on), or the mapping with the line of each top-level key. Each line is the
 * file's, counted from 1.
 *
 * @category constructors
 */
export const frontmatterOf = (
  input: string | { readonly text: string; readonly inspectMapping: (mapping: YAMLMap) => void }
): Frontmatter => {
  const lines = linesOf(P.isString(input) ? input : input.text)
  return Block.$match(blockOf(lines), {
    None: () => Frontmatter.cases.Absent.make({}),
    Unclosed: () =>
      Frontmatter.cases.Unparsed.make({ line: 1, reason: "the block opened on this line is never closed by ---" }),
    Closed: ({ closing }) => {
      // OKF 0.3 (§4) asks for a fence that is exactly `---`: one with white space after it opens no frontmatter there.
      const loose = A.findFirst([0, closing], (index) =>
        O.exists(A.get(lines, index), (line) => !/^(\uFEFF)?---$/.test(line))
      )
      if (O.isSome(loose))
        return Frontmatter.cases.Unparsed.make({
          line: loose.value + 1,
          reason: "the --- on this line has white space after it, and a frontmatter fence is a line that is exactly ---"
        })
      const counter = new LineCounter()
      const source = A.join(A.take(A.drop(lines, 1), closing - 1), "\n")
      const parsed = parseDocument(source, { lineCounter: counter, prettyErrors: false, uniqueKeys: true })
      // A line of the block, counted from 1, is the file's line after the opening fence.
      const lineAt = (offset: number): number => counter.linePos(offset).line + 1
      // The line a node starts on; the opening fence's next when the parser gave it none.
      const lineOf = (node: unknown): number => O.match(startOf(node), { onNone: () => 2, onSome: lineAt })
      return O.match(A.head(parsed.errors), {
        onSome: (error) =>
          Frontmatter.cases.Unparsed.make({ line: lineAt(A.headNonEmpty(error.pos)), reason: error.message }),
        onNone: () => {
          const contents = parsed.contents
          if (!isMap(contents)) return holdsOf({ contents, line: lineOf(contents) })
          // A key that is not text has no name a field could have: JavaScript would turn it into one unasked.
          const untexted = A.findFirst(contents.items, (pair) => !(isScalar(pair.key) && P.isString(pair.key.value)))
          if (O.isSome(untexted))
            return Frontmatter.cases.Unparsed.make({
              line: O.match(startOf(untexted.value.key), {
                onNone: () => lineOf(untexted.value.value),
                onSome: lineAt
              }),
              reason: `the key on this line is ${keySaid(untexted.value.key)}, not text`
            })
          if (!P.isString(input)) input.inspectMapping(contents)
          const keys = A.filterMap(contents.items, (pair) =>
            isScalar(pair.key) && P.isString(pair.key.value)
              ? Result.succeed([pair.key.value, lineOf(pair.key)] as const)
              : Result.failVoid
          )
          const itemLines = A.filterMap(contents.items, (pair) =>
            isScalar(pair.key) && P.isString(pair.key.value) && isSeq(pair.value)
              ? Result.succeed([
                  pair.key.value,
                  A.map(pair.value.items, (item) =>
                    O.match(startOf(item), { onNone: () => lineOf(pair.key), onSome: lineAt })
                  )
                ] as const)
              : Result.failVoid
          )
          return Result.match(
            fieldsOf(() => parsed.toJS()),
            {
              // A mapping the parser read and then could not give values for: its reason, at the block's start.
              onFailure: (reason) => Frontmatter.cases.Unparsed.make({ line: lineOf(contents), reason }),
              onSuccess: O.match({
                onNone: () => holdsOf({ contents, line: lineOf(contents) }),
                onSome: (fields) =>
                  Frontmatter.cases.Mapping.make({
                    fields,
                    keys: R.fromEntries(keys),
                    itemLines: R.fromEntries(itemLines)
                  })
              })
            }
          )
        }
      })
    }
  })
}

/** Whether a value is text with something in it besides white space: a type named in words. */
const isWords = (value: unknown): value is string => P.isString(value) && /\S/.test(value)

/**
 * A document's `type`: the value of its frontmatter's `type` when the frontmatter is a mapping and the value is text
 * with words in it. An empty `type`, or one that is not text, names none.
 *
 * @category getters
 */
export const typeOf = (frontmatter: Frontmatter): O.Option<string> =>
  Frontmatter.match(frontmatter, {
    Absent: () => O.none(),
    Mapping: ({ fields }) => O.filter(R.get(fields, "type"), isWords),
    NotMapping: () => O.none(),
    Unparsed: () => O.none()
  })

/** A path with its `.` and `..` segments resolved; none when it climbs above the root. */
const normalized = (path: string): O.Option<string> =>
  O.map(
    A.reduce(
      Str.split("/")(path),
      O.some(A.empty<string>()),
      (kept: O.Option<ReadonlyArray<string>>, segment: string): O.Option<ReadonlyArray<string>> =>
        O.flatMap(kept, (segments) =>
          Str.isEmpty(segment) || segment === "."
            ? O.some(segments)
            : segment === ".."
              ? A.isReadonlyArrayNonEmpty(segments)
                ? O.some(A.dropRight(segments, 1))
                : O.none()
              : O.some(A.append(segments, segment))
        )
    ),
    A.join("/")
  )

/** A destination's path and its anchor: what comes before the `#` (and before a `?`), and what comes after it. */
const partsOf = (destination: string): { readonly path: string; readonly anchor: O.Option<string> } => {
  const hash = Str.indexOf("#")(destination)
  const before = O.isSome(hash) ? Str.slice(0, hash.value)(destination) : destination
  const query = Str.indexOf("?")(before)
  const path = O.isSome(query) ? Str.slice(0, query.value)(before) : before
  const decoded = S.decodeOption(S.StringFromUriComponent)(path)
  return {
    path: O.isSome(decoded) ? decoded.value : path,
    anchor: O.isSome(hash) ? O.liftPredicate(Str.slice(hash.value + 1)(destination), Str.isNonEmpty) : O.none()
  }
}

/**
 * What a link's destination points at, resolved against the document that writes it: an address with a scheme, or one
 * from `//` (a host, its scheme the page's), is outside the repository; a path from the root (`/`) or from the document's folder is a document of the corpus, another
 * file or folder git holds, or missing. A destination of an anchor alone points at its own document.
 *
 * @category getters
 */
export const targetOf = (input: {
  readonly from: string
  readonly destination: string
  readonly known: KnownPaths
}): LinkTarget => {
  const { from, destination, known } = input
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(destination) || Str.startsWith("//")(destination))
    return LinkTarget.cases.External.make({ url: destination })
  const { path, anchor } = partsOf(destination)
  if (Str.isEmpty(path)) return LinkTarget.cases.Document.make({ path: from, anchor })
  const folder = A.join(A.dropRight(Str.split("/")(from), 1), "/")
  const resolved = normalized(Str.startsWith("/")(path) ? path : `${folder}/${path}`)
  return O.match(resolved, {
    onNone: () => LinkTarget.cases.Missing.make({ path, anchor }),
    onSome: (found) =>
      // The root itself (`/`, or `../` from a folder of the root) is a folder that is always there.
      Str.isEmpty(found)
        ? LinkTarget.cases.File.make({ path: ".", anchor })
        : HashSet.has(known.documents, found)
          ? LinkTarget.cases.Document.make({ path: found, anchor })
          : HashSet.has(known.files, found)
            ? LinkTarget.cases.File.make({ path: found, anchor })
            : LinkTarget.cases.Missing.make({ path: found, anchor })
  })
}

/**
 * One document of the corpus, read from its path and its text: its frontmatter, its `type`, and the links of its body
 * resolved against the paths git holds. None when the path is no document of the corpus.
 *
 * @category constructors
 */
export const documentOf = (input: {
  readonly path: string
  readonly text: string
  readonly known: KnownPaths
}): O.Option<Document> => {
  const { path, text, known } = input
  const frontmatter = frontmatterOf(text)
  return O.map(corpusFolderOf(path), (folder) => {
    const source = bodyOf(text)
    const body = readBody(source)
    return Document.make({
      path,
      folder,
      type: typeOf(frontmatter),
      frontmatter,
      steps: Str.endsWith("/PLAN.md")(path) ? planSteps(source) : {},
      headings: body.headings,
      links: A.map(body.links, (link) =>
        BodyLink.make({
          line: link.line,
          written: link.destination,
          target: targetOf({ from: path, destination: link.destination, known })
        })
      )
    })
  })
}

/**
 * The documents as one graph: each by its path, an edge for every link of a body that points at a document, in the
 * order of the documents' paths and then of their lines, and the documents that could not be read.
 *
 * @category constructors
 */
export const graphOf = (input: {
  readonly documents: ReadonlyArray<Document>
  readonly unread: ReadonlyArray<UnreadDocument>
}): DocumentGraph => {
  const { documents } = input
  const ordered = A.sort(
    documents,
    Order.mapInput(Order.String, (document: Document) => document.path)
  )
  const byPath = HashMap.fromIterable(A.map(ordered, (document) => [document.path, document] as const))
  return DocumentGraph.make({
    documents: byPath,
    edges: A.flatMap(ordered, (document): ReadonlyArray<Edge> => [
      ...fieldEdges({ byPath, document }),
      ...A.filterMap(document.links, (link) =>
        LinkTarget.guards.Document(link.target)
          ? Result.succeed(
              Edge.cases.Body.make({
                from: document.path,
                to: link.target.path,
                line: link.line,
                anchor: link.target.anchor
              })
            )
          : Result.failVoid
      )
    ]),
    unread: A.sort(
      input.unread,
      Order.mapInput(Order.String, (document: UnreadDocument) => document.path)
    )
  })
}
