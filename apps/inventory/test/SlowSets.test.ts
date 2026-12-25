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

import { leftOut, slowSets } from "./support/SlowSets.data.ts"

const files = A.sort(
  A.map(R.keys(import.meta.glob(["/test/**/*.slow.test.ts", "/cli/test/**/*.slow.test.ts"])), Str.replace(/^\//, "")),
  Order.String
)

it("assigns every app and CLI slow test to exactly one of the four runners", () => {
  // CI's partition table names these sets. A set it does not name would run on no runner.
  expect(R.keys(slowSets)).toEqual(["first", "second", "third", "fourth"])
  for (const set of R.values(slowSets)) expect(A.isReadonlyArrayNonEmpty(set)).toBe(true)
  expect(A.sort(A.flatten(R.values(slowSets)), Order.String)).toEqual(files)
})

it("leaves out of each runner only the slow tests another runner has, so the four run every file", () => {
  const ran = R.map(leftOut, (others) => A.difference(files, others))
  expect(ran).toEqual(R.map(slowSets, (own) => A.sort(own, Order.String)))
  expect(A.sort(A.flatten(R.values(ran)), Order.String)).toEqual(files)
})
