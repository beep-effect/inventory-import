/**
 * Server-rendered package directories and module pages for the static API reference.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Head from "effect/ui/Head"
import type * as View from "effect/ui/View"
import * as Html from "effect/ui/html/Html"
import * as HtmlHead from "effect/ui/html/HtmlHead"
import * as Markdown from "effect/ui/html/Markdown"
import * as MarkdownParser from "effect/ui/html/MarkdownParser"

import type { Highlighter } from "shiki"

import { DocBucket } from "@beep/doc-model/DocModel.schema"

import { tokenize } from "./Highlight.rules.ts"
import type { ModulePage, PackagePage, Reference } from "./Reference.rules.ts"
import { apiAnchor, apiBody, moduleBody } from "./Reference.rules.ts"
import { indexGraph, moduleGraph } from "./ReferenceGraph.rules.ts"

const title = "Inventory API reference"

const codeView = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly highlighter: Highlighter
    readonly block: Markdown.CodeBlock
  }
): View.Content<Msg> => {
  const lang = options.block.language.pipe(O.toArray, A.join(""))
  const lines = tokenize({ highlighter: options.highlighter, lang, code: options.block.value })
  return h.pre
    .attr("tabindex", "0")
    .children(
      h.code.children(
        A.flatMap(lines, (line, index) => [
          ...(index === 0 ? [] : ["\n"]),
          ...A.map(line, ({ text, syntax }) =>
            Str.isEmpty(syntax) ? text : h.span.attr("data-syntax", syntax).children(text)
          )
        ])
      )
    )
}

const directoryOf = (reference: Reference) => {
  const home = {
    name: title,
    path: "/",
    description: O.some("Public TypeScript modules, signatures, and examples."),
    children: A.map(reference.packages, (pkg) => ({ name: pkg.name, path: pkg.path, description: O.none<string>() })),
    agentFile: "/llms.txt"
  }
  const packages = A.map(reference.packages, (pkg) => ({
    name: pkg.name,
    path: pkg.path,
    description: O.none<string>(),
    children: A.map(pkg.modules, ({ module, path }) => ({
      name: module.moduleName,
      path,
      description: module.description.lead
    })),
    agentFile: `${pkg.path}llms.txt`
  }))
  return R.fromIterableBy([home, ...packages], (page) => page.path)
}

const moduleView = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly page: ModulePage
    readonly pkg: PackagePage
    readonly highlighter: Highlighter
    readonly hrefs: Reference["hrefs"]
  }
): View.Content<Msg> => {
  const { page, pkg, highlighter, hrefs } = options
  const prose = (source: string) =>
    Str.isEmpty(source)
      ? null
      : Markdown.view(h, MarkdownParser.parseMarkdownLenient(source).document, {
          views: {
            CodeBlock: (builder, block) => codeView(builder, { highlighter, block }),
            InlineCode: (builder, { value }) => builder.code.class("inline-code").children(value)
          }
        })
  const apiName = (api: ModulePage["apis"][number]) =>
    api.hasFqnCollision
      ? A.join(
          [
            api.apiName,
            ...api.bucket.pipe(O.toArray, A.map(DocBucket.match({ Value: () => " (value)", Type: () => " (type)" })))
          ],
          ""
        )
      : api.apiName
  return h.div.class("reference-layout").children(
    h.aside.class("module-navigation").children(
      h.nav.attr("aria-label", "Package modules").children(
        h.p.class("navigation-heading").children("Modules"),
        h.ul.children(
          A.map(pkg.modules, ({ module, path }) =>
            h.li.children(
              h.a
                .attr("href", path)
                .attr("aria-current", path === page.path ? "page" : "false")
                .children(module.moduleName)
            )
          )
        )
      )
    ),
    h.main
      .id("content")
      .class("reference-main")
      .children(
        h.header
          .class("module-heading")
          .children(
            h.nav
              .attr("aria-label", "Breadcrumb")
              .children(h.a.attr("href", pkg.path).children(page.module.packageName)),
            h.h1.children(page.module.moduleName),
            h.a.class("format-link").attr("href", `${page.path}index.md`).children("Markdown")
          ),
        h.div.class("prose").children(prose(moduleBody({ page, hrefs }))),
        A.isReadonlyArrayEmpty(page.apis)
          ? null
          : h.nav
              .class("on-this-page")
              .attr("aria-label", "On this page")
              .children(
                h.h2.children("Exports"),
                h.ul.children(
                  A.map(page.apis, (api) =>
                    h.li.children(h.a.attr("href", `#${apiAnchor(api)}`).children(apiName(api)))
                  )
                )
              ),
        A.map(page.apis, (api) =>
          h.section
            .class("api")
            .id(apiAnchor(api))
            .children(
              h.header.children(
                h.h2.children(apiName(api)),
                h.p.class("category").children(
                  api.category.pipe(
                    O.map(({ role }) => role),
                    O.orElse(() => api.tags.category),
                    O.toArray
                  )
                )
              ),
              h.div.class("prose").children(prose(apiBody({ api, hrefs })))
            )
        )
      )
  )
}

/**
 * Components for a single build. The model, routes and highlighter stay in the prerender process.
 *
 * @category constructors
 */
export const componentsOf = (input: {
  readonly reference: Reference
  readonly origin: string
  readonly highlighter: Highlighter
}) => {
  const { reference, origin, highlighter } = input
  const directories = directoryOf(reference)
  const modules = R.fromIterableWith(
    A.flatMap(reference.packages, (pkg) => A.map(pkg.modules, (page) => ({ page, pkg }))),
    (entry) => [entry.page.path, entry]
  )
  const Page = Html.component({
    name: "InventoryReference",
    props: S.Struct({ path: S.String }),
    model: S.Void,
    message: S.Never
  }).make({
    init: () => undefined,
    update: () => undefined,
    head: ({ props }) => {
      const path = props.path
      const url = origin + path
      const details = O.orElse(
        R.get(modules, path).pipe(
          O.map(({ page }) => ({
            name: page.module.moduleName,
            description: page.module.description.lead,
            graph: moduleGraph({ origin, page, hrefs: reference.hrefs }),
            alternate: [HtmlHead.link({ rel: "alternate", type: "text/markdown", href: `${path}index.md` })]
          }))
        ),
        () =>
          R.get(directories, path).pipe(
            O.map((directory) => ({
              name: directory.name,
              description: directory.description,
              graph: indexGraph({
                url,
                name: directory.name,
                children: A.map(directory.children, ({ path }) => origin + path)
              }),
              alternate: []
            }))
          )
      )
      return A.flatMap(O.toArray(details), (details) => [
        Head.title(path === "/" ? title : `${details.name} · ${title}`),
        HtmlHead.lang("en"),
        ...details.description.pipe(
          O.toArray,
          A.map((content) => HtmlHead.meta({ name: "description", content }))
        ),
        HtmlHead.link({ rel: "canonical", href: url }),
        HtmlHead.link({ rel: "stylesheet", href: "/assets/site.css" }),
        ...details.alternate,
        HtmlHead.jsonLd(details.graph)
      ])
    },
    view: (h) => {
      const path = h.props.path
      const content = O.orElse(
        R.get(modules, path).pipe(
          O.map(({ page, pkg }) => ({
            agentFile: `${pkg.path}llms.txt`,
            view: moduleView(h, { page, pkg, highlighter, hrefs: reference.hrefs })
          }))
        ),
        () =>
          R.get(directories, path).pipe(
            O.map((directory) => ({
              agentFile: directory.agentFile,
              view: h.main
                .id("content")
                .class("directory")
                .children(
                  h.h1.children(directory.name),
                  h.p.class("directory-intro").children(O.toArray(directory.description)),
                  h.ul.class("directory-list").children(
                    A.map(directory.children, ({ name, path, description }) =>
                      h.li.children(
                        h.a.attr("href", path).children(name),
                        description.pipe(
                          O.toArray,
                          A.map((text) => h.p.children(text))
                        )
                      )
                    )
                  )
                )
            }))
          )
      )
      return h.div.children(
        h.a.class("skip-link").attr("href", "#content").children("Skip to content"),
        h.header.class("site-header").children(
          h.a.class("site-name").attr("href", "/").children(title),
          content.pipe(
            O.toArray,
            A.map(({ agentFile }) => h.a.class("format-link").attr("href", agentFile).children("llms.txt"))
          )
        ),
        content.pipe(
          O.toArray,
          A.map(({ view }) => view)
        )
      )
    }
  })
  return { Page }
}
