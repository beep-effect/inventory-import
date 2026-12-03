/**
 * Pure rules of the reference: where a page lives, the sections it has, the Markdown twin and the JSON-LD, each
 * printed from the same model as the HTML.
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Str from "effect/String"

import type { Api, Module, Reference } from "./Reference.schema.ts"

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

const when = <X>(present: boolean, x: X): ReadonlyArray<X> => (present ? [x] : [])

/** The sections an API's page has, in order: only the ones its block fills. */
export const sections = (api: Api): ReadonlyArray<Section> => [
  { id: "signature", title: "Signature" },
  ...when(api.description.whenToUse !== null, { id: "when-to-use", title: "When to use" }),
  ...when(api.description.details !== null, { id: "details", title: "Details" }),
  ...when(api.description.gotchas !== null, { id: "gotchas", title: "Gotchas" }),
  ...when(api.overloads.length > 0, { id: "overloads", title: "Overloads" }),
  ...when(api.examples.length > 0, { id: "examples", title: "Examples" }),
  ...when(api.see.length > 0, { id: "see-also", title: "See also" })
]

const fence = (code: string): string => "```ts\n" + code + "\n```"

const prose = (title: string, text: string | null): ReadonlyArray<string> =>
  text === null ? [] : ["", `## ${title}`, "", text]

/** The page as Markdown, from the same model as its HTML: what `llms.txt` lists. */
export const toMarkdown: {
  (pkg: string): (api: Api) => string
  (api: Api, pkg: string): string
} = dual(2, (api: Api, pkg: string): string =>
  A.join(
    [
      `# ${api.apiName}`,
      "",
      `\`${pkg}/${api.moduleName}\` · ${api.tags.category ?? "uncategorised"} · ${api.tags.stability}`,
      "",
      api.description.short,
      "",
      "## Signature",
      "",
      fence(api.signature ?? ""),
      ...prose("When to use", api.description.whenToUse),
      ...prose("Details", api.description.details),
      ...prose("Gotchas", api.description.gotchas),
      ...(api.overloads.length === 0
        ? []
        : [
            "",
            "## Overloads",
            ...A.flatMap(api.overloads, (overload) => [
              "",
              `### ${overload.form}`,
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
      ...(api.examples.length === 0
        ? []
        : [
            "",
            "## Examples",
            ...A.flatMap(api.examples, (example) => [
              "",
              `### ${example.title}`,
              ...(example.body === null ? [] : ["", example.body]),
              "",
              fence(example.code)
            ])
          ]),
      ...(api.see.length === 0
        ? []
        : [
            "",
            "## See also",
            "",
            ...A.flatMap(api.see, (tag) =>
              A.map(tag.links, (link) =>
                link.resolution._tag === "Resolved"
                  ? `- [${link.target}](${link.target}.md): ${link.text ?? ""}`
                  : `- ${link.target} (unresolved: ${link.resolution.reason})`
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
