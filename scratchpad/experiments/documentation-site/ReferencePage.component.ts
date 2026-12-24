/**
 * One API's reference page on effect/ui: a sidebar of the package's modules, the API's sections from the model, a
 * table of contents, highlighted code, and a light or dark theme kept in the component's model (the Elm update).
 *
 * @packageDocumentation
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

import * as Identity from "@beep/identity/Identity"
import { readerTags } from "@beep/locale/LocaleTag"

import { tokenClass, tokenize } from "./Highlight.rules.ts"
import { jsonLdOf, origin, overloadFormWord, pagePath, sections, stabilityWord } from "./Reference.rules.ts"
import type { Api, Example, Reference } from "./Reference.schema.ts"
import { PageProps } from "./Reference.schema.ts"

const $I = Identity.make("@inventory/scratchpad")

/**
 * The page's color theme
 *
 * **Details**
 *
 * The reference data comes from the page props.
 *
 * @see {@link PageModel.Encoded} for the input field `dark`
 */
export class PageModel extends S.Opaque<PageModel, { readonly brand: unique symbol }>()(
  S.Struct({ dark: S.Boolean }).pipe($I.annotate("PageModel", { description: "The page's color theme" }))
) {}
export declare namespace PageModel {
  /**
   * The input representation of `PageModel`.
   *
   * @see {@link PageModel} for the schema that checks the input field `dark`
   * @category models
   */
  export interface Encoded {
    readonly dark: boolean
  }
}

/**
 * What the person can do on the page.
 *
 * @see {@link PageMessage.Encoded} for the `ClickedTheme` record
 */
export const PageMessage = UiSchema.TaggedEnum({ ClickedTheme: {} })
export type PageMessage = typeof PageMessage.Type
export declare namespace PageMessage {
  /**
   * The input representation of `PageMessage`.
   *
   * @see {@link PageMessage} for the schema that checks the `ClickedTheme` record
   * @category models
   */
  export type Encoded = { readonly _tag: "ClickedTheme" }
}

/** The next model after a message: the whole update, a pure function. */
export const update: {
  (message: PageMessage): (model: PageModel.Encoded) => PageModel
  (model: PageModel.Encoded, message: PageMessage): PageModel
} = dual(2, (model: PageModel.Encoded, message: PageMessage): PageModel =>
  PageMessage.match(message, { ClickedTheme: () => PageModel.make({ dark: !model.dark }) })
)

const apiOf = ({
  reference,
  moduleName,
  apiName
}: {
  readonly reference: Reference
  readonly moduleName: string
  readonly apiName: string
}): O.Option<Api> =>
  O.flatMap(
    A.findFirst(reference.modules, (module) => module.moduleName === moduleName),
    (module) => A.findFirst(module.apis, (api) => api.apiName === apiName)
  )

const CodeBlock = <M>({ h, code }: { readonly h: Html.H<M>; readonly code: string }) =>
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
const Prose = <M>({ h, text }: { readonly h: Html.H<M>; readonly text: string }) =>
  Markdown.view(h, MarkdownParser.parseMarkdownLenient(text).document, {
    views: {
      InlineCode: (h, code) => h.code.class("rounded bg-muted px-1 font-mono text-[0.9em]").children(code.value),
      Paragraph: (h, _paragraph, content) => h.p.class("leading-7").children(content)
    }
  }).class("flex flex-col gap-3")

const Section = <M>({
  h,
  id,
  title,
  body
}: {
  readonly h: Html.H<M>
  readonly id: string
  readonly title: string
  readonly body: ReadonlyArray<View.Input<M>>
}) =>
  h.section
    .id(id)
    .class("flex scroll-mt-6 flex-col gap-3")
    .children(h.h2.class("text-base font-semibold").children(title), ...body)

const ExampleBlock = <M>({ h, example }: { readonly h: Html.H<M>; readonly example: Example }) =>
  h.div.class("flex flex-col gap-2").children(
    h.h3.class("text-sm font-medium text-muted-foreground").children(`Example (${example.title})`),
    example.body.pipe(
      O.toArray,
      A.map((text) => Prose({ h, text }))
    ),
    CodeBlock({ h, code: example.code })
  )

/** The page. */
const ReferencePage = Html.component({
  name: "ReferencePage",
  props: PageProps,
  model: PageModel,
  message: PageMessage
}).make({
  init: () => PageModel.make({ dark: false }),
  update: ($, message) => $.set(update($.model, message)),
  head: ({ model, props }) => {
    const api = apiOf(props)
    const path = pagePath({ pkg: props.reference.package, moduleName: props.moduleName, apiName: props.apiName })
    return [
      Head.title(`${props.apiName} · ${props.reference.package}`),
      HtmlHead.lang(readerTags.english),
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
    const found = apiOf(h.props)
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
                  [
                    ...O.toArray(api.tags.category),
                    stabilityWord[api.tags.stability],
                    ...api.tags.since.pipe(
                      O.toArray,
                      A.map((since) => `since ${since}`)
                    )
                  ],
                  " · "
                )
              )
            ),
            Button.Button(h, { onPress: PageMessage.ClickedTheme() })
              .class("rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted")
              .children(model.dark ? "Light theme" : "Dark theme")
          ),
          Section({
            h,
            id: "signature",
            title: "Signature",
            // An entry with no signature shows an empty block, where one would be.
            body: [
              O.match(api.signature, {
                onNone: () => CodeBlock({ h, code: "" }),
                onSome: (code) => CodeBlock({ h, code })
              })
            ]
          }),
          api.description.whenToUse.pipe(
            O.toArray,
            A.map((text) => Section({ h, id: "when-to-use", title: "When to use", body: [Prose({ h, text })] }))
          ),
          api.description.details.pipe(
            O.toArray,
            A.map((text) => Section({ h, id: "details", title: "Details", body: [Prose({ h, text })] }))
          ),
          api.description.gotchas.pipe(
            O.toArray,
            A.map((text) => Section({ h, id: "gotchas", title: "Gotchas", body: [Prose({ h, text })] }))
          ),
          A.isReadonlyArrayEmpty(api.overloads)
            ? null
            : Section({
                h,
                id: "overloads",
                title: "Overloads",
                body: A.map(api.overloads, (overload) =>
                  h.div
                    .key(overload.form)
                    .class("flex flex-col gap-2 border-l-2 border-border pl-4")
                    .children(
                      h.h3.class("text-sm font-semibold").children(overloadFormWord[overload.form]),
                      CodeBlock({ h, code: overload.signature }),
                      Prose({ h, text: overload.short }),
                      ExampleBlock({ h, example: overload.example })
                    )
                )
              }),
          A.isReadonlyArrayEmpty(api.examples)
            ? null
            : Section({
                h,
                id: "examples",
                title: "Examples",
                body: A.map(api.examples, (example) => ExampleBlock({ h, example }))
              }),
          A.isReadonlyArrayEmpty(api.see)
            ? null
            : Section({
                h,
                id: "see-also",
                title: "See also",
                body: [
                  h.ul.class("flex flex-col gap-1").children(
                    A.flatMap(api.see, (tag) =>
                      A.map(tag.links, (link) =>
                        h.li.key(link.target).children(
                          h.a
                            .attr("href", pagePath({ pkg: reference.package, moduleName, apiName: link.target }))
                            .class("font-mono text-sm underline underline-offset-4")
                            .children(link.target),
                          link.text.pipe(
                            O.toArray,
                            A.map((text) => ` ${text}`)
                          )
                        )
                      )
                    )
                  )
                ]
              }),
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

/** Components rendered by the documentation site. */
export const ReferenceComponents = { ReferencePage }
