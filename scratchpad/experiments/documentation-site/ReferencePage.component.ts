/**
 * One API's reference page on effect/ui: a sidebar of the package's modules, the API's sections from the model, a
 * table of contents, highlighted code, and a light or dark theme kept in the component's model (the Elm update).
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Head from "effect/ui/Head"
import * as UiSchema from "effect/ui/UiSchema"
import type * as View from "effect/ui/View"
import * as Html from "effect/ui/html/Html"
import * as HtmlHead from "effect/ui/html/HtmlHead"
import * as Markdown from "effect/ui/html/Markdown"
import * as MarkdownParser from "effect/ui/html/MarkdownParser"
import * as Button from "effect/ui/kit/Button"

import { tokenClass, tokenize } from "./Highlight.rules.ts"
import { jsonLdOf, origin, pagePath, sections } from "./Reference.rules.ts"
import type { Api, Example, Reference } from "./Reference.schema.ts"
import { PageProps } from "./Reference.schema.ts"

/** What the page holds: only the theme. Everything else is its props, the model's data. */
export const PageModel = S.Struct({ dark: S.Boolean })
export type PageModel = typeof PageModel.Type

/** What the person can do on the page. */
export const PageMessage = UiSchema.TaggedEnum({ ClickedTheme: {} })

/** The next model after a message: the whole update, a pure function. */
export const update: {
  (message: typeof PageMessage.Type): (model: PageModel) => PageModel
  (model: PageModel, message: typeof PageMessage.Type): PageModel
} = dual(2, (model: PageModel, message: typeof PageMessage.Type): PageModel =>
  PageMessage.match(message, { ClickedTheme: () => ({ dark: !model.dark }) })
)

const apiOf = (reference: Reference, moduleName: string, apiName: string): O.Option<Api> =>
  O.flatMap(
    A.findFirst(reference.modules, (module) => module.moduleName === moduleName),
    (module) => A.findFirst(module.apis, (api) => api.apiName === apiName)
  )

const CodeBlock = <M>(h: Html.H<M>, code: string) =>
  h.pre.class("overflow-x-auto rounded-md border border-border bg-muted py-3 font-mono text-sm leading-6").children(
    h.code.children(
      A.map(tokenize(code), (line, index) =>
        h.span
          .key(String(index))
          .class("block px-4")
          .children(
            A.map(line, (token) => h.span.class(tokenClass[token.kind]).children(token.text)),
            "\n"
          )
      )
    )
  )

// Prose from the model is Markdown: `inline code` and paragraphs, rendered by effect/ui's own Markdown views.
const Prose = <M>(h: Html.H<M>, text: string) =>
  Markdown.view(h, MarkdownParser.parseMarkdown(text), {
    views: {
      InlineCode: (h, code) => h.code.class("rounded bg-muted px-1 font-mono text-[0.9em]").children(code.value),
      Paragraph: (h, _paragraph, content) => h.p.class("leading-7").children(content)
    }
  }).class("flex flex-col gap-3")

const Section = <M>(h: Html.H<M>, id: string, title: string, ...body: ReadonlyArray<View.Input<M>>) =>
  h.section
    .id(id)
    .class("flex scroll-mt-6 flex-col gap-3")
    .children(h.h2.class("text-base font-semibold").children(title), ...body)

const ExampleBlock = <M>(h: Html.H<M>, example: Example) =>
  h.div
    .class("flex flex-col gap-2")
    .children(
      h.h3.class("text-sm font-medium text-muted-foreground").children(`Example (${example.title})`),
      example.body === null ? null : Prose(h, example.body),
      CodeBlock(h, example.code)
    )

/** The page. */
const ReferencePage = Html.component({
  name: "ReferencePage",
  props: PageProps,
  model: PageModel,
  message: PageMessage
}).make({
  init: () => ({ dark: false }),
  update: ($, message) => $.set(update($.model, message)),
  head: ({ model, props }) => {
    const api = apiOf(props.reference, props.moduleName, props.apiName)
    const path = pagePath({ pkg: props.reference.package, moduleName: props.moduleName, apiName: props.apiName })
    return [
      Head.title(`${props.apiName} · ${props.reference.package}`),
      HtmlHead.lang("en"),
      HtmlHead.meta({
        name: "description",
        content: O.match(api, { onNone: () => "", onSome: (found) => found.description.short })
      }),
      HtmlHead.link({ rel: "canonical", href: origin + path }),
      HtmlHead.link({ rel: "alternate", type: "text/markdown", href: `${path}.md` }),
      ...O.match(api, {
        onNone: () => [],
        onSome: (found) => [HtmlHead.jsonLd(jsonLdOf(found, props.reference.package))]
      }),
      ...(model.dark ? [HtmlHead.htmlClass("dark")] : [])
    ]
  },
  view: (h, model) => {
    const { apiName, moduleName, reference } = h.props
    const found = apiOf(reference, moduleName, apiName)
    if (O.isNone(found)) return h.main.children(`No API ${apiName} in ${moduleName}`)
    const api = found.value
    const toc = sections(api)
    return h.div
      .class("grid min-h-screen grid-cols-[16rem_minmax(0,1fr)_12rem] bg-background text-foreground")
      .children(
        // Sidebar: every module of the package and its APIs.
        h.nav
          .attr("aria-label", "Modules")
          .class("border-r border-sidebar-border bg-sidebar p-4 text-sm text-sidebar-foreground")
          .children(
            h.p.class("mb-3 font-mono text-xs text-muted-foreground").children(reference.package),
            h.ul.class("flex flex-col gap-4").children(
              A.map(reference.modules, (module) =>
                h.li.key(module.moduleName).children(
                  h.p.class("mb-1 font-medium").children(module.moduleName),
                  h.ul.children(
                    A.map(module.apis, (entry) =>
                      h.li.key(entry.apiName).children(
                        h.a
                          .attr(
                            "href",
                            pagePath({ pkg: reference.package, moduleName: module.moduleName, apiName: entry.apiName })
                          )
                          .attr("aria-current", entry.apiName === apiName ? "page" : "false")
                          .class(
                            "block rounded px-2 py-1 font-mono text-xs hover:bg-sidebar-accent",
                            entry.apiName === apiName ? "bg-sidebar-accent font-semibold" : "text-muted-foreground"
                          )
                          .children(entry.apiName)
                      )
                    )
                  )
                )
              )
            )
          ),
        // The API.
        h.main.class("flex max-w-3xl flex-col gap-8 px-10 py-8").children(
          h.header.class("flex flex-wrap items-start justify-between gap-4").children(
            h.div.class("flex min-w-0 flex-1 flex-col gap-2").children(
              h.p.class("font-mono text-xs text-muted-foreground").children(`${reference.package}/${moduleName}`),
              h.h1.class("font-mono text-2xl font-semibold").children(apiName),
              h.p.class("text-muted-foreground").children(api.description.short),
              h.p.class("text-xs text-muted-foreground").children(
                A.join(
                  A.filter(
                    [api.tags.category, api.tags.stability, api.tags.since === null ? null : `since ${api.tags.since}`],
                    (part): part is string => part !== null
                  ),
                  " · "
                )
              )
            ),
            Button.Button(h, { onPress: PageMessage.ClickedTheme() })
              .class("rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted")
              .children(model.dark ? "Light theme" : "Dark theme")
          ),
          Section(h, "signature", "Signature", CodeBlock(h, api.signature ?? "")),
          api.description.whenToUse === null
            ? null
            : Section(h, "when-to-use", "When to use", Prose(h, api.description.whenToUse)),
          api.description.details === null ? null : Section(h, "details", "Details", Prose(h, api.description.details)),
          api.description.gotchas === null ? null : Section(h, "gotchas", "Gotchas", Prose(h, api.description.gotchas)),
          api.overloads.length === 0
            ? null
            : Section(
                h,
                "overloads",
                "Overloads",
                ...A.map(api.overloads, (overload) =>
                  h.div
                    .key(overload.form)
                    .class("flex flex-col gap-2 border-l-2 border-border pl-4")
                    .children(
                      h.h3.class("text-sm font-semibold").children(overload.form),
                      CodeBlock(h, overload.signature),
                      Prose(h, overload.short),
                      ExampleBlock(h, overload.example)
                    )
                )
              ),
          api.examples.length === 0
            ? null
            : Section(h, "examples", "Examples", ...A.map(api.examples, (example) => ExampleBlock(h, example))),
          api.see.length === 0
            ? null
            : Section(
                h,
                "see-also",
                "See also",
                h.ul.class("flex flex-col gap-1").children(
                  A.flatMap(api.see, (tag) =>
                    A.map(tag.links, (link) =>
                      h.li.key(link.target).children(
                        h.a
                          .attr("href", pagePath({ pkg: reference.package, moduleName, apiName: link.target }))
                          .class("font-mono text-sm underline underline-offset-4")
                          .children(link.target),
                        link.text === null ? "" : ` ${link.text}`
                      )
                    )
                  )
                )
              ),
          h.p
            .class("font-mono text-xs text-muted-foreground")
            .children(`Source: ${api.source.file}:${api.source.range[0]}`)
        ),
        // Table of contents.
        h.aside
          .attr("aria-label", "On this page")
          .class("p-6 text-sm")
          .children(
            h.p.class("mb-2 font-medium").children("On this page"),
            h.ul
              .class("flex flex-col gap-1")
              .children(
                A.map(toc, (section) =>
                  h.li
                    .key(section.id)
                    .children(
                      h.a
                        .attr("href", `#${section.id}`)
                        .class("text-muted-foreground hover:text-foreground")
                        .children(section.title)
                    )
                )
              )
          )
      )
  }
})

/** Components for rendering and hydrating the reference page. */
export const ReferenceComponents = { ReferencePage }
