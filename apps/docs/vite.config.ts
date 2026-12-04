/**
 * Emit CSS and prerendered documents, Markdown twins and agent indexes from the workspace model.
 *
 * @packageDocumentation
 */

import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HtmlServer from "effect/ui/html/HtmlServer"

import tailwindcss from "@tailwindcss/vite"
import { createHighlighter } from "shiki"
import type { Plugin } from "vite"
import { defineConfig, loadEnv } from "vite"

import { DocModelJson } from "@beep/doc-model/DocModel.schema"

import { languages } from "./src/Highlight.rules.ts"
import { markdownOf, packageLlms, referenceOf, rootLlms } from "./src/Reference.rules.ts"
import { componentsOf } from "./src/ReferencePage.component.ts"

const root = fileURLToPath(new URL(".", import.meta.url))
const modelFile = new URL("../../.data/docs/model.json", import.meta.url)

const emitReference = (origin: string): Plugin => ({
  name: "inventory-static-reference",
  apply: "build",
  enforce: "post",
  async generateBundle() {
    const model = await readFile(modelFile, "utf8")
    const reference = await Effect.runPromise(S.decodeEffect(DocModelJson)(model).pipe(Effect.map(referenceOf)))
    if (A.isReadonlyArrayEmpty(reference.modules)) this.error("The documentation model contains no public modules.")
    const highlighter = await createHighlighter({ themes: ["github-light"], langs: [...languages] })
    const { Page } = componentsOf({ reference, origin, highlighter })
    const paths = [
      "/",
      ...A.map(reference.packages, ({ path }) => path),
      ...A.map(reference.modules, ({ path }) => path)
    ]
    await Effect.runPromise(
      Effect.forEach(
        paths,
        (path) =>
          HtmlServer.renderToHtml(Page, { path }, { static: true }).pipe(
            Effect.tap(({ bodyAttributes, failures, head, html, htmlAttributes }) =>
              Effect.sync(() => {
                if (A.isReadonlyArrayNonEmpty(failures)) this.error(`Could not prerender ${path}.`)
                this.emitFile({
                  type: "asset",
                  fileName: `${Str.slice(1)(path)}index.html`,
                  source: `<!doctype html><html ${htmlAttributes}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${head}</head><body ${bodyAttributes}>${html}</body></html>\n`
                })
              })
            )
          ),
        { discard: true }
      )
    )
    this.emitFile({ type: "asset", fileName: "llms.txt", source: rootLlms({ origin, reference }) })
    A.forEach(reference.packages, (pkg) =>
      this.emitFile({
        type: "asset",
        fileName: `${Str.slice(1)(pkg.path)}llms.txt`,
        source: packageLlms({ origin, pkg })
      })
    )
    A.forEach(reference.modules, (page) =>
      this.emitFile({
        type: "asset",
        fileName: `${Str.slice(1)(page.path)}index.md`,
        source: markdownOf({ page, hrefs: reference.hrefs })
      })
    )
    highlighter.dispose()
  }
})

export default defineConfig(({ mode }) => {
  const { DOCS_PUBLIC_HOSTNAME } = loadEnv(mode, root, "DOCS_PUBLIC_HOSTNAME")
  const hostname = Str.trim(DOCS_PUBLIC_HOSTNAME ?? "")
  return {
    appType: "mpa",
    plugins: [tailwindcss(), emitReference(`https://${Str.isEmpty(hostname) ? "docs.example.invalid" : hostname}`)],
    build: {
      reportCompressedSize: false,
      rollupOptions: {
        input: { site: fileURLToPath(new URL("./src/site.css", import.meta.url)) },
        output: {
          assetFileNames: ({ names }) =>
            A.some(names, Str.endsWith(".css")) ? "assets/site.css" : "assets/[name]-[hash][extname]"
        }
      }
    }
  }
})
