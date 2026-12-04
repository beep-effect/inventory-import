/**
 * Every identifier the experiment's composer gives, read from the source: the table matches a value type by its
 * schema's identifier and the adapter knows the calendar day by it, so no two declarations may share one.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { $I } from "./identity.ts"

// Every source file of the experiment, as text, keyed by its path from this folder.
const sources: Record<string, string> = import.meta.glob(["../**/*.ts", "../**/*.tsx", "!./identity.test.ts"], {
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
    A.map((match) => ({ file, argument: match[1] ?? "" }))
  )
)

const isLiteral = ({ argument }: { readonly argument: string }): boolean => Str.startsWith('"')(argument)

const named = A.map(A.filter(calls, isLiteral), ({ argument }) => Str.slice(1, -1)(argument))

describe("the experiment's composer", () => {
  it("is made with the scratchpad's package name", () => {
    expect($I.packageName).toBe("@inventory/scratchpad")
  })

  it("reads every file that names something", () => {
    expect(A.length(named)).toBeGreaterThan(150)
    expect(named).toEqual(expect.arrayContaining(["ObjectType", "Day", "DateValue", "ValueTypeApiName"]))
  })

  it("gives every name as a literal, but the page factory's, which passes its caller's", () => {
    expect(A.filter(calls, (call) => !isLiteral(call))).toEqual([
      { file: "../core/Page/Page.model.ts", argument: "identifier" }
    ])
  })

  it("gives no identifier twice", () => {
    const twice = pipe(
      A.groupBy(named, (name) => name),
      R.filter((places) => A.length(places) > 1),
      R.keys
    )
    expect(twice).toEqual([])
  })
})
