/**
 * What holds without a database: building the Drizzle layer reads nothing of its client (the model Worker's client
 * is opened once per execution), the reader of a refused check names only a check of our form and keeps nothing else
 * of D1's message, and a `Date` given to a `date` column is written as the ISO text the column stores.
 *
 * @packageDocumentation
 */

import * as D1Client from "@effect/sql-d1/D1Client"
import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import { CheckParts, refusedCheck } from "@beep/d1/D1Check"
import { D1Error } from "@beep/d1/D1Error"
import { Drizzle } from "@beep/d1/Drizzle"

import { checked } from "./fixtures/Checked.ts"

/** D1's message, as local workerd gives it, for a check named `name`. */
const refusedBy = (name: string): string =>
  `D1_ERROR: CHECK constraint failed: ${name}: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)`

/** A failure as the driver holds one: `D1Error`, then `SqlError`, its `reason`, and the error D1 threw. */
const asD1Error = (message: string): D1Error =>
  D1Error.make({
    stage: "execute",
    statement: 0,
    cause: { message: "Failed to execute batch", reason: { operation: "execute", cause: { message } } }
  })

describe("Drizzle without a database", () => {
  it.effect(
    "builds its layer, and a query's SQL, without reading anything of the client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const reads = MutableHashSet.empty<string | symbol>()
      // Object.create(null) has no members, so every read of the client goes through `get` and is counted.
      const client = new Proxy(Object.create(null), {
        get: (_target, key) => {
          MutableHashSet.add(reads, key)
          return undefined
        }
      })
      const built = yield* Layer.build(Drizzle.layer.pipe(Layer.provide(Layer.succeed(D1Client.D1Client, client))))
      const db = Context.get(built, Drizzle)
      const query = db.select().from(checked).toSQL()
      expect(query.sql).toBe('select "id", "body", "count", "at", "lastAt" from "checked"')
      expect(MutableHashSet.size(reads)).toBe(0)
    })
  )

  it.each([
    ["a named check", refusedBy("note_body_nonempty"), { table: "note", column: "body", rule: "nonempty" }],
    [
      "a type guard",
      refusedBy("item_quantityOnHand_count"),
      { table: "item", column: "quantityOnHand", rule: "count" }
    ],
    [
      "a name at the end of the message",
      "CHECK constraint failed: item_uom_known",
      { table: "item", column: "uom", rule: "known" }
    ]
  ] as const)("reads %s from D1's message", (_case, message, parts) => {
    expect(refusedCheck(asD1Error(message))).toEqual(O.some(CheckParts.make(parts)))
  })

  it.each([
    ["an unnamed check", refusedBy('length("id") < 40')],
    ["a name of two parts", refusedBy("note_body")],
    ["a name of four parts", refusedBy("item_uom_known_check")],
    ["a primary key", "D1_ERROR: UNIQUE constraint failed: note.id: SQLITE_CONSTRAINT"],
    ["a foreign key", "D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT"],
    ["an outage", "D1_ERROR: Network connection lost."]
  ])("names no check for %s", (_case, message) => {
    expect(refusedCheck(asD1Error(message))).toEqual(O.none())
  })

  it("reads a check from a Cause, as effect-d1's EffectDrizzleQueryError holds one", () => {
    const failure = {
      message: "Failed query: insert into ...",
      cause: Cause.fail(asD1Error(refusedBy("note_body_nonempty")))
    }
    expect(refusedCheck(failure)).toEqual(O.some(CheckParts.make({ table: "note", column: "body", rule: "nonempty" })))
    expect(refusedCheck(Cause.die({ message: refusedBy("item_uom_known") }))).toEqual(
      O.some(CheckParts.make({ table: "item", column: "uom", rule: "known" }))
    )
  })

  it("stops on a chain of causes that leads back to itself", () => {
    const looping = {
      message: "no check here",
      get cause(): unknown {
        return looping
      }
    }
    expect(refusedCheck(looping)).toEqual(O.none())
  })

  it("writes a Date given to a date column as the ISO text it stores, and a text as itself", () => {
    // Better Auth's adapter hands the column a Date, untyped; Reflect.apply stands in for that call.
    const fromDate: unknown = Reflect.apply(checked.at.mapToDriverValue, checked.at, [
      DateTime.toDate(DateTime.makeUnsafe("2026-12-03T10:00:00.123Z"))
    ])
    expect(fromDate).toBe("2026-12-03T10:00:00.123Z")
    expect(checked.at.mapToDriverValue("2026-12-03T10:00:00.123Z")).toBe("2026-12-03T10:00:00.123Z")
    expect(checked.at.getSQLType()).toBe("date")
    expect(checked.lastAt.getSQLType()).toBe("bigint")
    expect(checked.lastAt.mapToDriverValue(1764756000123)).toBe(1764756000123)
  })
})
