/**
 * Pure rules of the reference: where a page lives, the sections it has, the Markdown twin and the JSON-LD, each
 * printed from the same model as the HTML.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Str from "effect/String"

import type { Api, Module, Reference } from "./Reference.schema.ts"
import { Resolution } from "./Reference.schema.ts"

/** The site's origin; a prerender requests pages here. */
export const origin = "https://docs.example.invalid"

/** A module's path segment: its name without the kind ending (`Staging/values/FileProblem`). */
export const moduleSlug = (moduleName: string): string => Str.replace(/\.[a-z]+$/, "")(moduleName)

/** Where an API's HTML page lives. */
export const pagePath = (where: {
  readonly pkg: string
  readonly moduleName: string
  readonly apiName: string
}): `/${string}` => `/reference/${Str.replace(/^@/, "")(where.pkg)}/${moduleSlug(where.moduleName)}/${where.apiName}`

/** One page of a package: the API and its module. */
export interface Page {
  readonly module: Module
  readonly api: Api
}

/** Every page of a package, for the prerender list and the sidebar. */
export const pages = (reference: Reference): ReadonlyArray<Page> =>
  A.flatMap(reference.modules, (module) => A.map(module.apis, (api) => ({ module, api })))

/** Where a page of a package lives. */
export const pathOf: {
  (pkg: string): (page: Page) => `/${string}`
  (page: Page, pkg: string): `/${string}`
} = dual(2, (page: Page, pkg: string): `/${string}` =>
  pagePath({ pkg, moduleName: page.module.moduleName, apiName: page.api.apiName })
)

/** One entry of the page's table of contents. */
export interface Section {
  readonly id: string
  readonly title: string
}

const when = <X>({ present, value }: { readonly present: boolean; readonly value: X }): ReadonlyArray<X> =>
  present ? [value] : []

/** The sections an API's page has, in order: only the ones its block fills. */
export const sections = (api: Api): ReadonlyArray<Section> => [
  { id: "signature", title: "Signature" },
  ...when({ present: O.isSome(api.description.whenToUse), value: { id: "when-to-use", title: "When to use" } }),
  ...when({ present: O.isSome(api.description.details), value: { id: "details", title: "Details" } }),
  ...when({ present: O.isSome(api.description.gotchas), value: { id: "gotchas", title: "Gotchas" } }),
  ...when({ present: A.isReadonlyArrayNonEmpty(api.overloads), value: { id: "overloads", title: "Overloads" } }),
  ...when({ present: A.isReadonlyArrayNonEmpty(api.examples), value: { id: "examples", title: "Examples" } }),
  ...when({ present: A.isReadonlyArrayNonEmpty(api.see), value: { id: "see-also", title: "See also" } })
]

const fence = (code: string): string => "```ts\n" + code + "\n```"

const prose = ({ title, text }: { readonly title: string; readonly text: O.Option<string> }): ReadonlyArray<string> =>
  A.flatMap(O.toArray(text), (body) => ["", `## ${title}`, "", body])

/** The wording shared by the HTML and Markdown overload headings. */
export const overloadFormWord: R.ReadonlyRecord<Api["overloads"][number]["form"], string> = {
  DataFirst: "data-first",
  DataLast: "data-last"
}

/** The stability wording shared by the HTML and Markdown pages. */
export const stabilityWord: R.ReadonlyRecord<Api["tags"]["stability"], string> = {
  Stable: "stable",
  Experimental: "experimental",
  Unstable: "unstable"
}

const reasonWord = { NotFound: "not-found", Ambiguous: "ambiguous" }

/** The page as Markdown, from the same model as its HTML: what `llms.txt` lists. */
export const toMarkdown: {
  (pkg: string): (api: Api) => string
  (api: Api, pkg: string): string
} = dual(2, (api: Api, pkg: string): string =>
  A.join(
    [
      `# ${api.apiName}`,
      "",
      `\`${pkg}/${api.moduleName}\` · ${O.match(api.tags.category, {
        onNone: () => `uncategorised · ${stabilityWord[api.tags.stability]}`,
        onSome: (category) => `${category} · ${stabilityWord[api.tags.stability]}`
      })}`,
      "",
      api.description.short,
      "",
      "## Signature",
      "",
      O.match(api.signature, { onNone: () => fence(""), onSome: fence }),
      ...prose({ title: "When to use", text: api.description.whenToUse }),
      ...prose({ title: "Details", text: api.description.details }),
      ...prose({ title: "Gotchas", text: api.description.gotchas }),
      ...(A.isReadonlyArrayEmpty(api.overloads)
        ? []
        : [
            "",
            "## Overloads",
            ...A.flatMap(api.overloads, (overload) => [
              "",
              `### ${overloadFormWord[overload.form]}`,
              "",
              fence(overload.signature),
              "",
              overload.short,
              "",
              `**Example** (${overload.example.title})`,
              "",
              fence(overload.example.code)
            ])
          ]),
      ...(A.isReadonlyArrayEmpty(api.examples)
        ? []
        : [
            "",
            "## Examples",
            ...A.flatMap(api.examples, (example) => [
              "",
              `### ${example.title}`,
              ...A.flatMap(O.toArray(example.body), (body) => ["", body]),
              "",
              fence(example.code)
            ])
          ]),
      ...(A.isReadonlyArrayEmpty(api.see)
        ? []
        : [
            "",
            "## See also",
            "",
            ...A.flatMap(api.see, (tag) =>
              A.map(tag.links, (link) =>
                Resolution.match(link.resolution, {
                  // A link written with no words of its own is listed with nothing after its colon.
                  Resolved: () =>
                    O.match(link.text, {
                      onNone: () => `- [${link.target}](${link.target}.md): `,
                      onSome: (text) => `- [${link.target}](${link.target}.md): ${text}`
                    }),
                  Unresolved: ({ reason }) => `- ${link.target} (unresolved: ${reasonWord[reason]})`
                })
              )
            )
          ]),
      "",
      `Source: \`${api.source.file}:${api.source.range[0]}\``,
      ""
    ],
    "\n"
  )
)

/** The JSON-LD of one API page: a schema.org `APIReference`. */
export const jsonLdOf: {
  (pkg: string): (api: Api) => Record<string, unknown>
  (api: Api, pkg: string): Record<string, unknown>
} = dual(2, (api: Api, pkg: string): Record<string, unknown> => {
  const url = origin + pagePath({ pkg, moduleName: api.moduleName, apiName: api.apiName })
  return {
    "@context": "https://schema.org",
    "@type": "APIReference",
    name: api.apiName,
    headline: `${api.apiName} (${pkg}/${moduleSlug(api.moduleName)})`,
    description: api.description.short,
    url,
    programmingModel: "TypeScript",
    targetPlatform: "Effect 4.2.0",
    encoding: { "@type": "MediaObject", encodingFormat: "text/markdown", contentUrl: `${url}.md` },
    isPartOf: { "@type": "WebSite", name: `${pkg} reference` }
  }
})

/** `llms.txt` for one package: a heading, a summary, and a link per export to its Markdown twin. */
export const llmsTxt = (reference: Reference): string =>
  A.join(
    [
      `# ${reference.package}`,
      "",
      "> The API reference of one package, one Markdown file per export.",
      ...A.flatMap(reference.modules, (module) => [
        "",
        `## ${module.moduleName}`,
        "",
        ...A.map(
          module.apis,
          (api) =>
            `- [${api.apiName}](${pagePath({ pkg: reference.package, moduleName: module.moduleName, apiName: api.apiName })}.md): ${api.description.short}`
        )
      ]),
      ""
    ],
    "\n"
  )
