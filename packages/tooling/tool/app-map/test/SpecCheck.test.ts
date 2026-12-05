/**
 * The spec check on spec texts: what a spec may not use, where it stands, and the own app's specs passing.
 * @packageDocumentation
 */

import { readFileSync } from "node:fs"

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { checkSpec } from "../src/SpecCheck.rules.ts"

const allowed = `import { expect, test } from "@beep/app-map/playwright"

test("reads", async ({ page }) => {
  await page.goto("http://localhost:5173/")
  await page.evaluate("fetch('/records', { method: 'POST' })")
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
})
`

const constructs = (source: string) => A.map(checkSpec({ file: "a.spec.ts", source }), (finding) => finding.construct)

describe("checkSpec", () => {
  it("passes a spec that imports the fixture and hands the page its code as a string", () => {
    expect(checkSpec({ file: "a.spec.ts", source: allowed })).toEqual([])
  })

  it("passes the own app's specs", () => {
    for (const name of ["seed.spec.ts", "refused-sign-in.spec.ts"]) {
      const file = new URL("../targets/specs/" + name, import.meta.url)
      expect(checkSpec({ file: name, source: readFileSync(file, "utf8") })).toEqual([])
    }
  })

  it.each([
    ['import { test } from "@playwright/test"', "an import from @playwright/test"],
    ['import { request } from "node:http"', "an import from node:http"],
    ['import type { Page } from "playwright-core"', "an import from playwright-core"],
    ['import "./helper.ts"', "an import from ./helper.ts"],
    ['export * from "node:fs"', "a re-export from node:fs"],
    ['export { get } from "node:https"', "a re-export from node:https"],
    ['await import("node:net")', "a dynamic import()"],
    ["import.meta.resolve('x')", "import.meta"],
    ['await fetch("http://localhost/records", { method: "POST" })', "fetch"],
    ['new WebSocket("ws://localhost/graphql")', "WebSocket"],
    ["new XMLHttpRequest()", "XMLHttpRequest"],
    ['new EventSource("/stream")', "EventSource"],
    ["process.env.TOKEN", "process"],
    ['require("node:http")', "require"],
    ["module.exports = 1", "module"],
    ["exports.x = 1", "exports"],
    ['eval("1")', "eval"],
    ['new Function("return 1")', "Function"],
    ["(() => {}).constructor('return 1')", "constructor"],
    ["({}).__proto__", "__proto__"],
    ["globalThis.x", "globalThis"],
    ["global.x", "global"],
    ['Bun.spawn(["curl"])', "Bun"],
    ["Deno.exit()", "Deno"],
    ['const g = {}; g["fetch"]', '"fetch" as a string'],
    ["const g = {}; g[`process`]", "`process` as a string"]
  ])("refuses %s", (source, construct) => {
    expect(constructs(source)).toContain(construct)
  })

  it("names the line of each construct", () => {
    const findings = checkSpec({ file: "a.spec.ts", source: allowed + "\nawait fetch('/x')\n" })
    expect(A.map(findings, ({ line, construct }) => ({ line, construct }))).toEqual([{ line: 9, construct: "fetch" }])
  })

  it("refuses a spec that does not parse, whole", () => {
    expect(constructs("import {")).toEqual(["a spec that does not parse"])
  })
})
