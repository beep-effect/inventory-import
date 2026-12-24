/**
 * A new slow file must run on exactly one runner. A deleted or renamed file must leave the lists too.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { slowSets } from "./support/SlowSets.data.ts"

const files = import.meta.glob(["/test/**/*.slow.test.ts", "/cli/test/**/*.slow.test.ts"])

it("assigns every app and CLI slow test to exactly one of the two runners", () => {
  expect(slowSets).toHaveLength(2)
  for (const set of slowSets) expect(A.isReadonlyArrayNonEmpty(set)).toBe(true)
  const paths = A.map(R.keys(files), Str.replace(/^\//, ""))
  expect(A.sort(A.flatten(slowSets), Order.String)).toEqual(A.sort(paths, Order.String))
})
