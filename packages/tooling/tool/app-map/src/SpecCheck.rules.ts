/**
 * The spec check: a spec `map test` replays may import only the guarded fixture and may not name Node's network,
 * modules, process or evaluator. Pure; it reads one file's text and reports what it refuses.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { parseSync, Visitor } from "oxc-parser"

import { SpecFinding } from "./SpecCheck.schema.ts"

/**
 * The one module a spec may import.
 *
 * @category constants
 */
export const fixtureModule = "@beep/app-map/playwright"

/**
 * The names a spec may not use, as a name or as a string: each reaches Node's network, its modules, its process, its
 * evaluator, or the global object through which any of them is found again.
 *
 * @category constants
 */
export const refusedNames: ReadonlyArray<string> = [
  "fetch",
  "WebSocket",
  "XMLHttpRequest",
  "EventSource",
  "process",
  "require",
  "module",
  "exports",
  "eval",
  "Function",
  "constructor",
  "__proto__",
  "globalThis",
  "global",
  "Bun",
  "Deno"
]

const refusedName = (name: string): boolean => A.contains(refusedNames, name)

const lineAt = ({ source, offset }: { readonly source: string; readonly offset: number }): number =>
  Str.split(Str.slice(0, offset)(source), "\n").length

/**
 * Every construct of one spec that the check refuses, in the order they stand
 *
 * **Details**
 *
 * Refused: an import, or a re-export, from any module but {@link fixtureModule}; a dynamic `import()`;
 * `import.meta`; and every name of {@link refusedNames}, whether written as a name (`fetch(…)`, `a.fetch`) or as a
 * string or template text (`a["fetch"]`). A spec that does not parse is refused whole. Code a spec hands the page as
 * a string (`page.evaluate("…")`) runs in the browser, behind the guard, and is not read.
 *
 * **Gotchas**
 *
 * A static check is evaded by an author who means to: a name assembled from pieces at run time is not seen. It stops
 * what a spec writer reaches for, not every way around it.
 *
 * @category getters
 */
export const checkSpec = ({
  file,
  source
}: {
  readonly file: string
  readonly source: string
}): ReadonlyArray<SpecFinding> => {
  const parsed = parseSync(file, source, { sourceType: "module", lang: Str.endsWith(".tsx")(file) ? "tsx" : "ts" })
  if (A.isReadonlyArrayNonEmpty(parsed.errors))
    return [SpecFinding.make({ file, line: 1, construct: "a spec that does not parse" })]
  const findings: Array<SpecFinding> = []
  const refuse = ({ offset, construct }: { readonly offset: number; readonly construct: string }) =>
    findings.push(SpecFinding.make({ file, line: lineAt({ source, offset }), construct }))
  const fromModule = ({
    offset,
    module,
    verb
  }: {
    readonly offset: number
    readonly module: string
    readonly verb: string
  }) => {
    if (module !== fixtureModule) refuse({ offset, construct: verb + " from " + module })
  }
  new Visitor({
    ImportDeclaration: (node) => fromModule({ offset: node.start, module: node.source.value, verb: "an import" }),
    ExportAllDeclaration: (node) => fromModule({ offset: node.start, module: node.source.value, verb: "a re-export" }),
    ExportNamedDeclaration: (node) => {
      if (node.source !== null) fromModule({ offset: node.start, module: node.source.value, verb: "a re-export" })
    },
    ImportExpression: (node) => refuse({ offset: node.start, construct: "a dynamic import()" }),
    MetaProperty: (node) => {
      if (node.meta.name === "import") refuse({ offset: node.start, construct: "import.meta" })
    },
    Identifier: (node) => {
      if (refusedName(node.name)) refuse({ offset: node.start, construct: node.name })
    },
    Literal: (node) => {
      if (P.isString(node.value) && refusedName(node.value))
        refuse({ offset: node.start, construct: '"' + node.value + '" as a string' })
    },
    TemplateElement: (node) => {
      const text = node.value.cooked
      if (P.isString(text) && refusedName(text)) refuse({ offset: node.start, construct: "`" + text + "` as a string" })
    }
  }).visit(parsed.program)
  return findings
}
