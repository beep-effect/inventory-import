/**
 * The built rehearsal must reach worker-only assets without selecting the rest of the site.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { shellFiles } from "../../src/build/OfflineShell.rules.ts"

const asset = (name: string) => `offline-import/assets/${name}-12345678`

describe("shellFiles", () => {
  it("follows worker imports, fonts, Wasm and data through a cycle and leaves other routes alone", () => {
    const page = `${asset("page")}.js`
    const css = `${asset("theme")}.css`
    const worker = `${asset("Database.main")}.js`
    const chunk = `${asset("reader")}.js`
    const wasm = `${asset("engine")}.wasm`
    const data = `${asset("engine")}.data`
    const font = `${asset("latin")}.woff2`
    const shared = `${asset("runtime")}.js`
    expect(
      shellFiles({
        serviceWorker: 'import "./assets/runtime-12345678.js"',
        html: `<script src="/${page}"></script><link href="/${css}">`,
        files: [
          { path: page, text: `new URL("/${worker}", import.meta.url)` },
          { path: css, text: `url("/${font}")` },
          { path: worker, text: `import("./reader-12345678.js")` },
          {
            path: chunk,
            text: `import "./Database.main-12345678.js";"/${wasm}";"/${data}";"/api/v1/identity/session";"/shapes";"/${asset("state")}.json"`
          },
          { path: wasm, text: "" },
          { path: data, text: "" },
          { path: font, text: "" },
          { path: shared, text: "" },
          { path: `${asset("online")}.js`, text: "" },
          { path: `${asset("state")}.json`, text: "" },
          { path: "api/v1/identity/session", text: "" },
          { path: "shapes", text: "" }
        ]
      })
    ).toEqual([page, css, worker, chunk, wasm, data, font, shared])
  })
})
