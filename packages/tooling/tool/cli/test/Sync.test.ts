import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import {
  anchorless,
  arrayOf,
  blankComments,
  dropTrailingCommas,
  fits,
  isLocalPath,
  lineAt,
  objectOf,
  renderArray,
  stringValues,
  stringsIn
} from "../src/Sync.rules.ts"
import { Drift, Plan, modeOf, repaired } from "../src/Sync.schema.ts"
import { decodeJsonc } from "../src/Text.schema.ts"

/** Where a path from the repository's root ends up: its segments, `..` and `.` resolved; none when it leaves the root. */
const resolved = (file: string): O.Option<ReadonlyArray<string>> =>
  Str.startsWith("/")(file)
    ? O.none()
    : A.reduce(Str.split("/")(file), O.some<ReadonlyArray<string>>([]), (at, part) =>
        O.flatMap(at, (parts) =>
          part === ".."
            ? O.map(A.init(parts), (rest) => rest)
            : part === "."
              ? O.some(parts)
              : O.some(A.append(parts, part))
        )
      )

// A text of distinct characters (the private-use block), so a character written twice or lost can be counted.
const marked = (length: number) =>
  A.join(
    A.makeBy(length, (i) => String.fromCharCode(0xe000 + i)),
    ""
  )
const counted = (text: string) =>
  A.reduce(Str.split("")(text), R.empty<string, number>(), (counts, char) =>
    R.set(counts, char, O.getOrElse(R.get(counts, char), () => 0) + 1)
  )

const config = A.join(
  [
    "{",
    '  // "extends": "./commented.json",',
    '  "extends": "./base.json", /* "extends": "./also-commented.json" */',
    '  "list": ["a", "b // not a comment", ["nested"]],',
    '  "scripts": { "check": "tsrs -p \\"x\\"" }',
    "}"
  ],
  "\n"
)

describe("the text a sync command reads and repairs", () => {
  it("blanks comments without moving a character, and leaves a string that looks like one", () => {
    const blanked = blankComments(config)
    expect(blanked.length).toBe(config.length)
    expect(blanked).not.toContain("commented")
    expect(blanked).toContain('"b // not a comment"')
    expect(blankComments('{ "a": 1 } /* never closed')).toBe('{ "a": 1 }                ')
  })

  it("drops a trailing comma before a closing bracket and keeps one inside a string, an escaped quote too", () => {
    expect(dropTrailingCommas('{ "label": "a,}", "list": [1, 2 ,\n ], "q": "say \\",]", }')).toBe(
      '{ "label": "a,}", "list": [1, 2 \n ], "q": "say \\",]" }'
    )
  })

  it.effect("decodes a value whose text ends in a comma and a bracket as it is written", () =>
    Effect.map(
      decodeJsonc(S.Struct({ label: S.String, list: S.Array(S.Finite) }))(
        "config.jsonc",
        '{\n  // a comment\n  "label": "label,}",\n  "list": [1, 2,],\n}'
      ),
      (decoded) => expect(decoded).toEqual({ label: "label,}", list: [1, 2] })
    )
  )

  it("finds a key's string, array and object where the file writes them, not where a comment does", () => {
    const found = stringValues("extends")(config)
    expect(A.map(found, (one) => one.value)).toEqual(["./base.json"])
    expect(A.map(found, (one) => Str.slice(one.start, one.end)(config))).toEqual(["./base.json"])
    const list = O.getOrThrow(arrayOf("list")(config))
    expect(Str.slice(list.start, list.end)(config)).toBe('["a", "b // not a comment", ["nested"]]')
    expect(A.map(stringsIn(list)(config), (one) => one.value)).toEqual(["a", "b // not a comment", "nested"])
    const scripts = O.getOrThrow(objectOf("scripts")(config))
    expect(Str.slice(scripts.start, scripts.end)(config)).toBe('{ "check": "tsrs -p \\"x\\"" }')
    expect(O.isNone(arrayOf("absent")(config))).toBe(true)
    expect(O.isNone(arrayOf("open")('{ "open": ["never closed" }'))).toBe(true)
    expect(lineAt(config)(list.start)).toBe(4)
  })

  it("writes an array on one line while the line stays within the print width, else one item a line", () => {
    const items = ['"package.json"', '"apps/*/package.json"']
    expect(renderArray({ indent: "  ", before: 12, after: 1 })(items)).toBe('["package.json", "apps/*/package.json"]')
    expect(renderArray({ indent: "  ", before: 84, after: 1 })(items)).toBe(
      '[\n    "package.json",\n    "apps/*/package.json"\n  ]'
    )
    expect(renderArray({ indent: "", before: 0, after: 0 })([])).toBe("[]")
  })

  it("fits a path to a workspace pattern and a name to a held pattern", () => {
    expect(fits("packages/*")("packages/kernel")).toBe(true)
    expect(fits("packages/*")("packages/catalog/domain")).toBe(false)
    expect(fits("packages/foundation/*/*")("packages/foundation/modeling/csv")).toBe(true)
    expect(fits("@alchemy.run/**")("@alchemy.run/cloudflare")).toBe(true)
    expect(fits("@alchemy.run/**")("alchemy")).toBe(false)
    expect(fits("oxlint")("oxlint-tsgolint")).toBe(false)
  })

  it("tells a path on this disk from an address and a package's name", () => {
    expect(A.map(["./a.json", "../../b.json", "node_modules/x/s.json"], isLocalPath)).toEqual([true, true, true])
    expect(A.map(["https://x.test/s.json", "@tsconfig/node22", "file:./x"], isLocalPath)).toEqual([false, false, false])
    expect(anchorless("../../node_modules/x/s.json")).toBe("node_modules/x/s.json")
    expect(anchorless("./tsconfig.base.json")).toBe("tsconfig.base.json")
  })

  it("repairs several places of one file from its end, and the same place once", () => {
    const place: {
      (end: number, text: string): (start: number) => Drift
      (start: number, end: number, text: string): Drift
    } = dual(3, (start: number, end: number, text: string) =>
      Drift.make({ file: "a", line: 1, what: "x", found: "", expected: text, start, end, text })
    )
    expect(repaired([place(0, 1, "AAA"), place(2, 3, "C"), place(2, 3, "C")])("abc")).toBe("AAAbC")
    expect(repaired([])("abc")).toBe("abc")
  })

  it("a dry run wins over a write, and neither is a check", () => {
    expect(modeOf({ write: true, dryRun: true })).toBe("DryRun")
    expect(modeOf({ write: true, dryRun: false })).toBe("Write")
    expect(modeOf({ write: false, dryRun: false })).toBe("Check")
  })
})

/** Whether a file's repairs keep each character no repair replaces exactly once, and lose the replaced ones. */
const keepsOnce = (own: ReadonlyArray<Drift>): boolean => {
  const length = A.reduce(own, 0, (most, drift) => Math.max(most, drift.start, drift.end)) + 2
  const counts = counted(repaired(own)(marked(length)))
  const kept = A.makeBy(length, (i) => O.getOrElse(R.get(counts, String.fromCharCode(0xe000 + i)), () => 0))
  const expected = A.makeBy(length, (i) => (A.some(own, (drift) => drift.start <= i && i < drift.end) ? 0 : 1))
  return A.every(kept, (count, i) => count === expected[i])
}

/** Conflicts share a file and a start, or intersect, unless the replacements are identical. */
const permitted = (drifts: ReadonlyArray<Drift>): boolean =>
  A.every(drifts, (left, index) =>
    A.every(A.drop(drifts, index + 1), (right) => {
      if (left.file !== right.file) return true
      const [first, second] = left.start <= right.start ? [left, right] : [right, left]
      return first.start === second.start
        ? first.end === second.end && first.text === second.text
        : first.end <= second.start
    })
  )

/**
 * Repairs drawn the way a plan's meet: two files and a dozen offsets, so two repairs of one file often touch the same
 * characters. Each is decoded through `Drift` and the whole through `Plan`, which decide what a plan may hold.
 */
class Candidate extends S.Opaque<Candidate, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: file names of a fixture, not members
    file: S.Literals(["a.ts", "b/c.ts"]),
    line: S.Int.check(S.isBetween({ minimum: 1, maximum: 3 })),
    // literal-case: the place words of a fixture, not a member
    what: S.Literal("a place"),
    // literal-case: the found text of a fixture, not a member
    found: S.Literal("x"),
    // literal-case: the expected text of a fixture, not a member
    expected: S.Literal("y"),
    start: S.Int.check(S.isBetween({ minimum: 0, maximum: 12 })),
    end: S.Int.check(S.isBetween({ minimum: 0, maximum: 12 })),
    text: S.String.check(S.isMaxLength(3))
  })
) {}

describe("a plan's repairs, generated from the schema", () => {
  // Every plan the schema allows writes each file inside the repository, and keeps every character of it that no
  // repair replaces exactly once, in place: no repair writes a part of the file twice or loses one.
  it.prop(
    "keep every character outside the stretches they replace once, in files inside the repository",
    [Arbitrary.schema(Plan)],
    ([plan]) => {
      for (const drift of plan.drifts) {
        expect([drift.file, O.isSome(resolved(drift.file))]).toEqual([drift.file, true])
      }
      for (const [, own] of R.toEntries(A.groupBy(plan.drifts, (drift) => drift.file))) {
        // A longer file says nothing more, and the private-use block holds 6,400 characters.
        if (A.some(own, (drift) => drift.end > 6000)) continue
        expect(keepsOnce(own)).toBe(true)
      }
    }
  )

  it("refuses different replacements for the same span and accepts identical and adjacent edits", () => {
    const first = Drift.make({
      file: "a.ts",
      line: 1,
      start: 0,
      end: 2,
      text: "first",
      what: "fixture",
      found: "old",
      expected: "new"
    })
    const plan = (second: Drift) => S.decodeOption(Plan)({ checked: 1, drifts: [first, second], problems: [] })
    assertNone(plan(Drift.make(Struct.assign(first, { text: "different" }))))
    expect(plan(Drift.make(Struct.assign(first, {})))).toEqual(
      O.some(Plan.make({ checked: 1, drifts: [first, first], problems: [] }))
    )
    const adjacent = Drift.make(Struct.assign(first, { start: 2, end: 4 }))
    expect(plan(adjacent)).toEqual(O.some(Plan.make({ checked: 1, drifts: [first, adjacent], problems: [] })))
  })

  it.prop(
    "decodes every compatible list and refuses every conflict",
    [Arbitrary.schema(S.Array(Candidate).check(S.isMaxLength(5))), Arbitrary.schema(S.Natural)],
    ([candidates, offset]) => {
      const valid = A.filterMap(
        candidates,
        Filter.fromPredicateOption((candidate) => S.decodeOption(Drift)(candidate))
      )
      const start = offset % 10
      const at: {
        (end: number, text: string): (start: number) => Drift
        (start: number, end: number, text: string): Drift
      } = dual(3, (start: number, end: number, text: string) =>
        Drift.make({ file: "a.ts", line: 1, what: "a place", found: "x", expected: "y", start, end, text })
      )
      for (const drifts of [
        valid,
        [at(start, start + 1, "a"), at(start + 2, start + 3, "b"), at(start + 4, start + 5, "c")],
        [at(start, start, "same"), at(start, start, "same")],
        [at(start, start, "first"), at(start, start, "second")]
      ]) {
        const plan = S.decodeOption(Plan)({ checked: drifts.length, drifts, problems: [] })
        expect(O.isSome(plan)).toBe(permitted(drifts))
      }
    }
  )

  it("starts with empty collections when only the checked count is supplied", () => {
    expect(Plan.make({ checked: 1 })).toMatchObject({ checked: 1, drifts: [], problems: [] })
  })
})
