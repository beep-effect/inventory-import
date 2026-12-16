/**
 * The trial site's build: Tailwind over the repository's theme, effect/ui's server plugin (dev rendering and the
 * prerender), and a plugin of ours that writes each page's Markdown twin and `llms.txt`, which the prerender cannot:
 * it writes every route to `<path>.html`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HtmlServerVite from "effect/ui/html/HtmlServerVite"

import tailwindcss from "@tailwindcss/vite"
import type { Plugin } from "vite"
import { defineConfig } from "vite"

import model from "./Reference.model.json" with { type: "json" }
import { llmsTxt, pages, pathOf, toMarkdown } from "./Reference.rules.ts"
import { Reference } from "./Reference.schema.ts"

const reference = Effect.runSync(S.decodeUnknownEffect(Reference)(model))

const twins = (): Plugin => ({
  name: "reference:markdown-twins",
  generateBundle() {
    if (this.environment.name !== "client") return
    for (const page of pages(reference)) {
      this.emitFile({
        type: "asset",
        fileName: `${Str.slice(1)(pathOf(page, reference.package))}.md`,
        source: toMarkdown(page.api, reference.package)
      })
    }
    this.emitFile({ type: "asset", fileName: "llms.txt", source: llmsTxt(reference) })
  }
})

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: ".state/vite",
  build: { outDir: ".state/dist", emptyOutDir: true },
  plugins: [tailwindcss(), twins(), HtmlServerVite.plugin({ entry: "/entry.server.ts", origin: "http://localhost" })]
})
