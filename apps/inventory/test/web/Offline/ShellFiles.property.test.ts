/**
 * The list the build publishes for the browser that prepares the offline page. What the browser keeps is what this
 * schema accepts, so a path outside the page's own folder or a file without a digest must not pass.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Exit from "effect/Exit"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { ShellFile, ShellFiles } from "../../../src/web/Offline/values/ShellFiles.value.ts"

const runs = { runs: 50 }
const integrity = "sha256-6S2rjfxntGnI+4WJKFSfQ096oSvPLRt6cbjA+U45TA0="
const refused = (file: ShellFile.Encoded) => Exit.isFailure(S.decodeExit(ShellFile)(file))

describe("one kept file", () => {
  it("generates only valid values", () => new TestSchema.Asserts(ShellFile).arbitrary().verifyGeneration(runs))
  it.effect("round-trips", () => new TestSchema.Asserts(ShellFile).verifyRoundTripEffect(runs))

  it("refuses a path outside the offline page's folder", () => {
    assertTrue(refused({ path: "/api/v1/items", integrity }))
    assertTrue(refused({ path: "/assets/index-12345678.js", integrity }))
    assertTrue(refused({ path: "https://example.com/offline-import/", integrity }))
  })

  it("refuses a file without a whole digest", () => {
    assertTrue(refused({ path: "/offline-import/", integrity: "" }))
    assertTrue(refused({ path: "/offline-import/", integrity: "sha256-short=" }))
  })
})

describe("the published list", () => {
  it("generates only valid values", () => new TestSchema.Asserts(ShellFiles).arbitrary().verifyGeneration(runs))
  it.effect("round-trips as JSON", () => new TestSchema.Asserts(ShellFiles.FromJson).verifyRoundTripEffect(runs))

  it.effect("refuses a list with no file", () =>
    new TestSchema.Asserts(ShellFiles.FromJson)
      .decoding()
      .failEffect(
        `{"worker":"/offline-import/shell-${Str.repeat(64)("a")}.js","files":[]}`,
        'Missing key\n  at ["files"][0]'
      )
  )
})
