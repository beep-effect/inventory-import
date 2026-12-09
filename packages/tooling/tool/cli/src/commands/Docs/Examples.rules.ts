/**
 * The example runner's rules, with no file read: the `ts` fences of a source's doc blocks, each made a module whose
 * `// =>` lines are assertions, and the test file that runs a source's fences. A port of Effect's `@effect/doctest`
 * (its `Transform`, `Runtime` and collector), with the fence's own info string choosing how it runs where Effect marks
 * a fence `ts import.meta.vitest`.
 *
 * **Details**
 *
 * An assertion trails a complete expression statement, or a `const` that binds one name to a value, on its line or
 * alone on the next: `expr // => expected` asserts the value of `expr`, and `const a = expr // => expected` asserts
 * `a` and keeps it bound. The expected value is an expression in the same scope, compared with `Equal.equals`, so an `Option`, a
 * `Result`, an array or a plain object compares by its contents. Nothing is awaited or run that the fence does not
 * await or run itself. A fence's relative import is read from its source's folder, as if the fence were beside it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Node } from "../Laws/internal/tryCode.ts"
import { child, docComment, isNode, parsedAs, syntaxNodeTypes } from "../Laws/internal/tryCode.ts"
import type { FenceMode } from "./Examples.schema.ts"
import { DocFence, FenceModule } from "./Examples.schema.ts"

/**
 * A fence found in a file: the offset of its opening line in the file's text, and the fence.
 *
 * @category models
 */
export interface FenceAt {
  readonly offset: number
  readonly fence: DocFence
}

// A line of a doc block without its leading `*` and the one space after it.
const unstarred = (line: string): string => Str.replace(/^\s*\*? ?/, "")(line)

// The title of an example heading, in either spelling: `**Example** (Title)` or `**Example (Title)**`.
const headingTitle = (line: string): O.Option<string> =>
  pipe(
    O.orElse(Str.match(/^\*\*Example\*\* \((.+)\)\s*$/)(line), () => Str.match(/^\*\*Example \((.+)\)\*\*\s*$/)(line)),
    O.flatMap((match) => O.liftPredicate(Str.trim(match[1] ?? ""), Str.isNonEmpty))
  )

/**
 * Whether a file is one `docs examples` wrote under a package's tests: git ignores it, and it imports what its fence
 * imports and the tests' runner, so a law that reads a package's tests from disk does not read it.
 *
 * @category predicates
 */
export const isWrittenExample = (file: string): boolean => Str.includes("/test/doc-examples/")(file)

/**
 * How a fence opened with `info` runs, when it is a `ts` fence: `ts check` is type-checked only, `ts broken` neither,
 * any other `ts` fence is run. A fence of another language, or a bare one, is none.
 *
 * @category getters
 */
export const fenceMode = (info: string): O.Option<FenceMode> => {
  const words = Str.split(Str.trim(info), /\s+/)
  if (!O.contains(A.head(words), "ts")) return O.none()
  const rest = A.drop(words, 1)
  if (A.contains(rest, "broken")) return O.some("Broken")
  if (A.contains(rest, "check")) return O.some("Check")
  return O.some("Run")
}

interface Scan {
  readonly title: O.Option<string>
  readonly open: O.Option<{ readonly offset: number; readonly info: string; readonly line: number }>
  readonly code: ReadonlyArray<string>
  readonly found: ReadonlyArray<FenceAt>
}

// The fences of one doc comment, their offsets in the file and their lines read by `lineAt`.
const fencesOfComment =
  (lineAt: (offset: number) => number) =>
  (comment: { readonly value: string; readonly start: number }): ReadonlyArray<FenceAt> => {
    const lines = Str.split(comment.value, "\n")
    // Where each line starts in the file: the comment's text starts two characters after `/*`.
    const starts = A.scan(lines, comment.start + 2, (at, line) => at + line.length + 1)
    const scanned = A.reduce(
      A.zip(lines, starts),
      { title: O.none(), open: O.none(), code: [], found: [] },
      (scan: Scan, [raw, offset]): Scan => {
        const line = unstarred(raw)
        const trimmed = Str.trim(line)
        if (O.isSome(scan.open)) {
          if (!Str.startsWith("```")(trimmed)) return { ...scan, code: A.append(scan.code, line) }
          const opened = scan.open.value
          const found = O.match(fenceMode(opened.info), {
            onNone: () => scan.found,
            onSome: (mode) =>
              A.append(scan.found, {
                offset: opened.offset,
                fence: DocFence.make({
                  line: opened.line + 1,
                  title: scan.title,
                  mode,
                  code: A.join(scan.code, "\n")
                })
              })
          })
          return { title: O.none(), open: O.none(), code: [], found }
        }
        if (Str.startsWith("```")(trimmed)) {
          return { ...scan, open: O.some({ offset, info: Str.slice(3)(trimmed), line: lineAt(offset) }), code: [] }
        }
        const title = headingTitle(trimmed)
        if (O.isSome(title)) return { ...scan, title }
        // A tag or another heading ends what an example's title covers.
        if (Str.startsWith("@")(trimmed) || Str.startsWith("**")(trimmed)) return { ...scan, title: O.none() }
        return scan
      }
    )
    return scanned.found
  }

/**
 * Every `ts` fence of the doc blocks among a file's comments, as the parser gave them, in the order written.
 *
 * @category getters
 */
export const fencesAmong: {
  /**
   * Data-last. Numbering the first code line after the opening fence.
   *
   * **Example** (Numbering the first code line after the opening fence)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { fencesAmong } from "./Examples.rules.ts"
   *
   * const marker = String.fromCharCode(96, 96, 96)
   * const value = A.join(["*", " * " + marker + "ts", " * const price = 4", " * " + marker], "\n")
   * const block = { type: "Block", value, start: 0 }
   *
   * fencesAmong(() => 10)([block])[0]?.fence.line // => 11
   * ```
   */
  (lineAt: (offset: number) => number): (comments: ReadonlyArray<unknown>) => ReadonlyArray<FenceAt>
  /**
   * Data-first. Extracting the code inside a documentation example.
   *
   * **Example** (Extracting the code inside a documentation example)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { fencesAmong } from "./Examples.rules.ts"
   *
   * const marker = String.fromCharCode(96, 96, 96)
   * const value = A.join(["*", " * " + marker + "ts", " * const price = 4", " * " + marker], "\n")
   * const block = { type: "Block", value, start: 0 }
   *
   * fencesAmong([block], () => 10)[0]?.fence.code // => "const price = 4"
   * ```
   */
  (comments: ReadonlyArray<unknown>, lineAt: (offset: number) => number): ReadonlyArray<FenceAt>
} = dual(2, (comments: ReadonlyArray<unknown>, lineAt: (offset: number) => number): ReadonlyArray<FenceAt> =>
  A.flatMap(A.filterMap(comments, Filter.fromPredicateOption(docComment)), fencesOfComment(lineAt))
)

/**
 * The offsets of the fences among a file's comments that run in one of `modes`: what the ledgers of fences not run
 * count.
 *
 * @category getters
 */
export const fenceOffsets: {
  /**
   * Data-last. Ignoring a runnable fence during a broken-example sweep.
   *
   * **Example** (Ignoring a runnable fence during a broken-example sweep)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { fenceOffsets } from "./Examples.rules.ts"
   *
   * const marker = String.fromCharCode(96, 96, 96)
   * const value = A.join(["*", " * " + marker + "ts", " * const price = 4", " * " + marker], "\n")
   * const block = { type: "Block", value, start: 0 }
   *
   * fenceOffsets(["Broken"])([block]) // => []
   * ```
   */
  (modes: ReadonlyArray<FenceMode>): (comments: ReadonlyArray<unknown>) => ReadonlyArray<number>
  /**
   * Data-first. Finding the source location of a runnable fence.
   *
   * **Example** (Finding the source location of a runnable fence)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { fenceOffsets } from "./Examples.rules.ts"
   *
   * const marker = String.fromCharCode(96, 96, 96)
   * const value = A.join(["*", " * " + marker + "ts", " * const price = 4", " * " + marker], "\n")
   * const block = { type: "Block", value, start: 0 }
   *
   * fenceOffsets([block], ["Run"]) // => [4]
   * ```
   */
  (comments: ReadonlyArray<unknown>, modes: ReadonlyArray<FenceMode>): ReadonlyArray<number>
} = dual(2, (comments: ReadonlyArray<unknown>, modes: ReadonlyArray<FenceMode>): ReadonlyArray<number> =>
  A.map(
    A.filter(
      fencesAmong(comments, () => 0),
      (found) => A.contains(modes, found.fence.mode)
    ),
    (found) => found.offset
  )
)

// Every node under `node`, itself first, each with the node that holds it and how deep it is.
interface Visited {
  readonly node: Node
  readonly parent: O.Option<Node>
  readonly depth: number
}

const childrenOf = (node: Node): ReadonlyArray<Node> =>
  A.flatMap(R.values(node), (value) => (isNode(value) ? [value] : A.isArray(value) ? A.filter(value, isNode) : []))

const visitAll = (root: Node): ReadonlyArray<Visited> => {
  const walk = (at: Visited): ReadonlyArray<Visited> =>
    A.prepend(
      A.flatMap(childrenOf(at.node), (node) => walk({ node, parent: O.some(at.node), depth: at.depth + 1 })),
      at
    )
  return walk({ node: root, parent: O.none(), depth: 0 })
}

const declarationTypes = [
  "ClassDeclaration",
  "ExportAllDeclaration",
  "ExportDefaultDeclaration",
  "ExportNamedDeclaration",
  "FunctionDeclaration",
  "ImportDeclaration",
  "TSDeclareFunction",
  "TSEnumDeclaration",
  "TSExportAssignment",
  "TSImportEqualsDeclaration",
  "TSInterfaceDeclaration",
  "TSModuleDeclaration",
  "TSNamespaceExportDeclaration",
  "TSTypeAliasDeclaration",
  "VariableDeclaration"
] as const

const isStatement = (node: Node): boolean =>
  Str.endsWith("Statement")(node.type) || A.some(declarationTypes, (type) => type === node.type)

const unbracedParents = [
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "IfStatement",
  "LabeledStatement",
  "WhileStatement",
  "WithStatement"
] as const

/** One change to a fence's code: the stretch it replaces and the text put there. */
interface Edit {
  readonly start: number
  readonly end: number
  readonly text: string
}

// The edits applied to `code`, the last first so each offset still holds.
const applied = ({ code, edits }: { readonly code: string; readonly edits: ReadonlyArray<Edit> }): string =>
  A.reduce(
    A.sort(edits, Order.flip(Order.mapInput(Order.Number, (edit: Edit) => edit.start))),
    code,
    (text, edit) => `${Str.slice(0, edit.start)(text)}${edit.text}${Str.slice(edit.end)(text)}`
  )

// A number a comment of the parser holds under `key`, or 0.
const offsetOf =
  (key: "start" | "end") =>
  (comment: Readonly<Record<string, unknown>>): number => {
    const value = comment[key]
    return P.isNumber(value) ? value : 0
  }

/** A string literal of `text`, as an import or a test names it. */
const quoted = (text: string): string => `"${pipe(text, Str.replace(/[\\"]/g, "\\$&"), Str.replace(/\n/g, "\\n"))}"`

/** A `// => expected` comment in a fence's code, with the fence's statements. */
interface Trailing {
  readonly code: string
  readonly statements: ReadonlyArray<Visited>
  readonly comment: { readonly start: number; readonly end: number }
}

// The statement a comment trails, on its line or alone on the next: the latest to end, the deepest of those.
const trailedStatement = ({ code, comment, statements }: Trailing): O.Option<Visited> =>
  A.head(
    A.sort(
      A.filter(
        statements,
        ({ node }) =>
          node.end <= comment.start && /^[ \t]*(?:\r?\n[ \t]*)?$/.test(Str.slice(node.end, comment.start)(code))
      ),
      Order.combine(
        Order.flip(Order.mapInput(Order.Number, (visited: Visited) => visited.node.end)),
        Order.flip(Order.mapInput(Order.Number, (visited: Visited) => visited.depth))
      )
    )
  )

// Whether a statement is a `const` declaration that is not `declare`d.
const isPlainConst = (node: Node): boolean =>
  node.type === "VariableDeclaration" && node["kind"] === "const" && node["declare"] !== true

// The one name a statement binds to a value: a plain `const`, not exported, of one initialized identifier.
const boundName = ({ node, parent }: Visited): O.Option<string> => {
  if (!isPlainConst(node) || O.exists(parent, (held) => held.type === "ExportNamedDeclaration")) return O.none()
  const declarations = node["declarations"]
  const only = A.isArray(declarations) && declarations.length === 1 ? A.filter(declarations, isNode) : []
  const name = O.flatMap(A.head(only), (declaration) =>
    O.filter(child(declaration, "id"), (id) => id.type === syntaxNodeTypes.Identifier && P.isString(id["name"]))
  )
  const initialized = A.some(only, (declaration) => O.isSome(child(declaration, "init")))
  return initialized ? O.map(name, (id) => String(id["name"])) : O.none()
}

// The assertion put after a bound name, on its own line at the statement's indentation.
const afterBinding = ({
  call,
  code,
  comment,
  name,
  node
}: Pick<Trailing, "code" | "comment"> & {
  readonly node: Node
  readonly name: string
  readonly call: (actual: string) => string
}): Edit => {
  const lineStart = Str.lastIndexOf("\n")(Str.slice(0, node.start)(code))
  const indentation = Str.slice(
    lineStart.pipe(
      O.map(Num.increment),
      O.getOrElse(() => 0)
    ),
    node.start
  )(code)
  return { start: node.end, end: comment.end, text: `\n${indentation}${call(name)}` }
}

// The edit that makes one `// => expected` comment an assertion of the statement it trails, or why it cannot.
const assertionEdit = (
  input: Trailing & { readonly expected: string; readonly helper: string; readonly place: string }
): Result.Result<Edit, string> => {
  const { code, comment, expected, helper, place } = input
  const call = (actual: string) => `${helper}({ place: ${quoted(place)}, actual: ${actual}, expected: ${expected} });`
  const target = trailedStatement(input)
  if (O.isNone(target))
    return Result.fail("a // => line must trail a complete statement, on its line or alone on the next")
  const { node, parent } = target.value
  if (O.exists(parent, (held) => A.some(unbracedParents, (type) => type === held.type))) {
    return Result.fail("a // => line inside an if or a loop needs braces around its statement")
  }
  if (node.type === "ExpressionStatement") {
    return O.match(child(node, "expression"), {
      onNone: () => Result.fail("a // => line trails a statement with no expression"),
      onSome: (expression) =>
        Result.succeed({
          start: expression.start,
          end: comment.end,
          text: call(Str.slice(expression.start, expression.end)(code))
        })
    })
  }
  return O.match(boundName(target.value), {
    onNone: () =>
      Result.fail(
        "a // => line trails an expression statement, or a const that binds one name to a value, and nothing else"
      ),
    onSome: (name) => Result.succeed(afterBinding({ code, comment, node, name, call }))
  })
}

/** The name the assertion helper is imported under in a module of a fence: one the fence does not use. */
const helperName = (code: string): string => {
  let index = 0
  while (Str.includes(`__docAssert${index}`)(code)) index += 1
  return `__docAssert${index}`
}

const specifierEdit =
  (rebase: (specifier: string) => string) =>
  (node: Node): ReadonlyArray<Edit> =>
    child(node, "source").pipe(
      O.filter((source) => P.isString(source["value"])),
      O.match({
        onNone: () => [],
        onSome: (source) => {
          const written = String(source["value"])
          return Str.startsWith(".")(written)
            ? [{ start: source.start, end: source.end, text: quoted(rebase(written)) }]
            : []
        }
      })
    )

/**
 * A fence's code as a module of its own, its header naming the file (`source`) and the line (`line`) its code starts
 * on: each `// =>` line an assertion through `helper` (imported from `helperFrom`) that records its place as it runs,
 * each relative import moved by `rebase` to read from where the module is written. Fails with the reason when a
 * `// =>` line trails nothing it can assert, or the code does not parse.
 *
 * @category converting
 */
export const fenceModule = (input: {
  readonly source: string
  readonly line: number
  readonly code: string
  readonly helperFrom: string
  readonly rebase: (specifier: string) => string
}): Result.Result<FenceModule, string> => {
  const { source, line, code, helperFrom, rebase } = input
  // The place of a `// =>` line: the source's file, and the line of the source the comment is on.
  const placeOf = (offset: number): string =>
    `${source}:${line + A.length(Str.split(Str.slice(0, offset)(code), "\n")) - 1}`
  const parsed = parsedAs({ file: "example.ts", source: code })
  if (O.isSome(parsed.failed)) return Result.fail("the fence's code does not parse as TypeScript")
  if (O.isNone(parsed.program)) return Result.fail("the fence's code does not parse as TypeScript")
  const visited = visitAll(parsed.program.value)
  const helper = helperName(code)
  const statements = A.filter(visited, ({ node }) => isStatement(node))
  const moved = A.flatMap(
    A.filter(
      visited,
      ({ node }) =>
        node.type === "ImportDeclaration" ||
        node.type === "ExportNamedDeclaration" ||
        node.type === "ExportAllDeclaration" ||
        node.type === "ImportExpression"
    ),
    (visited: Visited) => specifierEdit(rebase)(visited.node)
  )
  const markers = A.flatMap(parsed.comments, (comment) =>
    P.isObject(comment) && comment["type"] === "Line" && P.isString(comment["value"])
      ? O.match(Str.match(/^ => (.+)$/)(comment["value"]), {
          onNone: () => [],
          onSome: (match) => [
            {
              start: offsetOf("start")(comment),
              end: offsetOf("end")(comment),
              expected: Str.trim(match[1] ?? ""),
              place: placeOf(offsetOf("start")(comment))
            }
          ]
        })
      : []
  )
  const asserted = A.map(markers, (marker): Result.Result<Edit, string> => {
    const expected = parsedAs({ file: "expected.ts", source: `const __expected = (${marker.expected})` })
    return O.isSome(expected.failed)
      ? Result.fail(`the value after // => does not parse: ${marker.expected}`)
      : assertionEdit({ code, statements, comment: marker, expected: marker.expected, helper, place: marker.place })
  })
  const failed = A.findFirst(asserted, Result.isFailure)
  if (O.isSome(failed)) return Result.fail(failed.value.failure)
  const assertions = A.getSuccesses(asserted)
  const body = applied({ code, edits: A.appendAll(moved, assertions) })
  const helperImport = A.isReadonlyArrayNonEmpty(assertions)
    ? [`import { assertEquals as ${helper} } from ${quoted(helperFrom)}`]
    : []
  const text = A.join(
    [
      "/**",
      ` * Generated by \`bun run beep docs examples --write\` from the fence at ${source}:${line}, as a module. Do not`,
      " * edit; edit the fence.",
      " *",
      " * @packageDocumentation",
      " */",
      "",
      body,
      ...(A.isReadonlyArrayNonEmpty(helperImport) ? ["", ...helperImport] : []),
      ""
    ],
    "\n"
  )
  return Result.succeed(FenceModule.make({ text, assertions: A.map(markers, (marker) => marker.place) }))
}

/**
 * The name of a fence's test: its example's title, and the line of the source its code starts on.
 *
 * @category converting
 */
export const testName = (fence: DocFence): string =>
  O.match(fence.title, {
    onNone: () => `line ${fence.line}`,
    onSome: (title) => `${title} (line ${fence.line})`
  })

/**
 * The test file that runs a source's fences: one test a fence, each importing the fence's module, so the module's
 * assertions run as the test runs, and failing when one of the fence's `// =>` lines never ran (one in a function
 * never called, or under a guard that is false), so an assertion cannot pass by not running.
 *
 * @category converting
 */
export const collectorOf = (input: {
  readonly source: string
  readonly helperFrom: string
  readonly tests: ReadonlyArray<{
    readonly name: string
    readonly module: string
    readonly assertions: ReadonlyArray<string>
  }>
}): string =>
  A.join(
    [
      "/**",
      ` * Generated by \`bun run beep docs examples --write\`: each example of ${input.source} run as a test. Do not edit;`,
      " * edit the fences.",
      " *",
      " * @packageDocumentation",
      " */",
      "",
      'import { describe, it } from "vitest"',
      "",
      `import { assertRan } from ${quoted(input.helperFrom)}`,
      "",
      `describe(${quoted(input.source)}, () => {`,
      ...A.map(
        input.tests,
        (test) =>
          `  it(${quoted(test.name)}, () => assertRan({ load: () => import(${quoted(test.module)}), places: [${A.join(A.map(test.assertions, quoted), ", ")}] }))`
      ),
      "})",
      ""
    ],
    "\n"
  )

/**
 * The assertion every fence's module imports: Effect's `Equal.equals`, with the two values shown side by side when
 * they differ. Each records its place as it runs, and `assertRan` fails a fence's test when one of its places was
 * never reached.
 *
 * @category constants
 */
export const assertionModule = A.join(
  [
    "/**",
    " * Generated by `bun run beep docs examples --write`: the assertion a `// =>` line of an example becomes. Do not edit.",
    " *",
    " * @packageDocumentation",
    " */",
    "",
    'import * as A from "effect/Array"',
    'import * as Equal from "effect/Equal"',
    'import { expect } from "vitest"',
    "",
    "/** The place of each `// =>` line that ran in this test file, in the order they ran. */",
    "const reached: Array<string> = []",
    "",
    "/** The value of the expression a `// =>` line trails, compared with the value written after it. */",
    "export const assertEquals = <Value>(values: {",
    "  readonly place: string",
    "  readonly actual: Value",
    "  readonly expected: Value",
    "}): void => {",
    "  reached.push(values.place)",
    "  if (!Equal.equals(values.actual, values.expected)) {",
    "    expect(values.actual).toStrictEqual(values.expected)",
    '    expect.fail("the values are not Equal.equals")',
    "  }",
    "}",
    "",
    "/** Runs a fence's module (`load`), then fails when one of its `// =>` lines (`places`) never ran. */",
    "export const assertRan = (run: {",
    "  readonly load: () => Promise<unknown>",
    "  readonly places: ReadonlyArray<string>",
    "}): Promise<void> =>",
    "  run.load().then(() => {",
    "    const missed = A.filter(run.places, (place) => !A.contains(reached, place))",
    "    if (A.isReadonlyArrayNonEmpty(missed)) {",
    '      expect.fail(`${A.join(missed, ", ")} never ran: a // => line must run when its example does`)',
    "    }",
    "  })",
    ""
  ],
  "\n"
)
