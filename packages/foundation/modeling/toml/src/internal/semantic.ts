/**
 * The TOML semantic pass: walks the linear CST through the provenance state machine that refuses duplicate keys and
 * table redefinitions, and builds the plain value in the same walk.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"
import { setOwnProperty } from "@beep/utils/Record"

import type {
  TomlArrayTableHeader,
  TomlInlineTable,
  TomlKey,
  TomlKeyValue,
  TomlTableHeader
} from "../TomlNode.schema.ts"
import { TomlExpression, TomlValueNode } from "../TomlNode.schema.ts"
import type { TomlSemanticErrorCodeRaw } from "./diagnostics.ts"
import { RawTomlError } from "./diagnostics.ts"
import { $I } from "./identity.ts"

class TomlSemanticInvariantError extends S.TaggedError<TomlSemanticInvariantError, { readonly brand: unique symbol }>(
  $I.id("TomlSemanticInvariantError")
)(
  "TomlSemanticInvariantError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Explanation of the violated semantic engine invariant."
      })
    )
  },
  {
    description: "An impossible state in the TOML semantic engine."
  }
) {}

/**
 * The root table or a `[t]` header becoming current: `header` is none for the root, which comes once, first.
 *
 * @category models
 */
export interface SemanticTableStart {
  readonly header: O.Option<TomlTableHeader>
  readonly path: ReadonlyArray<string>
}

/**
 * A `[[t]]` header appending element `index` (0-based) and making it current.
 *
 * @category models
 */
export interface SemanticArrayTableStart {
  readonly header: TomlArrayTableHeader
  readonly index: number
  readonly path: ReadonlyArray<string>
}

/**
 * A key-value assigning; `path` is the full path from the root, final key included.
 *
 * @category models
 */
export interface SemanticKeyValue {
  readonly node: TomlKeyValue
  readonly path: ReadonlyArray<string>
}

/**
 * Semantic-pass callbacks, fired in document order after each expression validates.
 *
 * @category models
 */
export interface SemanticVisitor {
  /**
   * A `[[t]]` header appends an element and makes it current.
   */
  readonly onArrayTableStart?: (event: SemanticArrayTableStart) => void
  /**
   * A key-value assigns.
   */
  readonly onKeyValue?: (event: SemanticKeyValue) => void
  /**
   * A table becomes current: the root or a `[t]` header.
   */
  readonly onTableStart?: (event: SemanticTableStart) => void
}

const Provenance = LiteralKit([
  "Value",
  "Inline",
  "StaticArray",
  "TableExplicit",
  "TableImplicit",
  "TableDotted",
  "ArrayTables"
]).pipe(
  $I.annotate("Provenance", {
    description: "How a defined name came to exist in the TOML semantic provenance tree."
  })
)
type Provenance = typeof Provenance.Type

interface SemNode {
  readonly elements: MutableRef.MutableRef<ReadonlyArray<SemNode>>
  readonly kind: MutableRef.MutableRef<Provenance>
  readonly sectionId: number
  readonly table: MutableHashMap.MutableHashMap<string, SemNode>
}

const makeNode: {
  (kind: Provenance, sectionId: number): SemNode
  (sectionId: number): (kind: Provenance) => SemNode
} = dual(2, (kind: Provenance, sectionId: number): SemNode => ({
  kind: MutableRef.make(kind),
  table: MutableHashMap.empty<string, SemNode>(),
  elements: MutableRef.make<ReadonlyArray<SemNode>>([]),
  sectionId
}))

const kindOf = (node: SemNode): Provenance => MutableRef.get(node.kind)

const raise: {
  (code: TomlSemanticErrorCodeRaw, message: string, key: TomlKey): never
  (message: string, key: TomlKey): (code: TomlSemanticErrorCodeRaw) => never
} = dual(3, (code: TomlSemanticErrorCodeRaw, message: string, key: TomlKey): never =>
  defect(RawTomlError.make({ code, message, offset: key.offset, length: key.length }))
)

interface Context {
  readonly nextId: MutableRef.MutableRef<number>
}

const nextScope = (context: Context): number => MutableRef.getAndIncrement(context.nextId)

const keyAt: {
  <K>(keys: ReadonlyArray<K>, i: number): K
  (i: number): <K>(keys: ReadonlyArray<K>) => K
} = dual(2, <K>(keys: ReadonlyArray<K>, i: number): K => {
  const key = keys[i]
  return P.isUndefined(key) ? defect(TomlSemanticInvariantError.make({ message: "missing TOML key" })) : key
})

const segmentAt: {
  (
    node: SemNode,
    keyPath: ReadonlyArray<TomlKey>,
    i: number
  ): { readonly existing: O.Option<SemNode>; readonly key: TomlKey }
  (
    keyPath: ReadonlyArray<TomlKey>,
    i: number
  ): (node: SemNode) => { readonly existing: O.Option<SemNode>; readonly key: TomlKey }
} = dual(
  3,
  (
    node: SemNode,
    keyPath: ReadonlyArray<TomlKey>,
    i: number
  ): { readonly existing: O.Option<SemNode>; readonly key: TomlKey } => {
    const key = keyAt(keyPath, i)
    return { existing: MutableHashMap.get(node.table, key.value), key }
  }
)

const lastElementOfArrayTablesSeededBeforePublish = (node: SemNode): SemNode => {
  const elements = MutableRef.get(node.elements)
  return A.getUnsafe(elements, elements.length - 1)
}

const navigateHeaderPrefix: {
  (root: SemNode, keyPath: ReadonlyArray<TomlKey>): SemNode
  (keyPath: ReadonlyArray<TomlKey>): (root: SemNode) => SemNode
} = dual(2, (root: SemNode, keyPath: ReadonlyArray<TomlKey>): SemNode => {
  let current = root
  for (let i = 0; i < keyPath.length - 1; i++) {
    const { existing, key } = segmentAt(current, keyPath, i)
    const parent = current
    current = O.match(existing, {
      onNone: () => {
        const child = makeNode("TableImplicit", 0)
        MutableHashMap.set(parent.table, key.value, child)
        return child
      },
      onSome: (node) =>
        Provenance.match(kindOf(node), {
          TableExplicit: () => node,
          TableImplicit: () => node,
          TableDotted: () => node,
          ArrayTables: () => lastElementOfArrayTablesSeededBeforePublish(node),
          Inline: () => raise("InlineTableExtended", `inline table "${key.value}" cannot be extended`, key),
          StaticArray: () =>
            raise("ArrayOfTablesConflict", `"${key.value}" is a static array, not an array of tables`, key),
          Value: () => raise("TableRedefined", `"${key.value}" is already defined as a value`, key)
        })
    })
  }
  return current
})

const openTable: {
  (root: SemNode, keyPath: ReadonlyArray<TomlKey>): SemNode
  (keyPath: ReadonlyArray<TomlKey>): (root: SemNode) => SemNode
} = dual(2, (root: SemNode, keyPath: ReadonlyArray<TomlKey>): SemNode => {
  const parent = navigateHeaderPrefix(root, keyPath)
  const { existing, key } = segmentAt(parent, keyPath, keyPath.length - 1)
  return O.match(existing, {
    onNone: () => {
      const node = makeNode("TableExplicit", 0)
      MutableHashMap.set(parent.table, key.value, node)
      return node
    },
    onSome: (node) => {
      if (Provenance.is.TableImplicit(kindOf(node))) {
        MutableRef.set(node.kind, "TableExplicit")
        return node
      }
      return raise("TableRedefined", `table "${key.value}" is already defined`, key)
    }
  })
})

const openArrayTable: {
  (root: SemNode, keyPath: ReadonlyArray<TomlKey>): { readonly element: SemNode; readonly index: number }
  (keyPath: ReadonlyArray<TomlKey>): (root: SemNode) => { readonly element: SemNode; readonly index: number }
} = dual(2, (root: SemNode, keyPath: ReadonlyArray<TomlKey>): { readonly element: SemNode; readonly index: number } => {
  const parent = navigateHeaderPrefix(root, keyPath)
  const { existing, key } = segmentAt(parent, keyPath, keyPath.length - 1)
  return O.match(existing, {
    onNone: () => {
      const array = makeNode("ArrayTables", 0)
      const element = makeNode("TableExplicit", 0)
      MutableRef.set(array.elements, A.of(element))
      MutableHashMap.set(parent.table, key.value, array)
      return { element, index: 0 }
    },
    onSome: (node) => {
      if (Provenance.is.ArrayTables(kindOf(node))) {
        const element = makeNode("TableExplicit", 0)
        const elements = MutableRef.updateAndGet(node.elements, A.append(element))
        return { element, index: elements.length - 1 }
      }
      return raise("ArrayOfTablesConflict", `"${key.value}" cannot be redefined as an array of tables`, key)
    }
  })
})

const descendDotted: {
  (current: SemNode, keyPath: ReadonlyArray<TomlKey>, i: number, sectionId: number): SemNode
  (keyPath: ReadonlyArray<TomlKey>, i: number, sectionId: number): (current: SemNode) => SemNode
} = dual(4, (current: SemNode, keyPath: ReadonlyArray<TomlKey>, i: number, sectionId: number): SemNode => {
  const { existing, key } = segmentAt(current, keyPath, i)
  return O.match(existing, {
    onNone: () => {
      const child = makeNode("TableDotted", sectionId)
      MutableHashMap.set(current.table, key.value, child)
      return child
    },
    onSome: (node) => {
      if (Provenance.is.TableDotted(kindOf(node)) && node.sectionId === sectionId) {
        return node
      }
      if (Provenance.is.Inline(kindOf(node))) {
        raise("InlineTableExtended", `inline table "${key.value}" cannot be extended`, key)
      }
      return raise("DottedKeyConflict", `dotted key cannot extend "${key.value}"`, key)
    }
  })
})

const assignEntry: {
  (table: SemNode, sectionId: number, keyPath: ReadonlyArray<TomlKey>, value: TomlValueNode, context: Context): void
  (sectionId: number, keyPath: ReadonlyArray<TomlKey>, value: TomlValueNode, context: Context): (table: SemNode) => void
} = dual(
  5,
  (
    table: SemNode,
    sectionId: number,
    keyPath: ReadonlyArray<TomlKey>,
    value: TomlValueNode,
    context: Context
  ): void => {
    let current = table
    for (let i = 0; i < keyPath.length - 1; i++) {
      current = descendDotted(current, keyPath, i, sectionId)
    }
    const key = keyAt(keyPath, keyPath.length - 1)
    if (MutableHashMap.has(current.table, key.value)) {
      raise("DuplicateKey", `duplicate key "${key.value}"`, key)
    }
    MutableHashMap.set(current.table, key.value, nodeForValue(value, context))
  }
)

const nodeForValue: {
  (value: TomlValueNode, context: Context): SemNode
  (context: Context): (value: TomlValueNode) => SemNode
} = dual(2, (value: TomlValueNode, context: Context): SemNode => {
  if (TomlValueNode.guards.TomlInlineTable(value)) {
    return inlineNode(value, context)
  }
  if (TomlValueNode.guards.TomlArray(value)) {
    for (const item of value.items) {
      checkArrayItem(item, context)
    }
    return makeNode("StaticArray", 0)
  }
  return makeNode("Value", 0)
})

const checkArrayItem: {
  (item: TomlValueNode, context: Context): void
  (context: Context): (item: TomlValueNode) => void
} = dual(2, (item: TomlValueNode, context: Context): void => {
  if (TomlValueNode.guards.TomlInlineTable(item)) {
    inlineNode(item, context)
    return
  }
  if (TomlValueNode.guards.TomlArray(item)) {
    for (const inner of item.items) {
      checkArrayItem(inner, context)
    }
  }
})

const inlineNode: {
  (node: TomlInlineTable, context: Context): SemNode
  (context: Context): (node: TomlInlineTable) => SemNode
} = dual(2, (node: TomlInlineTable, context: Context): SemNode => {
  const scopeId = nextScope(context)
  const sem = makeNode("TableDotted", scopeId)
  for (const entry of node.entries) {
    assignEntry(sem, scopeId, entry.keyPath, entry.value, context)
  }
  MutableRef.set(sem.kind, "Inline")
  return sem
})

interface AnalyzeRun {
  readonly root: SemNode
  readonly context: Context
  readonly visitor: SemanticVisitor | undefined
}

interface Section {
  readonly table: SemNode
  readonly sectionId: number
  readonly prefix: ReadonlyArray<string>
}

const keyNames = (keyPath: ReadonlyArray<TomlKey>): ReadonlyArray<string> => A.map(keyPath, (key) => key.value)

const enterTable =
  (run: AnalyzeRun) =>
  (expression: TomlTableHeader): Section => {
    const table = openTable(run.root, expression.keyPath)
    const sectionId = nextScope(run.context)
    const prefix = keyNames(expression.keyPath)
    run.visitor?.onTableStart?.({ path: prefix, header: O.some(expression) })
    return { table, sectionId, prefix }
  }

const enterArrayTable =
  (run: AnalyzeRun) =>
  (expression: TomlArrayTableHeader): Section => {
    const { element, index } = openArrayTable(run.root, expression.keyPath)
    const sectionId = nextScope(run.context)
    const prefix = keyNames(expression.keyPath)
    run.visitor?.onArrayTableStart?.({ path: prefix, index, header: expression })
    return { table: element, sectionId, prefix }
  }

const visitKeyValue =
  (run: AnalyzeRun) =>
  (section: Section) =>
  (expression: TomlKeyValue): Section => {
    assignEntry(section.table, section.sectionId, expression.keyPath, expression.value, run.context)
    run.visitor?.onKeyValue?.({
      path: A.appendAll(section.prefix, keyNames(expression.keyPath)),
      node: expression
    })
    return section
  }

const stepExpression =
  (run: AnalyzeRun) =>
  (section: Section) =>
  (expression: TomlExpression): Section => {
    if (TomlExpression.guards.TomlTrivia(expression)) {
      return section
    }
    if (TomlExpression.guards.TomlTableHeader(expression)) {
      return enterTable(run)(expression)
    }
    if (TomlExpression.guards.TomlArrayTableHeader(expression)) {
      return enterArrayTable(run)(expression)
    }
    return visitKeyValue(run)(section)(expression)
  }

/**
 * Walk the expressions through the provenance state machine, firing the visitor after
 * each expression validates.
 *
 * **Gotchas**
 *
 * Throws `RawTomlError` at the first violation.
 *
 * **Example** (Observe validated key paths)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as MutableRef from "effect/MutableRef"
 * import { parseExpressions } from "./parser.ts"
 * import { analyze } from "./semantic.ts"
 *
 * const paths = MutableRef.make<ReadonlyArray<string>>([])
 * analyze(parseExpressions("[server]\nport = 8080\n"), {
 *   onKeyValue: ({ path }) => MutableRef.update(paths, A.append(A.join(path, ".")))
 * })
 * MutableRef.get(paths) // => ["server.port"]
 * ```
 *
 * @category programs
 */
export const analyze: {
  /**
   * Data-first: the expressions, then the visitor, which may be left out.
   *
   * **Example** (Refuse a duplicate key)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { parseExpressions } from "./parser.ts"
   * import { analyze } from "./semantic.ts"
   *
   * Result.isFailure(Result.try(() => analyze(parseExpressions("a = 1\na = 2\n"), {}))) // => true
   * ```
   */
  (expressions: ReadonlyArray<TomlExpression>, visitor?: SemanticVisitor): void
  /**
   * Data-last: the visitor first, for a pipe.
   *
   * **Example** (Validate in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { parseExpressions } from "./parser.ts"
   * import { analyze } from "./semantic.ts"
   *
   * Result.isSuccess(Result.try(() => pipe(parseExpressions("a = 1\n"), analyze({})))) // => true
   * ```
   */
  (visitor?: SemanticVisitor): (expressions: ReadonlyArray<TomlExpression>) => void
} = dual(
  (args) => A.isArray(args[0]),
  (expressions: ReadonlyArray<TomlExpression>, visitor?: SemanticVisitor): void => {
    const root = makeNode("TableExplicit", 0)
    const run: AnalyzeRun = { root, context: { nextId: MutableRef.make(1) }, visitor }
    let section: Section = { table: root, sectionId: 0, prefix: [] }
    visitor?.onTableStart?.({ path: [], header: O.none() })
    for (const expression of expressions) {
      section = stepExpression(run)(section)(expression)
    }
  }
)

const getOwnProperty: {
  (target: Record<string, unknown>, key: string): O.Option<unknown>
  (key: string): (target: Record<string, unknown>) => O.Option<unknown>
} = dual(2, (target: Record<string, unknown>, key: string): O.Option<unknown> =>
  R.has(target, key) ? O.some(target[key]) : O.none()
)

const lastOfArray = (child: unknown): unknown => {
  if (!A.isArray(child)) {
    return child
  }
  return A.isReadonlyArrayNonEmpty(child)
    ? A.lastNonEmpty(child)
    : defect(TomlSemanticInvariantError.make({ message: "expected TOML output table" }))
}

const navigateOutput: {
  (target: Record<string, unknown>, path: ReadonlyArray<string>): Record<string, unknown>
  (path: ReadonlyArray<string>): (target: Record<string, unknown>) => Record<string, unknown>
} = dual(2, (target: Record<string, unknown>, path: ReadonlyArray<string>): Record<string, unknown> => {
  let current = target
  for (const segment of path) {
    const parent = current
    const child = getOwnProperty(parent, segment).pipe(
      O.match({
        onNone: () => {
          const created = R.empty<string, unknown>()
          setOwnProperty(parent, segment, created)
          return created
        },
        onSome: lastOfArray
      })
    )
    current = P.isObject(child)
      ? child
      : defect(TomlSemanticInvariantError.make({ message: "expected TOML output table" }))
  }
  return current
})

const materialize = (value: TomlValueNode): unknown => {
  if (TomlValueNode.guards.TomlArray(value)) {
    return A.map(value.items, materialize)
  }
  if (TomlValueNode.guards.TomlInlineTable(value)) {
    const output: Record<string, unknown> = R.empty<string, unknown>()
    for (const entry of value.entries) {
      const parent = navigateOutput(
        output,
        A.map(A.dropRight(entry.keyPath, 1), (key) => key.value)
      )
      const key = keyAt(entry.keyPath, entry.keyPath.length - 1)
      setOwnProperty(parent, key.value, materialize(entry.value))
    }
    return output
  }
  return value.value
}

/**
 * `analyze` + plain-value construction in a single pass: the value builder is
 * the default visitor riding the same walk.
 *
 * **Details**
 *
 * Scalars materialize to their
 * decoded values (`TomlInteger` → number | bigint, `TomlDateTimeLiteral` →
 * its date-time class instance), arrays to plain arrays, tables and inline
 * tables to plain objects with `__proto__` as an own data property.
 *
 * **Example** (Build nested plain values)
 *
 * ```ts
 * import { parseExpressions } from "./parser.ts"
 * import { buildValue } from "./semantic.ts"
 *
 * buildValue(parseExpressions("[server]\nport = 8080\n")) // => { server: { port: 8080 } }
 * ```
 *
 * @category converting
 */
export const buildValue = (expressions: ReadonlyArray<TomlExpression>): unknown => {
  const result: Record<string, unknown> = R.empty<string, unknown>()
  analyze(expressions, {
    onTableStart: ({ path }) => {
      navigateOutput(result, path)
    },
    onArrayTableStart: ({ path }) => {
      const parent = navigateOutput(result, A.dropRight(path, 1))
      const key = keyAt(path, path.length - 1)
      const existing = getOwnProperty(parent, key)
      if (O.isSome(existing) && A.isArray(existing.value)) {
        existing.value.push({})
      } else {
        setOwnProperty(parent, key, [{}])
      }
    },
    onKeyValue: ({ path, node }) => {
      const parent = navigateOutput(result, A.dropRight(path, 1))
      const key = keyAt(path, path.length - 1)
      setOwnProperty(parent, key, materialize(node.value))
    }
  })
  return result
}
