/**
 * Public module paths and the source shared by the HTML and Markdown reference.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { DocApi, DocExample, DocLink, DocModel, DocModule, DocSeeTag } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"

/**
 * An emitted module page and the records it documents.
 *
 * @category models
 */
export interface ModulePage {
  readonly module: DocModule
  readonly path: string
  readonly apis: ReadonlyArray<DocApi>
}

/**
 * One package's paths and modules.
 *
 * @category models
 */
export interface PackagePage {
  readonly name: string
  readonly path: string
  readonly modules: ReadonlyArray<ModulePage>
}

/**
 * The published part of the model and the links between its records.
 *
 * @category models
 */
export interface Reference {
  readonly modules: ReadonlyArray<ModulePage>
  readonly packages: ReadonlyArray<PackagePage>
  readonly hrefs: Readonly<Record<string, string>>
}

const packagePath = (name: string): string => `/reference/${name}/`

/**
 * A stable fragment preserving distinctions between declarations with the same name.
 *
 * @category formatting
 */
export const apiAnchor = (api: DocApi): string => `api-${Buffer.from(api.id).toString("base64url")}`

/**
 * The package directory, public module files and public export links from a documentation model.
 *
 * @category converting
 */
export const referenceOf = (model: DocModel): Reference => {
  const byModule = A.groupBy(model.apis, ({ moduleName }) => moduleName)
  const modules = A.map(
    A.filter(model.modules, (module) => module.public === true),
    (module) => {
      const subpath = Str.slice(module.packageName.length + 1)(module.moduleName)
      const path = `${packagePath(module.packageName)}modules/${Str.isEmpty(subpath) ? "" : `${subpath}/`}`
      return { module, path, apis: R.get(byModule, module.moduleName).pipe(O.toArray, A.flatten) }
    }
  )
  const grouped = A.groupBy(modules, ({ module }) => module.packageName)
  return {
    modules,
    packages: A.map(R.toEntries(grouped), ([name, pages]) => ({ name, path: packagePath(name), modules: pages })),
    hrefs: R.fromEntries(
      A.flatMap(modules, ({ apis, path }) => A.map(apis, (api) => [api.id, `${path}#${apiAnchor(api)}`] as const))
    )
  }
}

const escapeLabel = (text: string): string => Str.replace(/[\\[\]]/g, "\\$&")(text)

const printLink = (options: { readonly text: string; readonly href: string }): string =>
  `[${escapeLabel(options.text)}](<${options.href}>)`

const proseOf = (input: {
  readonly text: string
  readonly links: ReadonlyArray<DocLink>
  readonly hrefs: Reference["hrefs"]
}): string =>
  A.reduce(input.links, input.text, (text, link) => {
    const label = link.text.pipe(
      O.orElseSome(() => link.target),
      O.toArray,
      A.join("")
    )
    const href = DocLinkResolution.match(link.resolution, {
      Resolved: ({ apiId }) => R.get(input.hrefs, apiId),
      Unresolved: () => O.none()
    })
    const rendered = O.match(href, {
      onSome: (target) => printLink({ text: label, href: target }),
      onNone: () => `\`${label}\``
    })
    return pipe(text, Str.split(link.raw), A.join(rendered))
  })

const codeFence = (input: { readonly code: string; readonly language: string }): string => {
  const fence = `~~~${A.reduce(Str.matchAll(/~{3,}/g)(input.code), "", (padding, match) =>
    padding.length > match[0].length ? padding : `${match[0]}~`
  )}`
  return `${fence}${input.language}\n${input.code}\n${fence}`
}

const exampleOf = (input: { readonly example: DocExample; readonly heading: string }): string =>
  A.join(
    A.filter(
      [
        `${input.heading} ${input.example.title}`,
        ...O.toArray(input.example.body),
        codeFence({
          code: input.example.code,
          language: input.example.info.pipe(
            O.orElse(() => input.example.language),
            O.toArray,
            A.join("")
          )
        })
      ],
      Str.isNonEmpty
    ),
    "\n\n"
  )

const blockOf = (input: {
  readonly description: DocApi["description"]
  readonly links: ReadonlyArray<DocLink>
  readonly examples: ReadonlyArray<DocExample>
  readonly see: ReadonlyArray<DocSeeTag>
  readonly tags: DocApi["tags"]
  readonly hrefs: Reference["hrefs"]
  readonly heading: string
}): string => {
  const print = (text: string) => proseOf({ text, links: input.links, hrefs: input.hrefs })
  const section = ({ title, text }: { readonly title: string; readonly text: O.Option<string> }) =>
    A.flatMap(O.toArray(text), (text) => [`${input.heading} ${title}`, print(text)])
  return A.join(
    [
      ...input.description.lead.pipe(O.toArray, A.map(print)),
      ...section({ title: "Deprecated", text: input.tags.deprecated }),
      ...section({ title: "When to use", text: input.description.whenToUse }),
      ...section({ title: "Details", text: input.description.details }),
      ...section({ title: "Gotchas", text: input.description.gotchas }),
      ...section({ title: "Default", text: input.tags.default }),
      ...(A.isReadonlyArrayEmpty(input.examples)
        ? []
        : [
            `${input.heading} Examples`,
            ...A.map(input.examples, (example) => exampleOf({ example, heading: `${input.heading}#` }))
          ]),
      ...(A.isReadonlyArrayEmpty(input.see)
        ? []
        : [
            `${input.heading} See also`,
            A.join(
              A.map(input.see, ({ text, links }) => `- ${proseOf({ text, links, hrefs: input.hrefs })}`),
              "\n"
            )
          ])
    ],
    "\n\n"
  )
}

/**
 * The prose and examples introducing a module.
 *
 * @category formatting
 */
export const moduleBody = (input: { readonly page: ModulePage; readonly hrefs: Reference["hrefs"] }): string =>
  blockOf(Struct.assign(input.page.module, { hrefs: input.hrefs, heading: "##" }))

/**
 * A declaration's signature, examples, documentation and overloads as Markdown.
 *
 * @category formatting
 */
export const apiBody = (input: { readonly api: DocApi; readonly hrefs: Reference["hrefs"] }): string => {
  const { api, hrefs } = input
  return A.join(
    A.filter(
      [
        ...api.importGuidance.pipe(
          O.toArray,
          A.map(({ importDeclaration }) => codeFence({ code: importDeclaration, language: "ts" }))
        ),
        ...api.signature.pipe(
          O.toArray,
          A.map((code) => codeFence({ code, language: "ts" }))
        ),
        blockOf(Struct.assign(api, { hrefs, heading: "###" })),
        ...A.map(api.overloads, (overload) =>
          A.join(
            A.filter(
              [
                `### ${overload.form}`,
                ...overload.lead.pipe(
                  O.toArray,
                  A.map((text) => proseOf({ text, links: api.links, hrefs }))
                ),
                codeFence({ code: overload.signature, language: "ts" }),
                ...A.map(overload.examples, (example) => exampleOf({ example, heading: "####" }))
              ],
              Str.isNonEmpty
            ),
            "\n\n"
          )
        ),
        ...A.flatMap(api.twins, (twin) =>
          twin.signature.pipe(
            O.toArray,
            A.map((code) => codeFence({ code, language: "ts" }))
          )
        )
      ],
      Str.isNonEmpty
    ),
    "\n\n"
  )
}

/**
 * The module's Markdown twin, made from the same records as its HTML.
 *
 * @category formatting
 */
export const markdownOf = (input: { readonly page: ModulePage; readonly hrefs: Reference["hrefs"] }): string =>
  `${A.join(
    A.filter(
      [
        `# ${input.page.module.moduleName}`,
        moduleBody(input),
        ...A.flatMap(input.page.apis, (api) => [
          `## ${api.apiName}`,
          ...api.category.pipe(
            O.map(({ role }) => role),
            O.orElse(() => api.tags.category),
            O.toArray
          ),
          apiBody({ api, hrefs: input.hrefs })
        ])
      ],
      Str.isNonEmpty
    ),
    "\n\n"
  )}\n`

/**
 * The root agent index links directly to each package's agent index.
 *
 * @category formatting
 */
export const rootLlms = (input: { readonly reference: Reference; readonly origin: string }): string =>
  A.join(
    [
      "# Inventory API reference",
      "",
      "> Public TypeScript modules and their API documentation.",
      "",
      "## Packages",
      "",
      ...A.map(
        input.reference.packages,
        (pkg) => `- ${printLink({ text: pkg.name, href: `${input.origin}${pkg.path}llms.txt` })}`
      ),
      ""
    ],
    "\n"
  )

/**
 * The package agent index links directly to its Markdown modules.
 *
 * @category formatting
 */
export const packageLlms = (input: { readonly pkg: PackagePage; readonly origin: string }): string =>
  A.join(
    [
      `# ${input.pkg.name}`,
      "",
      "## Modules",
      "",
      ...A.map(
        input.pkg.modules,
        ({ module, path }) => `- ${printLink({ text: module.moduleName, href: `${input.origin}${path}index.md` })}`
      ),
      ""
    ],
    "\n"
  )
