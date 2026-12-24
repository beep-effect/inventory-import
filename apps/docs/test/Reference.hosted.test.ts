/**
 * Check the built reference as an RDF graph and as pages read by Chromium.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { Store, blankNode, namedNode, quad } from "oxigraph"
import { chromium } from "playwright-core"
import { preview } from "vite"

import { DocModel } from "@beep/doc-model/DocModel.schema"
import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

const root = fileURLToPath(new URL("..", import.meta.url))
const dist = fileURLToPath(new URL("../dist", import.meta.url))
const modelFile = fileURLToPath(new URL("../../../.data/docs/model.json", import.meta.url))

const accountPath = "/reference/@inventory/access-domain/modules/AccessState.memory/"
const seed = {
  name: "SeedAccount",
  anchor: `api-${Buffer.from("RootDeclaration:Value:@inventory/access-domain/AccessState.memory.SeedAccount").toString("base64url")}`
}
const encoded = {
  name: "SeedAccount.Encoded",
  anchor: `api-${Buffer.from("NamespaceDeclaration:Type:@inventory/access-domain/AccessState.memory.SeedAccount.Encoded").toString("base64url")}`
}
const directions = [
  { from: seed, to: encoded, purpose: "the fields to supply when seeding an account" },
  { from: encoded, to: seed, purpose: "the schema that derives the email lookup key" }
]

const type = namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#type")

// Gathered into one list: the reference holds hundreds of thousands of statements, too many to assert one at a time.
const wrongStatements = (graph: Store): ReadonlyArray<string> =>
  A.map(
    A.filter(
      graph.match(),
      ({ subject, object, graph: graphName }) =>
        subject.termType !== "NamedNode" ||
        object.termType === "BlankNode" ||
        graphName.termType === "BlankNode" ||
        (object.termType === "NamedNode" &&
          !Str.startsWith("https://schema.org/")(object.value) &&
          A.isReadonlyArrayEmpty(graph.match(object, type)))
    ),
    (statement) => statement.toString()
  )

const expectAccountLinks = ({
  graph,
  markdown,
  url
}: {
  readonly graph: Store
  readonly markdown: string
  readonly url: string
}): void => {
  const sections = Str.split(/\n## /)(markdown)
  for (const { from, to, purpose } of directions) {
    const matches = A.filter(sections, Str.startsWith(`${from.name}\n`))
    expect(matches).toHaveLength(1)
    const [section] = matches
    expect(section).toContain(`### See also\n\n- [${to.name}](<${accountPath}#${to.anchor}>) for ${purpose}`)
    const source = namedNode(`${url}#${from.anchor}`)
    const target = namedNode(`${url}#${to.anchor}`)
    expect(graph.match(source, namedNode("https://schema.org/relatedLink"), target)).toHaveLength(1)
  }
}

layer(NodeFileSystem.layer)("Built reference", (it) => {
  it.effect(
    "loads the JSON-LD of every generated page as a connected graph with no blank nodes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem
    > {
      const fs = yield* FileSystem.FileSystem
      const model = yield* fs.readFileString(modelFile).pipe(Effect.flatMap(DocModel.FromJson.decodeEffect))
      const publicModules = A.filter(model.modules, ({ public: published }) => published === true)
      const packages = A.dedupe(A.map(publicModules, ({ packageName }) => packageName))
      const files = yield* fs.readDirectory(dist, { recursive: true })
      const pages = A.filter(files, Str.endsWith(".html"))
      const twins = A.filter(files, Str.endsWith(".md"))
      const indexes = A.filter(files, Str.endsWith("llms.txt"))
      expect(pages).toHaveLength(publicModules.length + packages.length + 1)
      expect(twins).toHaveLength(publicModules.length)
      expect(indexes).toHaveLength(packages.length + 1)
      const graph = new Store()
      for (const file of pages) {
        const html = yield* fs.readFileString(`${dist}/${file}`)
        const scripts = A.fromIterable(Str.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)(html))
        expect(scripts, file).toHaveLength(1)
        const script = scripts[0]
        expect(script?.[1], file).toContain('type="application/ld+json"')
        const json = script?.[2]
        assertDefined(json)
        graph.load(json, { format: "application/ld+json" })
      }
      const canonicalPages = graph.match(null, type, namedNode("https://schema.org/APIReference"))
      expect(canonicalPages).toHaveLength(publicModules.length)
      const accounts = A.filter(canonicalPages, ({ subject }) => Str.endsWith(accountPath)(subject.value))
      expect(accounts).toHaveLength(1)
      const [account] = accounts
      assertDefined(account)
      const markdown = yield* fs.readFileString(`${dist}${accountPath}index.md`)
      expectAccountLinks({ graph, markdown, url: account.subject.value })
      expect(wrongStatements(graph)).toEqual([])
    })
  )

  it("names every statement with a blank subject, object or graph, or an object no page types, and no other", () => {
    const page = namedNode("https://example.invalid/page")
    const part = namedNode("https://schema.org/hasPart")
    const nobody = blankNode("nobody")
    const right = [quad(page, type, namedNode("https://schema.org/APIReference")), quad(page, part, page)]
    const wrong = [
      quad(nobody, part, page),
      quad(page, part, nobody),
      quad(page, part, page, nobody),
      quad(page, part, namedNode("https://example.invalid/missing"))
    ]
    const found = wrongStatements(new Store([...right, ...wrong]))
    expect(A.sort(found, Order.String)).toEqual(
      A.sort(
        A.map(wrong, (statement) => statement.toString()),
        Order.String
      )
    )
  })

  it.effect(
    "follows both SeedAccount links and reads the Role module with JavaScript disabled in light, dark, and at 390 pixels",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | PlatformError.PlatformError,
      FileSystem.FileSystem | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const server = yield* Effect.acquireRelease(
        Effect.promise(() =>
          preview({ root, configFile: false, appType: "mpa", preview: { host: "127.0.0.1", port: 0 } })
        ),
        (server) =>
          Effect.callback<void>((resume) => {
            server.httpServer.close(() => resume(Effect.void))
          })
      )
      // The installed Chrome where there is one (CHROME_PATH, or the system's places), as the data grid finds it;
      // Playwright's own browser where there is none.
      const installed = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false))).pipe(
        Effect.option
      )
      const launchOptions = O.match(installed, { onNone: () => ({}), onSome: (executablePath) => ({ executablePath }) })
      const browser = yield* Effect.acquireRelease(
        Effect.promise(() => chromium.launch(launchOptions)),
        (browser) => Effect.promise(() => browser.close())
      )
      const address = yield* O.fromNullishOr(server.httpServer.address()).pipe(
        O.flatMap((address) => (P.isObject(address) ? O.some(address) : O.none())),
        Effect.fromOption
      )
      const origin = `http://127.0.0.1:${address.port}`
      const account = yield* Effect.promise(() => browser.newPage({ javaScriptEnabled: false }))
      yield* Effect.promise(() => account.goto(origin + accountPath))
      for (const { from, to } of directions) {
        const link = account.locator(`#${from.anchor} .prose`).getByRole("link", { name: to.name, exact: true })
        yield* Effect.promise(() => link.click({ timeout: 5000 }))
        expect(account.url()).toBe(`${origin}${accountPath}#${to.anchor}`)
        const heading = yield* Effect.promise(() => account.locator(":target h2").textContent())
        expect(heading).toBe(to.name)
      }
      yield* Effect.promise(() => account.close())
      const path = "/reference/@inventory/kernel/modules/Role/"
      const artifacts = `${dist}/../.scratch`
      yield* fs.makeDirectory(artifacts, { recursive: true })

      const variants = [
        { name: "light", colorScheme: "light", viewport: { width: 1320, height: 900 } },
        { name: "dark", colorScheme: "dark", viewport: { width: 1320, height: 900 } },
        { name: "phone-390", colorScheme: "light", viewport: { width: 390, height: 844 } }
      ] as const
      const backgrounds = yield* Effect.forEach(
        variants,
        Effect.fnUntraced(function* ({
          name,
          colorScheme,
          viewport
        }: (typeof variants)[number]): Effect.fn.Return<string, Cause.NoSuchElementError> {
          const page = yield* Effect.promise(() => browser.newPage({ javaScriptEnabled: false, viewport, colorScheme }))
          const response = yield* Effect.promise(() => page.goto(origin + path))
          expect(response?.status()).toBe(200)
          const heading = page.getByRole("heading", { name: "@inventory/kernel/Role", exact: true })
          const headingVisible = yield* Effect.promise(() => heading.isVisible())
          expect(headingVisible).toBe(true)
          const declaration = { name: "hasRole", exact: true }
          const declarationVisible = yield* Effect.promise(() => page.getByRole("heading", declaration).isVisible())
          expect(declarationVisible).toBe(true)
          const link = page.getByRole("navigation", { name: "On this page" }).getByRole("link", declaration)
          yield* Effect.promise(() => link.click())
          const target = page.locator(":target").getByRole("heading", declaration)
          const targetVisible = yield* Effect.promise(() => target.isVisible())
          expect(targetVisible).toBe(true)
          const executableScripts = yield* Effect.promise(() =>
            page.locator("script:not([type='application/ld+json'])").count()
          )
          expect(executableScripts).toBe(0)
          const layout = yield* Effect.promise(() =>
            page.evaluate(() => ({
              width: document.documentElement.scrollWidth,
              background: getComputedStyle(document.body).backgroundColor
            }))
          )
          expect(layout.width).toBe(viewport.width)
          const styles = yield* Effect.promise(() => page.locator("link[rel='stylesheet']").getAttribute("href")).pipe(
            Effect.map(O.fromNullishOr),
            Effect.flatMap(Effect.fromOption)
          )
          const stylesheet = yield* Effect.promise(() => page.request.get(origin + styles))
          expect(stylesheet.ok()).toBe(true)
          const highlightedKeywords = yield* Effect.promise(() =>
            page.locator("pre code [data-syntax=keyword]").count()
          )
          expect(highlightedKeywords).toBeGreaterThan(0)
          const markdown = yield* Effect.promise(() =>
            page.getByRole("link", { name: "Markdown", exact: true }).getAttribute("href")
          ).pipe(Effect.map(O.fromNullishOr), Effect.flatMap(Effect.fromOption))
          const twin = yield* Effect.promise(() => page.request.get(origin + markdown))
          expect(twin.ok()).toBe(true)
          const markdownText = yield* Effect.promise(() => twin.text())
          expect(markdownText).toContain("## hasRole")
          yield* Effect.promise(() => heading.scrollIntoViewIfNeeded())
          yield* Effect.promise(() => page.screenshot({ path: `${artifacts}/reference-${name}.png` }))
          yield* Effect.promise(() => page.close())
          return layout.background
        }),
        { concurrency: 1 }
      )
      expect(A.dedupe(backgrounds)).toHaveLength(2)
    }, Effect.scoped)
  )
})
