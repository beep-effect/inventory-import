/**
 * The safe fix of `option-identity:check`: each shape it rewrites, with the text it writes; each shape it leaves, still
 * refused; the import of `identity` or of `effect/Function` kept while read and removed with its last use; and the
 * places of one file settling within the passes, alone and through the service with the real registry.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import type { FixOutcome } from "../src/commands/Fix/Fix.schema.ts"
import { FixEnd, FixSubject } from "../src/commands/Fix/Fix.schema.ts"
import { fixedPoint } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { optionIdentitySpec } from "../src/commands/Laws/LoopLaws.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { expectFixedPointAt, withFixes } from "./support/fixes.ts"
import { inTree } from "./support/tree.ts"

/** A file the law reads: tooling, where the defaults law does not. */
const file = "packages/tooling/x/src/a.ts"

/** Effect's `Option`, imported whole as the law and its fix ask. */
const optionLine = 'import * as O from "effect/Option"\n'

/** Effect's `identity`, imported by its name. */
const identityLine = 'import { identity } from "effect/Function"\n'

/** The fix run on `source`, read as `file`, until it settles. */
const settledOf = (source: string): FixOutcome =>
  fixedPoint(FixSubject.make({ file, source, hashedKit: [] }), [optionIdentitySpec])

/** The text the fix makes of `source`. */
const fixed = (source: string): string => settledOf(source).text

/** The lines of `source` the law refuses. */
const refused = (source: string): ReadonlyArray<number> =>
  foundIn(readListed({ file, source }, optionIdentitySpec.offsets))

/** `source`, read as `file`, fixed by the service. */
const fixedBy = Effect.fnUntraced(function* (source: string): Effect.fn.Return<FixOutcome, never, SafeFixes> {
  const fixes = yield* SafeFixes
  return yield* fixes.fixFile({ file, source })
})

/** The places the fix rewrites, each from a shape found in the ledgers, with the whole file before and after. */
const rewritten: ReadonlyArray<{ readonly name: string; readonly before: string; readonly after: string }> = [
  {
    name: "a data-first call with an identity arrow",
    before: `${optionLine}export const count = O.match(R.get(ledger.success, file), { onNone: () => 0, onSome: (n) => n })\n`,
    after: `${optionLine}export const count = O.getOrElse(R.get(ledger.success, file), () => 0)\n`
  },
  {
    name: "a data-last call whose identity stays read elsewhere",
    before: `import { identity, pipe } from "effect/Function"\n${optionLine}export const lang = pipe(found, O.match({ onNone: () => "ts", onSome: identity }))\nexport const same = A.map(langs, identity)\n`,
    after: `import { identity, pipe } from "effect/Function"\n${optionLine}export const lang = pipe(found, O.getOrElse(() => "ts"))\nexport const same = A.map(langs, identity)\n`
  },
  {
    name: "a data-first call whose identity is read nowhere else",
    before: `${identityLine}${optionLine}export const globs = O.match(found, { onNone: () => A.of(turboDefault), onSome: identity })\n`,
    after: `${optionLine}export const globs = O.getOrElse(found, () => A.of(turboDefault))\n`
  },
  {
    name: "a data-last call whose onNone states its type",
    before: `${optionLine}export const entry = pipe(found, O.match({ onNone: (): SchemaIndexEntry => combinator, onSome: (entry) => entry }))\n`,
    after: `${optionLine}export const entry = pipe(found, O.getOrElse((): SchemaIndexEntry => combinator))\n`
  },
  {
    name: "a call whose option is a chain of calls",
    before: `${optionLine}export const line = O.match(A.head(Str.split("\\n")(Str.trim(text))), { onNone: () => "", onSome: (line) => line })\n`,
    after: `${optionLine}export const line = O.getOrElse(A.head(Str.split("\\n")(Str.trim(text))), () => "")\n`
  },
  {
    name: "a data-last call whose onNone builds a record",
    before: `${optionLine}export const kept = pipe(lost, O.match({ onNone: () => PlanFinding.cases.Keeps.make({ plan: 1 }), onSome: (lost) => lost }))\n`,
    after: `${optionLine}export const kept = pipe(lost, O.getOrElse(() => PlanFinding.cases.Keeps.make({ plan: 1 })))\n`
  },
  {
    name: "a data-first call with a word for none",
    before: `${optionLine}export const shown = O.match(after, { onNone: () => "null", onSome: (text) => text })\n`,
    after: `${optionLine}export const shown = O.getOrElse(after, () => "null")\n`
  },
  {
    name: "a data-last call whose onNone has a body",
    before: `${identityLine}${optionLine}export const value = pipe(found, O.match({\n  onNone: () => {\n    const made = make()\n    return made\n  },\n  onSome: identity\n}))\n`,
    after: `${optionLine}export const value = pipe(found, O.getOrElse(() => {\n    const made = make()\n    return made\n  }))\n`
  },
  {
    name: "a data-last call that falls back to a field",
    before: `${optionLine}export const id = pipe(found, O.match({ onNone: () => sort.id, onSome: (found) => found }))\n`,
    after: `${optionLine}export const id = pipe(found, O.getOrElse(() => sort.id))\n`
  },
  {
    name: "a call inside a template",
    before: `${optionLine}export const row = \`\${O.match(module.summary, { onNone: () => "-", onSome: (text) => text })}\`\n`,
    after: `${optionLine}export const row = \`\${O.getOrElse(module.summary, () => "-")}\`\n`
  },
  {
    name: "a shorthand onNone",
    before: `${identityLine}${optionLine}export const value = O.match(found, { onNone, onSome: identity })\n`,
    after: `${optionLine}export const value = O.getOrElse(found, onNone)\n`
  },
  {
    name: "an onSome written before its onNone",
    before: `${optionLine}export const value = O.match(found, { onSome: (a) => a, onNone: () => 0 })\n`,
    after: `${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "an identity arrow whose body is in brackets",
    before: `${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: (a) => (a) })\n`,
    after: `${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "a member identity of effect/Function imported whole, read nowhere else",
    before: `import * as F from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: F.identity })\n`,
    after: `${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "a data-last call whose onSome is F.identity",
    before: `import * as F from "effect/Function"\n${optionLine}export const value = pipe(found, O.match({ onNone: () => 0, onSome: F.identity }))\n`,
    after: `${optionLine}export const value = pipe(found, O.getOrElse(() => 0))\n`
  },
  {
    name: "an onNone that is a function named, not an arrow",
    before: `${optionLine}export const value = O.match(found, { onNone: makeFallback, onSome: (a) => a })\n`,
    after: `${optionLine}export const value = O.getOrElse(found, makeFallback)\n`
  },
  {
    name: "a place in the onNone of an outer match whose onSome is not an identity",
    before: `${optionLine}export const value = O.match(x, { onNone: () => O.match(y, { onNone: () => 0, onSome: (a) => a }), onSome: (b) => b + 1 })\n`,
    after: `${optionLine}export const value = O.match(x, { onNone: () => O.getOrElse(y, () => 0), onSome: (b) => b + 1 })\n`
  },
  {
    name: "a place after text that is not ASCII",
    before: `${optionLine}export const label = "Größe ✓ 📦"\nexport const value = O.match(found, { onNone: () => "é", onSome: (a) => a })\n`,
    after: `${optionLine}export const label = "Größe ✓ 📦"\nexport const value = O.getOrElse(found, () => "é")\n`
  },
  {
    name: "an identity in the middle of an import written over several lines",
    before: `import {\n  dual,\n  identity,\n  pipe\n} from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    after: `import {\n  dual,\n  pipe\n} from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "an identity last in an import written over several lines",
    before: `import {\n  dual,\n  identity\n} from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    after: `import {\n  dual\n} from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "an identity last before a trailing comma",
    before: `import { dual, identity, } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    after: `import { dual, } from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "an identity first among the names",
    before: `import { identity, pipe } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    after: `import { pipe } from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "an identity beside a type import",
    before: `import { identity, type LazyArg } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    after: `import { type LazyArg } from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\n`
  },
  {
    name: "an identity also exported, whose import stays",
    before: `${identityLine}${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\nexport { identity }\n`,
    after: `${identityLine}${optionLine}export const value = O.getOrElse(found, () => 0)\nexport { identity }\n`
  },
  {
    name: "an identity also read as a type, whose import stays",
    before: `${identityLine}${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\nexport type Same = typeof identity\n`,
    after: `${identityLine}${optionLine}export const value = O.getOrElse(found, () => 0)\nexport type Same = typeof identity\n`
  },
  {
    name: "an identity also read as a shorthand property, whose import stays",
    before: `${identityLine}${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\nexport const kit = { identity }\n`,
    after: `${identityLine}${optionLine}export const value = O.getOrElse(found, () => 0)\nexport const kit = { identity }\n`
  },
  {
    name: "an identity also read as a computed key, whose import stays",
    before: `${identityLine}${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\nexport const picked = x[identity]\n`,
    after: `${identityLine}${optionLine}export const value = O.getOrElse(found, () => 0)\nexport const picked = x[identity]\n`
  }
]

/** The places the fix leaves, each with why, that the law still refuses on the line given. */
const left: ReadonlyArray<{ readonly name: string; readonly source: string; readonly line: number }> = [
  {
    name: "an O that is not Effect's Option",
    source:
      'import * as O from "./mine.ts"\nexport const value = O.match(found, { onNone: () => 0, onSome: (a) => a })\n',
    line: 2
  },
  {
    name: "an O declared a second time",
    source: `${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: (a) => a })\nexport const other = (O: number) => O\n`,
    line: 2
  },
  {
    name: "an identity declared in the file",
    source: `${optionLine}const identity = <A>(a: A) => a\nexport const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    line: 3
  },
  {
    name: "an identity imported from elsewhere",
    source: `import { identity } from "./mine.ts"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    line: 3
  },
  {
    name: "an identity that is another name of effect/Function, renamed",
    source: `import { pipe as identity } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    line: 3
  },
  {
    name: "an identity shadowed by a parameter",
    source: `${identityLine}${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\nexport const f = (identity: number) => identity\n`,
    line: 3
  },
  {
    name: "an F.identity whose F is not effect/Function",
    source: `import * as F from "./mine.ts"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: F.identity })\n`,
    line: 3
  },
  {
    name: "an identity arrow with a type on its parameter",
    source: `${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: (a: number) => a })\n`,
    line: 2
  },
  {
    name: "an async identity arrow",
    source: `${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: async (a) => a })\n`,
    line: 2
  },
  {
    name: "an onNone written as a method",
    source: `${optionLine}export const value = O.match(found, { onNone() { return 0 }, onSome: (a) => a })\n`,
    line: 2
  },
  {
    name: "an onNone written as a getter",
    source: `${optionLine}export const value = O.match(found, { get onNone() { return () => 0 }, onSome: (a) => a })\n`,
    line: 2
  },
  {
    name: "an onNone under a computed key",
    source: `${optionLine}export const value = O.match(found, { ["onNone"]: () => 0, onSome: (a) => a })\n`,
    line: 2
  },
  {
    name: "a spread among the handlers",
    source: `${optionLine}export const value = O.match(found, { ...base, onSome: (a) => a })\n`,
    line: 2
  },
  {
    name: "a third handler",
    source: `${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: (a) => a, extra: 1 })\n`,
    line: 2
  },
  {
    name: "a spread argument",
    source: `${optionLine}export const value = O.match(...found, { onNone: () => 0, onSome: (a) => a })\n`,
    line: 2
  },
  {
    name: "a comment in the handlers outside onNone",
    source: `${optionLine}export const value = O.match(found, { onNone: () => 0, /* why */ onSome: (a) => a })\n`,
    line: 2
  },
  {
    name: "an identity whose import holds a comment the removal would lose",
    source: `import { dual, /* kept */ identity } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    line: 3
  },
  {
    name: "an identity whose import has a comment after it on its line",
    source: `import { identity } from "effect/Function" // why\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    line: 3
  },
  {
    name: "an identity imported beside a default import",
    source: `import Fn, { identity } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`,
    line: 3
  }
]

/** `depth` identity matches, each in the `onNone` of the next, the innermost falling back to 0. */
const nestedMatches = (depth: number): string =>
  A.reduce(A.range(1, depth), "0", (inner, level) => `O.match(x${level}, { onNone: () => ${inner}, onSome: identity })`)

/** What `nestedMatches` is once every level is written. */
const nestedFallbacks = (depth: number): string =>
  A.reduce(A.range(1, depth), "0", (inner, level) => `O.getOrElse(x${level}, () => ${inner})`)

describe("option-identity's fix, the shapes it rewrites", () => {
  it.each(rewritten)("rewrites $name", ({ after, before }) => {
    expect(fixed(before)).toBe(after)
  })

  it.each(rewritten)("leaves its own output of $name alone", ({ before }) => {
    expectFixedPointAt(optionIdentitySpec, { file, source: before })
  })

  it.each(rewritten)("leaves no place the law refuses where it rewrote $name", ({ before }) => {
    expect(refused(before)).not.toEqual([])
    expect(refused(fixed(before))).toEqual([])
  })

  it("keeps a comment inside onNone, which it copies whole", () => {
    const before = `${optionLine}export const value = O.match(found, { onNone: () => /* none */ 0, onSome: (a) => a })\n`
    expect(fixed(before)).toBe(`${optionLine}export const value = O.getOrElse(found, () => /* none */ 0)\n`)
  })
})

describe("option-identity's fix, the shapes it leaves", () => {
  it.each(left)("leaves $name, which the law still refuses", ({ line, source }) => {
    expect(fixed(source)).toBe(source)
    expect(refused(source)).toEqual([line])
  })

  it("leaves a file the defaults law reads, as the law does", () => {
    const source = `${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: (a) => a })\n`
    const outcome = fixedPoint(FixSubject.make({ file: "packages/x/src/a.ts", source, hashedKit: [] }), [
      optionIdentitySpec
    ])
    expect(outcome.text).toBe(source)
    expect(outcome.applied).toEqual([])
  })
})

describe("option-identity's fix, the import it leaves unread", () => {
  it("removes identity from among other names, after it or before it", () => {
    const middle = `import { dual, identity, pipe } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`
    expect(fixed(middle)).toBe(
      `import { dual, pipe } from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\n`
    )
    const last = `import { pipe, identity } from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`
    expect(fixed(last)).toBe(
      `import { pipe } from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\n`
    )
  })

  it("keeps effect/Function imported whole while another member of it is read", () => {
    const before = `import * as F from "effect/Function"\n${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: F.identity })\nexport const piped = F.pipe(1)\n`
    expect(fixed(before)).toBe(
      `import * as F from "effect/Function"\n${optionLine}export const value = O.getOrElse(found, () => 0)\nexport const piped = F.pipe(1)\n`
    )
  })

  it("writes three places of one file and the import's removal as one rewrite, settled in one pass", () => {
    const before = `${identityLine}${optionLine}export const a = O.match(x, { onNone: () => 0, onSome: identity })\nexport const b = pipe(y, O.match({ onNone: () => 1, onSome: identity }))\nexport const c = O.match(z, { onNone: () => 2, onSome: identity })\n`
    const outcome = settledOf(before)
    expect(outcome.text).toBe(
      `${optionLine}export const a = O.getOrElse(x, () => 0)\nexport const b = pipe(y, O.getOrElse(() => 1))\nexport const c = O.getOrElse(z, () => 2)\n`
    )
    expect(A.map(outcome.applied, (written) => written.pass)).toEqual([1])
    expect(outcome.passes).toBe(2)
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    expectFixedPointAt(optionIdentitySpec, { file, source: before })
  })

  it("rewrites a place inside another's onNone in the next pass, and removes the import with it", () => {
    const before = `${identityLine}${optionLine}export const a = O.match(x, { onNone: () => O.match(y, { onNone: () => 0, onSome: identity }), onSome: identity })\nexport const b = O.match(z, { onNone: () => 1, onSome: identity })\n`
    const outcome = settledOf(before)
    expect(outcome.text).toBe(
      `${optionLine}export const a = O.getOrElse(x, () => O.getOrElse(y, () => 0))\nexport const b = O.getOrElse(z, () => 1)\n`
    )
    expect(A.map(outcome.applied, (written) => written.pass)).toEqual([1, 1, 2])
    expect(outcome.passes).toBe(3)
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    expect(refused(outcome.text)).toEqual([])
    expectFixedPointAt(optionIdentitySpec, { file, source: before })
  })

  it("writes places nested five deep one level a pass, ending at the cap unsettled though every level is written", () => {
    const outcome = settledOf(`${identityLine}${optionLine}export const a = ${nestedMatches(5)}\n`)
    expect(outcome.text).toBe(`${optionLine}export const a = ${nestedFallbacks(5)}\n`)
    expect(A.map(outcome.applied, (written) => written.pass)).toEqual([1, 2, 3, 4, 5])
    expect(outcome.passes).toBe(5)
    expect(outcome.end).toEqual(FixEnd.cases.Unsettled.make({}))
  })

  it("writes a place inside another's first argument in the same pass, with the import's removal", () => {
    const before = `${identityLine}${optionLine}export const a = O.match(O.match(y, { onNone: () => 0, onSome: identity }), { onNone: () => 1, onSome: identity })\n`
    const outcome = settledOf(before)
    expect(outcome.text).toBe(`${optionLine}export const a = O.getOrElse(O.getOrElse(y, () => 0), () => 1)\n`)
    expect(A.map(outcome.applied, (written) => written.pass)).toEqual([1])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
  })

  it("removes the import with its line break when the file's lines end in CRLF", () => {
    const before = `import { identity } from "effect/Function"\r\nimport * as O from "effect/Option"\r\nexport const value = O.match(found, { onNone: () => 0, onSome: identity })\r\n`
    expect(fixed(before)).toBe(
      `import * as O from "effect/Option"\r\nexport const value = O.getOrElse(found, () => 0)\r\n`
    )
  })

  it("keeps effect/Function imported whole while a JSX name reads it, in a .tsx file", () => {
    const tsx = "packages/tooling/x/src/a.tsx"
    const fixedTsx = (source: string): string =>
      fixedPoint(FixSubject.make({ file: tsx, source, hashedKit: [] }), [optionIdentitySpec]).text
    const head = `import * as F from "effect/Function"\n${optionLine}`
    const matched = "export const value = O.match(found, { onNone: () => 0, onSome: F.identity })\n"
    const written = "export const value = O.getOrElse(found, () => 0)\n"
    const member = "export const box = <F.Box />\n"
    const element = "export const own = <F></F>\n"
    expect(fixedTsx(`${head}${matched}${member}`)).toBe(`${head}${written}${member}`)
    expect(fixedTsx(`${head}${matched}${element}`)).toBe(`${head}${written}${element}`)
  })
})

describe("option-identity's fix through the service", () => {
  it.effect(
    "is in the registry of laws with a safe fix, which SafeFixes runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = `${identityLine}${optionLine}export const value = O.match(found, { onNone: () => 0, onSome: identity })\n`
      const outcome = yield* inTree({}, fixedBy(source).pipe(withFixes(SafeFixes.layer)))
      expect(outcome.text).toBe(`${optionLine}export const value = O.getOrElse(found, () => 0)\n`)
      expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    })
  )
})
