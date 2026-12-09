/**
 * Every identifier the experiment's composer gives, read from the source: the table matches a value type by its
 * schema's identifier, so no two declarations may share one. The port and the table's schemas moved to
 * `@beep/table-schema`, whose own composer names them; what is read here is what the experiment still declares.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

// Every source file of the experiment, as text, keyed by its path from this folder.
const sources: Record<string, string> = import.meta.glob(["../../**/*.ts", "../../**/*.tsx", "!./identity.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true
})

// A call of a verb and its first argument as written, with comments taken out so a doc example is not read as one.
const calls = A.flatMap(R.toEntries(sources), ([file, text]) =>
  pipe(
    text,
    Str.replace(/\/\*[\s\S]*?\*\//g, ""),
    Str.replace(/^\s*\/\/.*$/gm, ""),
    Str.matchAll(/\$I\.(?:id|annotate|named)\(\s*("[^"]*"|[^,)]+)/g),
    A.fromIterable,
    A.map((match) => ({ file, argument: A.get(match, 1).pipe(O.getOrThrow) }))
  )
)

const isLiteral = ({ argument }: { readonly argument: string }): boolean => Str.startsWith('"')(argument)

const named = A.map(A.filter(calls, isLiteral), ({ argument }) => Str.slice(1, -1)(argument))

// Every module that declares the experiment's schemas, loaded: a name given through a factory such as Page, or written
// into an identifier annotation by hand, shows only on the schema itself.
const modules: Record<string, Record<string, unknown>> = import.meta.glob(
  ["../../table/**/*.ts", "../../kit/**/*.ts", "../../source/**/*.ts", "!../../**/*.test.ts", "!../../**/*.types.ts"],
  { eager: true }
)

// The identifier each exported schema declares itself, once per schema: `index.ts` re-exports its module's schemas.
const declared = pipe(
  R.toEntries(modules),
  A.flatMap(([file, exports]) =>
    pipe(
      R.toEntries(exports),
      A.flatMap(([name, value]) => (S.isSchema(value) ? [{ file, name, value }] : [])),
      A.map(({ file, name, value }) =>
        O.map(O.fromNullishOr(SchemaAST.resolveIdentifier(value.ast)), (identifier) => ({
          file,
          name,
          value,
          identifier
        }))
      ),
      A.getSomes
    )
  ),
  A.dedupeWith((a, b) => a.value === b.value)
)

describe("the experiment's composer", () => {
  it("is made with the scratchpad's package name", () => {
    expect($I.packageName).toBe("@inventory/scratchpad")
  })

  it("reads every file that names something", () => {
    // The table's own names moved to `@inventory/data-table` with its code: what is left names the Items harness.
    expect(A.length(named)).toBeGreaterThan(10)
    expect(named).toEqual(expect.arrayContaining(["AnnotatedItemRow", "EveryTypeRow", "HeldItems", "TableTab"]))
  })

  it("gives every name as a literal", () => {
    expect(A.filter(calls, (call) => !isLiteral(call))).toEqual([])
  })

  it("keys every service through the composer, never by a string written by hand", () => {
    const keys = A.flatMap(R.toEntries(sources), ([file, text]) =>
      pipe(
        text,
        Str.replace(/\/\*[\s\S]*?\*\//g, ""),
        Str.replace(/^\s*\/\/.*$/gm, ""),
        Str.matchAll(/Context\.Service<[\s\S]*?>\(\)\(\s*([^\s)]+)/g),
        A.fromIterable,
        A.map((match) => ({ file, key: A.get(match, 1).pipe(O.getOrThrow) }))
      )
    )
    expect(A.length(keys)).toBeGreaterThan(1)
    expect(A.filter(keys, ({ key }) => !Str.startsWith("$I.id(")(key))).toEqual([])
  })

  it("gives no identifier twice", () => {
    const twice = pipe(
      A.groupBy(named, (name) => name),
      R.filter((places) => A.length(places) > 1),
      R.keys
    )
    expect(twice).toEqual([])
  })

  it("names every exported schema, and no two schemas share an identifier", () => {
    expect(A.length(declared)).toBeGreaterThan(1)
    expect(
      pipe(
        A.filter(declared, ({ identifier }) => !Str.startsWith(`${$I.packageName}/`)(identifier)),
        A.map(({ file, name, identifier }) => `${file} ${name}: ${identifier}`)
      )
    ).toEqual([])
    const twice = pipe(
      A.groupBy(declared, ({ identifier }) => identifier),
      R.filter((schemas) => A.length(schemas) > 1),
      R.map(A.map(({ file, name }) => `${file} ${name}`))
    )
    expect(twice).toEqual({})
  })
})
