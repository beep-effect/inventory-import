import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { TomlLocalDate } from "@beep/toml/TomlDateTime"
import type { TomlArrayTableHeader, TomlKeyValue, TomlTableHeader } from "@beep/toml/TomlNode"
import { TomlExpression } from "@beep/toml/TomlNode"

import type { TomlSemanticErrorCodeRaw } from "../src/internal/diagnostics.ts"
import { RawTomlError } from "../src/internal/diagnostics.ts"
import { parseExpressions } from "../src/internal/parser.ts"
import { analyze, buildValue } from "../src/internal/semantic.ts"

function analyzeSrc(src: string): void {
  analyze(parseExpressions(src))
}

function build(src: string): Record<string, unknown> {
  const value = buildValue(parseExpressions(src))
  if (!P.isObject(value)) {
    assert.fail("expected the built TOML root to be a table")
  }
  return value
}

const semanticFailure = (src: string): RawTomlError =>
  Result.match(
    Result.try(() => analyze(parseExpressions(src))),
    {
      onFailure: (error) =>
        RawTomlError.is(error) ? error : assert.fail(`expected RawTomlError, got ${String(error)}`),
      onSuccess: () => assert.fail("expected RawTomlError, but nothing was thrown")
    }
  )

const assertSemanticError = (expected: { readonly src: string; readonly code: TomlSemanticErrorCodeRaw }): void => {
  assert.strictEqual(semanticFailure(expected.src).diagnostic.code, expected.code)
}

const assertSemanticErrorAt = (expected: {
  readonly src: string
  readonly code: TomlSemanticErrorCodeRaw
  readonly offset: number
}): void => {
  const error = semanticFailure(expected.src)
  assert.strictEqual(error.diagnostic.code, expected.code)
  assert.strictEqual(error.diagnostic.offset, expected.offset)
}

describe("semantic", () => {
  describe("duplicate keys", () => {
    it("rejects a plain duplicate key", () => {
      assertSemanticErrorAt({ src: "a=1\na=2", code: "DuplicateKey", offset: 4 })
    })
    it("rejects a quoted respelling of the same key", () => {
      assertSemanticErrorAt({ src: 'a=1\n"a"=2', code: "DuplicateKey", offset: 4 })
    })
    it("rejects a duplicate key inside a table section", () => {
      assertSemanticError({ src: "[t]\nx=1\nx=2", code: "DuplicateKey" })
    })
    it("rejects assigning over a dotted-created table [invalid/table/append-with-dotted-keys-05]", () => {
      assertSemanticError({ src: "a.b.c=1\na.b=2", code: "DuplicateKey" })
    })
    it("rejects overwriting a dotted-created table with an inline table [invalid/inline-table/overwrite-01]", () => {
      assertSemanticError({ src: "a.b=0\na={}", code: "DuplicateKey" })
    })
    it("rejects assigning over an array-of-tables name from its parent section [invalid/table/overwrite-array-in-parent]", () => {
      assertSemanticError({ src: "[[p.arr]]\n[p]\narr=2", code: "DuplicateKey" })
    })
    it("allows the same key name in different tables", () => {
      assert.deepStrictEqual(build("a=1\n[t]\na=2"), { a: 1, t: { a: 2 } })
    })
  })

  describe("table redefinition", () => {
    it("allows defining a super-table after its sub-table", () => {
      assert.deepStrictEqual(build("[a.b]\n[a]"), { a: { b: {} } })
    })
    it("rejects defining the same table twice", () => {
      assertSemanticErrorAt({ src: "[a]\n[a]", code: "TableRedefined", offset: 5 })
    })
    it("rejects a table header over an existing value", () => {
      assertSemanticError({ src: "a=1\n[a]", code: "TableRedefined" })
    })
    it("rejects promoting the implicit super-table twice [invalid/table/super-twice]", () => {
      assertSemanticError({ src: "[a.b]\n[a]\n[a]", code: "TableRedefined" })
    })
    it("rejects reopening an explicitly defined sub-table", () => {
      assertSemanticError({ src: "[a.b]\n[a]\n[a.b]", code: "TableRedefined" })
    })
    it("rejects a header over a key defined in the parent table [invalid/table/redefine-01]", () => {
      assertSemanticError({ src: "[a]\nb=1\n[a.b]", code: "TableRedefined" })
    })
    it("rejects header navigation through a value", () => {
      assertSemanticError({ src: "a=1\n[a.b]", code: "TableRedefined" })
    })
    it("allows a sibling sub-table after the super-table is promoted", () => {
      assert.deepStrictEqual(build("[a.b]\n[a]\n[a.c]"), { a: { b: {}, c: {} } })
    })
  })

  describe("dotted keys vs headers", () => {
    it("allows same-section dotted reuse", () => {
      assert.deepStrictEqual(build("[a]\nb.c=1\nb.d=2"), { a: { b: { c: 1, d: 2 } } })
    })
    it("rejects a header landing on a dotted-created table [invalid/table/redefine-02]", () => {
      assertSemanticError({ src: "[a]\nb.c=1\n[a.b]", code: "TableRedefined" })
    })
    it("rejects a header landing on a dotted-created value [invalid/table/redefine-03 (final segment is the dotted-created t3)]", () => {
      assertSemanticError({ src: "[t1]\nt2.t3.v=0\n[t1.t2.t3]", code: "TableRedefined" })
    })
    it("allows a header to define a new sub-table inside a dotted-created table [valid/spec-1.0.0/table-9]", () => {
      assert.deepStrictEqual(build('[fruit]\napple.color="red"\n[fruit.apple.texture]\nsmooth=true'), {
        fruit: { apple: { color: "red", texture: { smooth: true } } }
      })
    })
    it("allows an array-table header inside a dotted-created table [valid/table/array-within-dotted]", () => {
      assert.deepStrictEqual(build('[fruit]\napple.color="red"\n[[fruit.apple.seeds]]\nsize=2'), {
        fruit: { apple: { color: "red", seeds: [{ size: 2 }] } }
      })
    })
    it("rejects dotted extension of a header-implicit table [invalid/table/append-with-dotted-keys-01 (shape)]", () => {
      assertSemanticError({ src: "[a.b.c]\n[a]\nb.d=1", code: "DottedKeyConflict" })
    })
    it("rejects dotted extension of an explicitly defined table [invalid/inline-table/overwrite-09 (shape)]", () => {
      assertSemanticError({ src: "[a.b]\nx.y=1\n[a]\nb.z=1", code: "DottedKeyConflict" })
    })
    it("rejects dotted keys through a value", () => {
      assertSemanticError({ src: "a.b=1\na.b.c=2", code: "DottedKeyConflict" })
    })
    it("rejects dotted keys extending a plain value", () => {
      assertSemanticError({ src: "a=1\na.b=2", code: "DottedKeyConflict" })
    })
  })

  describe("arrays of tables", () => {
    it("appends one element per [[t]] header", () => {
      assert.deepStrictEqual(build("[[t]]\nx=1\n[[t]]\nx=2"), { t: [{ x: 1 }, { x: 2 }] })
    })
    it("defines sub-tables on the last element", () => {
      assert.deepStrictEqual(build("[[t]]\n[t.sub]\nx=1"), { t: [{ sub: { x: 1 } }] })
    })
    it("keeps earlier-element sub-tables when a new element is appended", () => {
      assert.deepStrictEqual(build("[[a]]\n[a.b]\n[[a]]"), { a: [{ b: {} }, {}] })
    })
    it("allows promoting the implicit parent of an array table [valid/table/array-implicit-and-explicit-after]", () => {
      assert.deepStrictEqual(build("[[a.b]]\nx=1\n[a]\ny=2"), { a: { b: [{ x: 1 }], y: 2 } })
    })
    it("scopes dotted keys to each array element [valid/key/dotted-04]", () => {
      assert.deepStrictEqual(build("[[arr]]\na.b.c=1\na.b.d=2\n[[arr]]\na.b.c=3"), {
        arr: [{ a: { b: { c: 1, d: 2 } } }, { a: { b: { c: 3 } } }]
      })
    })
    it("rejects [[t]] over an explicit table", () => {
      assertSemanticError({ src: "[t]\n[[t]]", code: "ArrayOfTablesConflict" })
    })
    it("rejects [[t]] over a static array [invalid/array/tables-01]", () => {
      assertSemanticError({ src: "t=[1]\n[[t]]", code: "ArrayOfTablesConflict" })
    })
    it("rejects [t] over an array of tables", () => {
      assertSemanticError({ src: "[[t]]\n[t]", code: "TableRedefined" })
    })
    it("rejects reopening an array-of-tables name as a plain table [invalid/array/tables-02]", () => {
      assertSemanticError({ src: "[[f]]\n[[f.v]]\n[f.v]", code: "TableRedefined" })
    })
    it("rejects dotted keys through an array-of-tables name [invalid/table/append-with-dotted-keys-03]", () => {
      assertSemanticError({ src: "[[a.b]]\n[a]\nb.y=2", code: "DottedKeyConflict" })
    })
    it("rejects a dotted key landing on an array-of-tables name [invalid/array/extend-defined-aot]", () => {
      assertSemanticError({ src: "[[tab.arr]]\n[tab]\narr.val1=1", code: "DottedKeyConflict" })
    })
    it("rejects header navigation into a static array [invalid/array/extending-table]", () => {
      assertSemanticError({ src: "a=[{b=1}]\n[a.c]", code: "ArrayOfTablesConflict" })
    })
  })

  describe("inline tables", () => {
    it("accepts dotted keys scoped to one inline table [valid/inline-table/key-dotted-02 (shape)]", () => {
      assert.deepStrictEqual(build("t={a.b.c=1, a.b.d=2}"), { t: { a: { b: { c: 1, d: 2 } } } })
    })
    it("accepts repeated inline-table shapes across array elements [valid/inline-table/key-dotted-05]", () => {
      assert.deepStrictEqual(build("arr=[{a.b=1}, {a.b=2}]"), { arr: [{ a: { b: 1 } }, { a: { b: 2 } }] })
    })
    it("rejects extending an inline table with a header", () => {
      assertSemanticError({ src: "a={b=1}\n[a.c]", code: "InlineTableExtended" })
    })
    it("rejects extending an inline table with a dotted key", () => {
      assertSemanticErrorAt({ src: "a={b=1}\na.c=2", code: "InlineTableExtended", offset: 8 })
    })
    it("rejects a header reopening a sub-key of an inline table [invalid/inline-table/overwrite-02]", () => {
      assertSemanticError({ src: "a={}\n[a.b]", code: "InlineTableExtended" })
    })
    it("rejects redefining an inline table name with a header", () => {
      assertSemanticError({ src: "a={}\n[a]", code: "TableRedefined" })
    })
    it("rejects [[...]] through an inline table [invalid/inline-table/overwrite-04]", () => {
      assertSemanticError({ src: "i={n={}}\n[[i.n]]", code: "InlineTableExtended" })
    })
    it("rejects duplicate keys inside an inline table [invalid/inline-table/duplicate-key-01]", () => {
      assertSemanticError({ src: "a={b=1, b=2}", code: "DuplicateKey" })
    })
    it("rejects dotted duplicates inside an inline table [invalid/inline-table/duplicate-key-02]", () => {
      assertSemanticError({ src: "t={a.dupe=1, a.dupe=2}", code: "DuplicateKey" })
    })
    it("rejects overwriting a dotted-created inline sub-table [invalid/inline-table/overwrite-10]", () => {
      assertSemanticError({ src: "a={b.a=1, b=2}", code: "DuplicateKey" })
    })
    it("rejects extending a closed nested inline table [invalid/inline-table/duplicate-key-03 / overwrite-08]", () => {
      assertSemanticError({ src: 't={f={a.c="red"}, f.a.t=1}', code: "InlineTableExtended" })
    })
    it("rejects dotted keys through an inline value [invalid/inline-table/duplicate-key-04]", () => {
      assertSemanticError({ src: 't={a.b=1, a.b.c="x"}', code: "DottedKeyConflict" })
    })
    it("rejects dotted extension of an inline scalar entry [invalid/table/append-with-dotted-keys-07]", () => {
      assertSemanticError({ src: 'a={k1=1, k1.name="joe"}', code: "DottedKeyConflict" })
    })
    it("validates inline tables nested inside arrays", () => {
      assertSemanticError({ src: "arr=[{b=1, b=2}]", code: "DuplicateKey" })
    })
    it("validates inline tables nested inside nested arrays", () => {
      assertSemanticError({ src: "arr=[[{b=1, b=2}]]", code: "DuplicateKey" })
    })
  })

  describe("buildValue", () => {
    it("returns an empty object for an empty document", () => {
      assert.deepStrictEqual(build(""), {})
    })
    it("materializes a mixed document into plain values", () => {
      const src = A.join(
        [
          'title = "TOML Example"',
          "[owner]",
          'name = "Tom"',
          "dob = 1979-05-27",
          "big = 9223372036854775807",
          "ratio = 0.5",
          "active = true",
          'tags = ["a", "b", 3]',
          "point = { x = 1, y = 2 }",
          "[[products]]",
          "sku = 1",
          "[[products]]",
          "sku = 2",
          'color.name = "red"'
        ],
        "\n"
      )
      const expected = {
        title: "TOML Example",
        owner: {
          name: "Tom",
          dob: TomlLocalDate.make({ year: 1979, month: 5, day: 27 }),
          big: 9223372036854775807n,
          ratio: 0.5,
          active: true,
          tags: ["a", "b", 3],
          point: { x: 1, y: 2 }
        },
        products: [{ sku: 1 }, { sku: 2, color: { name: "red" } }]
      }
      const actual = build(src)
      assert.deepStrictEqual(actual, expected)
      const owner = actual.owner
      if (!P.isObject(owner)) {
        assert.fail("expected an owner table")
      }
      assert.isTrue(Eq.equals(owner.dob, TomlLocalDate.make({ year: 1979, month: 5, day: 27 })))
      assert.strictEqual(typeof owner.big, "bigint")
      assert.strictEqual(typeof owner.ratio, "number")
    })
    it("materializes the special float spellings", () => {
      const value = build("a = inf\nb = -inf\nc = nan")
      assert.strictEqual(value.a, Number.POSITIVE_INFINITY)
      assert.strictEqual(value.b, Number.NEGATIVE_INFINITY)
      assert.isTrue(Number.isNaN(value.c))
    })
  })

  describe("proto safety", () => {
    it('sets "__proto__" as an own data property, never the prototype', () => {
      const value = build('"__proto__" = 1')
      assert.isTrue(R.has(value, "__proto__"))
      assert.strictEqual(Object.getOwnPropertyDescriptor(value, "__proto__")?.value, 1)
      assert.strictEqual(Object.getPrototypeOf(value), Object.prototype)
    })
    it('navigates dotted "__proto__" segments without polluting Object.prototype', () => {
      const value = build('"__proto__".x = 1\n"__proto__".y = 2')
      assert.isTrue(R.has(value, "__proto__"))
      assert.deepStrictEqual(Object.getOwnPropertyDescriptor(value, "__proto__")?.value, { x: 1, y: 2 })
      assert.strictEqual(Object.getPrototypeOf(value), Object.prototype)
      const probe: Record<string, unknown> = {}
      assert.isUndefined(probe.x)
      assert.isUndefined(probe.y)
    })
    it('sets "__proto__" inside inline tables as an own data property', () => {
      const value = build('t = { "__proto__" = 1 }')
      const table = value.t
      if (!P.isObject(table)) {
        assert.fail("expected an inline table")
      }
      assert.isTrue(R.has(table, "__proto__"))
      assert.strictEqual(Object.getOwnPropertyDescriptor(table, "__proto__")?.value, 1)
      assert.strictEqual(Object.getPrototypeOf(table), Object.prototype)
    })
  })

  describe("visitor", () => {
    it("fires callbacks in document order with full paths", () => {
      const events: Array<{
        readonly type: string
        readonly path: ReadonlyArray<string>
        readonly index?: number
      }> = []
      analyze(parseExpressions("[a]\nx=1\n[[b]]\ny=2\n[[b]]\nc.d=3"), {
        onTableStart: ({ path }) => {
          events.push({ type: "table", path })
        },
        onArrayTableStart: ({ index, path }) => {
          events.push({ type: "arrayTable", path, index })
        },
        onKeyValue: ({ path }) => {
          events.push({ type: "keyValue", path })
        }
      })
      assert.deepStrictEqual(events, [
        { type: "table", path: [] },
        { type: "table", path: ["a"] },
        { type: "keyValue", path: ["a", "x"] },
        { type: "arrayTable", path: ["b"], index: 0 },
        { type: "keyValue", path: ["b", "y"] },
        { type: "arrayTable", path: ["b"], index: 1 },
        { type: "keyValue", path: ["b", "c", "d"] }
      ])
    })
    it("passes the header and key-value nodes to the callbacks", () => {
      const headers: Array<O.Option<TomlTableHeader>> = []
      const arrayHeaders: Array<TomlArrayTableHeader> = []
      const keyValues: Array<TomlKeyValue> = []
      analyze(parseExpressions("[a]\nx=1\n[[b]]"), {
        onTableStart: ({ header }) => {
          headers.push(header)
        },
        onArrayTableStart: ({ header }) => {
          arrayHeaders.push(header)
        },
        onKeyValue: ({ node }) => {
          keyValues.push(node)
        }
      })
      assert.strictEqual(headers.length, 2)
      assertTrue(A.getUnsafe(headers, 0).pipe(O.isNone))
      assertTrue(A.getUnsafe(headers, 1).pipe(O.exists(TomlExpression.guards.TomlTableHeader)))
      assertTrue(TomlExpression.guards.TomlArrayTableHeader(A.getUnsafe(arrayHeaders, 0)))
      assertTrue(TomlExpression.guards.TomlKeyValue(A.getUnsafe(keyValues, 0)))
      assert.strictEqual(A.getUnsafe(A.getUnsafe(keyValues, 0).keyPath, 0).value, "x")
    })
    it("stops before the violating expression", () => {
      const seen: Array<ReadonlyArray<string>> = []
      assert.throws(() => {
        analyze(parseExpressions("x=1\nx=2"), {
          onKeyValue: ({ path }) => {
            seen.push(path)
          }
        })
      })
      assert.deepStrictEqual(seen, [["x"]])
    })
    it("validates silently without a visitor", () => {
      assert.isUndefined(analyzeSrc("[a]\nb.c=1"))
    })
  })

  describe("iterative navigation", () => {
    it("handles a 5000-segment dotted header without overflowing", () => {
      const header = `[${A.join(
        A.makeBy(5000, () => "a"),
        "."
      )}]`
      assert.isUndefined(analyzeSrc(header))
    })
    it("builds a 5000-segment dotted key without overflowing", () => {
      const src = `${A.join(
        A.makeBy(5000, () => "a"),
        "."
      )} = 1`
      let cursor = build(src)
      for (let i = 0; i < 4999; i++) {
        const child = cursor.a
        if (!P.isObject(child)) {
          assert.fail(`expected a table at depth ${i}`)
        }
        cursor = child
      }
      assert.strictEqual(cursor.a, 1)
    })
  })
})
