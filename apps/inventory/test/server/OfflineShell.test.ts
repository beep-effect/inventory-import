/**
 * The offline page must reach worker-only assets without selecting the rest of the site, and the site's first screen
 * must reach none of them: a person who never works offline downloads no database engine.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { offlineOnFirstScreen, shellFiles } from "../../src/build/OfflineShell.rules.ts"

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

describe("offlineOnFirstScreen", () => {
  const entry = { path: "assets/index-12345678.js", imports: ["assets/vendor-12345678.js"], modules: ["/web.main.tsx"] }
  const vendor = { path: "assets/vendor-12345678.js", imports: [], modules: ["/node_modules/react/index.js"] }
  const prepare = {
    path: "assets/Prepare.screen-12345678.js",
    imports: [entry.path, `${asset("Database.main")}.js`],
    modules: ["/src/web/Offline/Prepare.screen.tsx"]
  }
  const engine = {
    path: `${asset("Database.main")}.js`,
    imports: [],
    modules: ["/packages/catalog/local/src/Database.main.ts"]
  }
  const html = `<script type="module" crossorigin src="/${entry.path}"></script>`

  it("allows a site whose engine only the prepare page loads", () => {
    expect(offlineOnFirstScreen({ html, files: [entry, vendor, prepare, engine] })).toEqual([])
  })

  it("finds what the page names itself", () => {
    const preload = `${html}<link rel="modulepreload" crossorigin href="/${engine.path}">`
    expect(offlineOnFirstScreen({ html: preload, files: [entry, vendor, engine] })).toEqual([engine.path])
  })

  it("finds what a shared chunk imports at once", () => {
    const files = [entry, { ...vendor, imports: [engine.path] }, engine]
    expect(offlineOnFirstScreen({ html, files })).toEqual([engine.path])
  })

  it.each([
    "/node_modules/@electric-sql/pglite/dist/index.js",
    "/packages/catalog/local/src/Draft.schema.ts",
    "/apps/inventory/src/web/Offline/Cleanup.browser.ts"
  ])("finds %s folded into a chunk with another name", (module) => {
    const folded = { ...vendor, modules: [...vendor.modules, module] }
    expect(offlineOnFirstScreen({ html, files: [entry, folded] })).toEqual([vendor.path])
  })

  it("allows the module that holds only the storage key", () => {
    const folded = { ...vendor, modules: ["/apps/inventory/src/web/Offline/Index.data.ts"] }
    expect(offlineOnFirstScreen({ html, files: [entry, folded] })).toEqual([])
  })
})
