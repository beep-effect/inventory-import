/**
 * What a request does when its client leaves, told by the method its endpoint declares:
 * a GET or a HEAD stops; every other endpoint, and one the contract does not declare, runs to its end. The Worker's
 * own run of it is WhenLeft.slow.test.ts.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import type * as R from "effect/Record"

import { finishingWrites } from "../../src/server/WhenLeft.rules.ts"

it("marks every endpoint but GET and HEAD to run to its end", () => {
  const declared = {
    a: { method: "GET" },
    b: { method: "HEAD" },
    c: { method: "POST" },
    d: { method: "DELETE" },
    e: { method: "PUT" },
    f: { method: "PATCH" }
  }
  // Read by name, as the handlers of a group are: one the contract does not declare is among them here.
  const handlers: R.ReadonlyRecord<string, string> = {
    a: "a",
    b: "b",
    c: "c",
    d: "d",
    e: "e",
    f: "f",
    undeclared: "undeclared"
  }
  // An undeclared name cannot be registered; were one here, it would finish.
  const marked = finishingWrites(handlers, declared)
  const finishing = (handler: string) => ({ handler, options: { uninterruptible: true } })
  expect(marked).toEqual({
    a: "a",
    b: "b",
    c: finishing("c"),
    d: finishing("d"),
    e: finishing("e"),
    f: finishing("f"),
    undeclared: finishing("undeclared")
  })
})
