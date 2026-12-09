/**
 * The spec check on spec texts: what the allow-list admits, what it refuses, where each refusal stands, and the own
 * app's specs passing.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"

import { checkSpec } from "../src/SpecCheck.rules.ts"

const fixture = 'import { expect, test } from "@beep/app-map/playwright"\n'

const allowed = `${fixture}
test.describe("records", () => {
  test("reads", async ({ page }) => {
    await page.goto("http://localhost:5173/")
    await page.evaluate("fetch('/records', { method: 'POST' })")
    const heading = page.getByRole("heading", { name: "Sign in", exact: true })
    await expect(heading).toBeVisible()
    let count = 0
    for (const row of await page.locator("tr").all()) {
      count = count + 1
      if (await row.isVisible()) await row.click()
    }
    console.log("rows " + JSON.stringify({ count }))
    await expect(page.getByText(\`\${count} rows\`)).not.toBeHidden()
  })
})
`

const constructs = (body: string) =>
  A.map(checkSpec({ file: "a.spec.ts", source: fixture + body }), (finding) => finding.construct)

describe("checkSpec", () => {
  it("passes a spec of the fixture's names, page and locator methods, literals, const, let and arrows", () => {
    expect(checkSpec({ file: "a.spec.ts", source: allowed })).toEqual([])
  })

  it.each([
    ['import { test as base } from "@playwright/test"', "an import from @playwright/test"],
    ['import { request } from "node:http"', "an import from node:http"],
    ['import "./helper.ts"', "an import from ./helper.ts"],
    ['export * from "node:fs"', "an export"],
    ['await import("node:net")', "a dynamic import()"],
    ["import.meta.resolve('x')", "import.meta"],
    ['await fetch("http://localhost/records", { method: "POST" })', "the name fetch, not on the list"],
    ["process.env.TOKEN", "the name process, not on the list"],
    ['require("node:http")', "the name require, not on the list"],
    ["globalThis.x", "the name globalThis, not on the list"],
    ['new WebSocket("ws://localhost/graphql")', "new"],
    ["new Promise(() => {})", "new"],
    ["String.fromCharCode(102, 101, 116, 99, 104)", "the name String, not on the list"],
    ["String.fromCharCode(102, 101, 116, 99, 104)", "the member .fromCharCode, not on the list"],
    ['test("a", async ({ page }) => { const p = page; await p["fe" + "tch"]() })', "a computed member [ … ]"],
    [
      'test("a", async ({ page }) => { await page.request.post("http://localhost/records") })',
      "the member .request, not on the list"
    ],
    [
      'test("a", async ({ page }) => { await page.request.post("http://localhost/records") })',
      "the member .post, not on the list"
    ],
    ['test("a", async ({ request }) => { await request.get("/") })', "a fixture not on the list (only page)"],
    ['test("a", async ({ context }) => { await context.unrouteAll() })', "the member .unrouteAll, not on the list"],
    ['test("a", async ({ page }) => { await page._delegate })', "the member ._delegate, which is private"],
    [
      'test("a", async ({ page }) => { await page.route("**", () => undefined) })',
      "the member .route, not on the list"
    ],
    ['test("a", async ({ page }) => { await page.addInitScript("x") })', "the member .addInitScript, not on the list"],
    ["(() => 1).constructor('return 1')", "the member .constructor, not on the list"],
    ["String.raw`fetch`", "a tagged template"],
    ["var x = 1", "var (write const or let)"],
    ["function f() {}", "a function (write an arrow function)"],
    ["const g = () => this", "this"],
    ["const o = { __proto__: null }", "a __proto__ key"],
    ["const o = { get a() { return 1 } }", "a method or accessor in an object"],
    ["const o = { ['a']: 1 }", "a computed key [ … ]"],
    ["const { a } = { a: 1 }", "a destructured binding"],
    ["test.x = 1", "an assignment to anything but a local name"],
    ["class C {}", "a ClassDeclaration"]
  ])("refuses %s", (body, construct) => {
    expect(constructs(body)).toContain(construct)
  })

  it("names the line of each construct", () => {
    const findings = checkSpec({ file: "a.spec.ts", source: allowed + "\nawait fetch('/x')\n" })
    expect(A.map(findings, ({ line, construct }) => ({ line, construct }))).toEqual([
      { line: 19, construct: "the name fetch, not on the list" }
    ])
  })

  it("refuses a spec that does not parse, whole", () => {
    expect(A.map(checkSpec({ file: "a.spec.ts", source: "import {" }), (finding) => finding.construct)).toEqual([
      "a spec that does not parse"
    ])
  })
})

layer(NodeServices.layer)("checkSpec on files", (it) => {
  it.effect(
    "passes the own app's specs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | PlatformError.BadArgument,
      FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const folder = yield* paths.fromFileUrl(new URL("../targets/specs/", import.meta.url))
      for (const name of ["seed.spec.ts", "refused-sign-in.spec.ts"]) {
        const source = yield* fs.readFileString(paths.join(folder, name))
        expect(checkSpec({ file: name, source })).toEqual([])
      }
    })
  )
})
