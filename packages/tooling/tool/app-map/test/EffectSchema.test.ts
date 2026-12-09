/**
 * The printer from quicktype's JSON Schema to Effect v4 Schema source: what it prints for each construct of the
 * subset, and how it refuses one outside it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as S from "effect/Schema"

import { printEffectSchema } from "../src/EffectSchema.rules.ts"
import type { PrintedModule, ShapeRefused } from "../src/Shapes.schema.ts"

const document = {
  $schema: "http://json-schema.org/draft-06/schema#",
  $ref: "#/definitions/Body",
  definitions: {
    Body: {
      type: "object",
      additionalProperties: false,
      properties: {
        items: { type: "array", items: { $ref: "#/definitions/Item" } },
        counts: { type: "object", additionalProperties: { type: "integer" } },
        "unit-of-measure": { type: "string", enum: ["Each", "Pack"] },
        note: { anyOf: [{ type: "null" }, { type: "string" }] },
        mixed: { type: ["number", "boolean"] },
        empty: { type: "array", items: {} }
      },
      required: ["items", "counts", "unit-of-measure"],
      title: "Body"
    },
    Item: {
      type: "object",
      additionalProperties: false,
      properties: { id: { type: "string", format: "uuid" }, price: { type: "number" } },
      required: ["id"],
      title: "Item"
    }
  }
}

// The printed declarations evaluated in order, with S as effect/Schema: the module's text without its import line.
const evaluate = (module: PrintedModule): unknown => {
  const body = A.join(
    A.map(module.declarations, ({ name, expression }) => `const ${name} = ${expression};`),
    "\n"
  )
  return new Function("S", `${body}\nreturn S.decodeUnknownExit(${module.root});`)(S)
}

const decodes = (module: PrintedModule) => (value: unknown) => {
  const decode = evaluate(module)
  const exit: unknown = typeof decode === "function" ? decode(value) : undefined
  return Exit.isExit(exit) && Exit.isSuccess(exit)
}

describe("the Effect Schema printer", () => {
  it.effect(
    "prints each construct of quicktype's subset, a definition before its first use",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ShapeRefused> {
      const module = yield* printEffectSchema({ name: "Body", about: "A test body.", jsonSchema: document })
      expect(module.root).toBe("Body")
      expect(A.map(module.declarations, ({ name }) => name)).toEqual(["Item", "Body"])
      expect(module.declarations[0].expression).toBe(
        "S.Struct({\n  id: S.String,\n  price: S.optionalKey(S.Number)\n})"
      )
      const body = A.lastNonEmpty(module.declarations).expression
      expect(body).toContain("items: S.Array(Item)")
      expect(body).toContain("counts: S.Record(S.String, S.Int)")
      expect(body).toContain('"unit-of-measure": S.Literals(["Each", "Pack"])')
      expect(body).toContain("note: S.optionalKey(S.Union([S.Null, S.String]))")
      expect(body).toContain("mixed: S.optionalKey(S.Union([S.Number, S.Boolean]))")
      expect(body).toContain("empty: S.optionalKey(S.Array(S.Json))")
      expect(module.text).toContain('import * as S from "effect/Schema"')
      expect(module.text).toContain(`export const Body = ${body}`)
    })
  )

  it.effect(
    "prints source that decodes a value of the shape and refuses one that is not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ShapeRefused> {
      const module = yield* printEffectSchema({ name: "Body", about: "A test body.", jsonSchema: document })
      const accepts = decodes(module)
      expect(accepts({ items: [{ id: "a" }], counts: { x: 1 }, "unit-of-measure": "Each", note: null })).toBe(true)
      expect(accepts({ items: [{ id: "a" }], counts: { x: 1.5 }, "unit-of-measure": "Each" })).toBe(false)
      expect(accepts({ items: [], counts: {}, "unit-of-measure": "Box" })).toBe(false)
      expect(accepts({ items: [{}], counts: {}, "unit-of-measure": "Each" })).toBe(false)
    })
  )

  it.effect(
    "prints a root that is not a definition under the module's name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ShapeRefused> {
      const module = yield* printEffectSchema({
        name: "Language",
        about: "A language.",
        jsonSchema: { type: "string" }
      })
      expect(module.declarations).toEqual([{ name: "Language", expression: "S.String" }])
    })
  )

  it.effect(
    "names a construct outside the subset, with its JSON Pointer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrintedModule> {
      const refused = yield* Effect.flip(
        printEffectSchema({
          name: "Body",
          about: "A test body.",
          jsonSchema: { type: "object", properties: { code: { type: "string", pattern: "^[A-Z]+$" } } }
        })
      )
      expect(refused.construct).toBe('keyword "pattern"')
      expect(refused.at).toBe("/properties/code/pattern")
      const missing = yield* Effect.flip(
        printEffectSchema({ name: "Body", about: "A test body.", jsonSchema: { $ref: "#/definitions/Nowhere" } })
      )
      expect(missing.construct).toBe('$ref "#/definitions/Nowhere"')
      const allOf = yield* Effect.flip(
        printEffectSchema({ name: "Body", about: "A test body.", jsonSchema: { allOf: [{ type: "string" }] } })
      )
      expect(allOf.construct).toBe('keyword "allOf"')
    })
  )

  it.effect(
    "refuses a recursive definition instead of printing one that cannot be declared in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrintedModule> {
      const refused = yield* Effect.flip(
        printEffectSchema({
          name: "Tree",
          about: "A tree.",
          jsonSchema: {
            $ref: "#/definitions/Node",
            definitions: {
              Node: {
                type: "object",
                properties: { children: { type: "array", items: { $ref: "#/definitions/Node" } } },
                required: []
              }
            }
          }
        })
      )
      expect(refused.construct).toBe('a recursive $ref to "Node"')
      expect(refused.at).toBe("/definitions/Node")
    })
  )
})
