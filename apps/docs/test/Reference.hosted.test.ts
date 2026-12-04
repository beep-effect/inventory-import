/**
 * Check the built reference as an RDF graph and as pages read by Chromium.
 *
 * @packageDocumentation
 */

import { mkdir, readFile, readdir } from "node:fs/promises"
import { fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import { assertDefined, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Store, namedNode } from "oxigraph"
import { chromium } from "playwright-core"
import { preview } from "vite"

import { DocModelJson } from "@beep/doc-model/DocModel.schema"

const root = fileURLToPath(new URL("..", import.meta.url))
const dist = fileURLToPath(new URL("../dist", import.meta.url))
const modelFile = new URL("../../../.data/docs/model.json", import.meta.url)

it("loads the JSON-LD of every generated page as a connected graph with no blank nodes", async () => {
  const model = await Effect.runPromise(S.decodeEffect(DocModelJson)(await readFile(modelFile, "utf8")))
  const publicModules = A.filter(model.modules, ({ public: published }) => published === true)
  const packages = A.dedupe(A.map(publicModules, ({ packageName }) => packageName))
  const files = await readdir(dist, { recursive: true })
  const pages = A.filter(files, Str.endsWith(".html"))
  const twins = A.filter(files, Str.endsWith(".md"))
  const indexes = A.filter(files, Str.endsWith("llms.txt"))
  expect(pages).toHaveLength(publicModules.length + packages.length + 1)
  expect(twins).toHaveLength(publicModules.length)
  expect(indexes).toHaveLength(packages.length + 1)
  const graph = new Store()
  for (const file of pages) {
    const html = await readFile(`${dist}/${file}`, "utf8")
    const scripts = A.fromIterable(Str.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)(html))
    expect(scripts, file).toHaveLength(1)
    const script = scripts[0]
    expect(script?.[1], file).toContain('type="application/ld+json"')
    const json = script?.[2]
    assertDefined(json)
    graph.load(json, { format: "application/ld+json" })
  }
  const type = namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#type")
  const canonicalPages = graph.match(null, type, namedNode("https://schema.org/APIReference"))
  expect(canonicalPages).toHaveLength(publicModules.length)
  for (const { subject, object, graph: graphName } of graph.match()) {
    expect(subject.termType).toBe("NamedNode")
    expect(object.termType).not.toBe("BlankNode")
    expect(graphName.termType).not.toBe("BlankNode")
    if (object.termType === "NamedNode" && !Str.startsWith("https://schema.org/")(object.value)) {
      expect(graph.match(object, type)).not.toHaveLength(0)
    }
  }
})

it("reads the Role module with JavaScript disabled in light, dark, and at 390 pixels", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const server = yield* Effect.acquireRelease(
          Effect.promise(() =>
            preview({ root, configFile: false, appType: "mpa", preview: { host: "127.0.0.1", port: 0 } })
          ),
          (server) => Effect.promise(() => new Promise<void>((resolve) => server.httpServer.close(() => resolve())))
        )
        const browser = yield* Effect.acquireRelease(
          Effect.promise(() => chromium.launch()),
          (browser) => Effect.promise(() => browser.close())
        )
        yield* Effect.promise(async () => {
          const address = O.flatMap(O.fromNullishOr(server.httpServer.address()), (address) =>
            P.isObject(address) ? O.some(address) : O.none()
          )
          assertSome(address)
          const origin = `http://127.0.0.1:${address.value.port}`
          const path = "/reference/@inventory/kernel/modules/Role/"
          const artifacts = `${dist}/../.scratch`
          await mkdir(artifacts, { recursive: true })

          const variants = [
            { name: "light", colorScheme: "light", viewport: { width: 1320, height: 900 } },
            { name: "dark", colorScheme: "dark", viewport: { width: 1320, height: 900 } },
            { name: "phone-390", colorScheme: "light", viewport: { width: 390, height: 844 } }
          ] as const
          let backgrounds = A.empty<string>()
          for (const { name, colorScheme, viewport } of variants) {
            const page = await browser.newPage({ javaScriptEnabled: false, viewport, colorScheme })
            const response = await page.goto(origin + path)
            expect(response?.status()).toBe(200)
            expect(await page.getByRole("heading", { name: "@inventory/kernel/Role", exact: true }).isVisible()).toBe(
              true
            )
            expect(await page.getByRole("heading", { name: "hasRole", exact: true }).isVisible()).toBe(true)
            const link = page
              .getByRole("navigation", { name: "On this page" })
              .getByRole("link", { name: "hasRole", exact: true })
            await link.click()
            expect(
              await page.locator(":target").getByRole("heading", { name: "hasRole", exact: true }).isVisible()
            ).toBe(true)
            expect(await page.locator("script:not([type='application/ld+json'])").count()).toBe(0)
            const layout = await page.evaluate(() => ({
              width: document.documentElement.scrollWidth,
              background: getComputedStyle(document.body).backgroundColor
            }))
            expect(layout.width).toBe(viewport.width)
            const styles = O.fromNullishOr(await page.locator("link[rel='stylesheet']").getAttribute("href"))
            assertSome(styles)
            expect((await page.request.get(origin + styles.value)).ok()).toBe(true)
            expect(await page.locator("pre code [data-syntax=keyword]").count()).toBeGreaterThan(0)
            const markdown = O.fromNullishOr(
              await page.getByRole("link", { name: "Markdown", exact: true }).getAttribute("href")
            )
            assertSome(markdown)
            const twin = await page.request.get(origin + markdown.value)
            expect(twin.ok()).toBe(true)
            expect(await twin.text()).toContain("## hasRole")
            backgrounds = A.append(backgrounds, layout.background)
            await page.locator("h1").scrollIntoViewIfNeeded()
            await page.screenshot({ path: `${artifacts}/reference-${name}.png` })
            await page.close()
          }
          expect(A.dedupe(backgrounds)).toHaveLength(2)
        })
      })
    )
  )
})
