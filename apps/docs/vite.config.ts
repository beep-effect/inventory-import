/**
 * Emit CSS and prerendered documents, Markdown twins and agent indexes from the workspace model.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HtmlServer from "effect/ui/html/HtmlServer"

import tailwindcss from "@tailwindcss/vite"
import { createHighlighter } from "shiki"
import type { Plugin } from "vite"
import { defineConfig, loadEnv } from "vite"

import { DocModel, DocSignatures } from "@beep/doc-model/DocModel.schema"

import { languages } from "./src/Highlight.rules.ts"
import { markdownOf, packageLlms, referenceOf, rootLlms } from "./src/Reference.rules.ts"
import { componentsOf } from "./src/ReferencePage.component.ts"

const root = fileURLToPath(new URL(".", import.meta.url))
const modelFile = fileURLToPath(new URL("../../.data/docs/model.json", import.meta.url))

const emitReference = (origin: string): Plugin => ({
  name: "inventory-static-reference",
  apply: "build",
  enforce: "post",
  generateBundle() {
    const emit = (asset: { readonly fileName: string; readonly source: string }) =>
      this.emitFile({ type: "asset", ...asset })
    const fail = (message: string) => this.error(message)
    const render = Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const model = yield* fs.readFileString(modelFile).pipe(Effect.flatMap(DocModel.FromJson.decodeEffect))
      if (!DocSignatures.is.Every(model.signatures)) fail("The documentation model omits signatures the pages show.")
      const reference = referenceOf(model)
      if (A.isReadonlyArrayEmpty(reference.modules)) fail("The documentation model contains no public modules.")
      const highlighter = yield* Effect.acquireRelease(
        Effect.promise(() => createHighlighter({ themes: ["github-light"], langs: [...languages] })),
        (highlighter) => Effect.sync(() => highlighter.dispose())
      )
      const { Page } = componentsOf({ reference, origin, highlighter })
      const paths = [
        "/",
        ...A.map(reference.packages, ({ path }) => path),
        ...A.map(reference.modules, ({ path }) => path)
      ]
      yield* Effect.forEach(
        paths,
        (path) =>
          HtmlServer.renderToHtml(Page, { path }, { static: true }).pipe(
            Effect.tap(({ bodyAttributes, failures, head, html, htmlAttributes }) =>
              Effect.sync(() => {
                if (A.isReadonlyArrayNonEmpty(failures)) fail(`Could not prerender ${path}.`)
                emit({
                  fileName: `${Str.slice(1)(path)}index.html`,
                  source: `<!doctype html><html ${htmlAttributes}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${head}</head><body ${bodyAttributes}>${html}</body></html>\n`
                })
              })
            )
          ),
        { concurrency: 1, discard: true }
      )
      emit({ fileName: "llms.txt", source: rootLlms({ origin, reference }) })
      A.forEach(reference.packages, (pkg) =>
        emit({ fileName: `${Str.slice(1)(pkg.path)}llms.txt`, source: packageLlms({ origin, pkg }) })
      )
      A.forEach(reference.modules, (page) =>
        emit({ fileName: `${Str.slice(1)(page.path)}index.md`, source: markdownOf({ page, hrefs: reference.hrefs }) })
      )
    }, Effect.scoped)
    return Effect.runPromise(render().pipe(Effect.provide(NodeFileSystem.layer)))
  }
})

export default defineConfig(({ mode }) => {
  const { DOCS_WORKERS_DEV_HOSTNAME } = loadEnv(mode, root, "DOCS_WORKERS_DEV_HOSTNAME")
  const hostname = Str.trim(DOCS_WORKERS_DEV_HOSTNAME ?? "")
  return {
    appType: "mpa",
    plugins: [tailwindcss(), emitReference(`https://${Str.isEmpty(hostname) ? "docs.example.invalid" : hostname}`)],
    build: {
      reportCompressedSize: false,
      rolldownOptions: {
        input: { site: fileURLToPath(new URL("./src/site.css", import.meta.url)) },
        output: {
          assetFileNames: ({ names }) =>
            A.some(names, Str.endsWith(".css")) ? "assets/site.css" : "assets/[name]-[hash][extname]"
        }
      }
    }
  }
})
