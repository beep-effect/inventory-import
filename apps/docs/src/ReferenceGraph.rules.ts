/**
 * JSON-LD for the static reference, using schema.org terms and named resources.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { DocExample } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"

import type { ModulePage, Reference } from "./Reference.rules.ts"
import { apiAnchor } from "./Reference.rules.ts"

const context = { "@vocab": "https://schema.org/" }

const nodeRef = (id: string) => ({ "@id": id })

const sourceCode = (input: {
  readonly id: string
  readonly name: string
  readonly identifier?: string
  readonly description: O.Option<string>
  readonly text: O.Option<string>
}) => ({
  "@id": input.id,
  "@type": "SoftwareSourceCode",
  name: input.name,
  programmingLanguage: "TypeScript",
  identifier: input.identifier,
  ...O.match(input.description, { onNone: () => ({}), onSome: (description) => ({ description }) }),
  ...O.match(input.text, { onNone: () => ({}), onSome: (text) => ({ text }) })
})

const exampleNode = (input: { readonly id: string; readonly example: DocExample }) => ({
  ...sourceCode({
    id: input.id,
    name: input.example.title,
    description: input.example.body,
    text: O.some(input.example.code)
  }),
  ...O.match(input.example.language, { onNone: () => ({}), onSome: (programmingLanguage) => ({ programmingLanguage }) })
})

/**
 * One module's graph, with its export, overload, example, category and breadcrumb identifiers.
 *
 * @category converting
 */
export const moduleGraph = (input: {
  readonly origin: string
  readonly page: ModulePage
  readonly hrefs: Reference["hrefs"]
}) => {
  const { origin, page, hrefs } = input
  const { module, apis } = page
  const url = origin + page.path
  const moduleId = `${url}#module`
  const examples = A.map(module.examples, (example, index) =>
    exampleNode({ example, id: `${moduleId}-example-${index + 1}` })
  )
  const breadcrumbs = [
    { name: "API reference", url: `${origin}/` },
    { name: module.packageName, url: `${origin}/reference/${module.packageName}/` },
    { name: module.moduleName, url }
  ]
  const items = A.map(breadcrumbs, (item, index) => ({
    "@id": `${url}#breadcrumb-${index + 1}`,
    "@type": "ListItem",
    name: item.name,
    position: index + 1,
    item: nodeRef(item.url)
  }))
  const exports = A.map(apis, (api) => {
    const id = `${url}#${apiAnchor(api)}`
    const examples = A.map(api.examples, (example, index) => exampleNode({ example, id: `${id}-example-${index + 1}` }))
    const overloads = A.map(api.overloads, (overload) => {
      const overloadId = `${id}-overload-${overload.index}`
      const examples = A.map(overload.examples, (example, index) =>
        exampleNode({ example, id: `${overloadId}-example-${index + 1}` })
      )
      const node = {
        ...sourceCode({
          id: overloadId,
          name: overload.form,
          description: overload.lead,
          text: O.some(overload.signature)
        }),
        workExample: A.map(examples, (example) => nodeRef(example["@id"]))
      }
      return { node, examples }
    })
    const role = api.category.pipe(
      O.map(({ role }) => role),
      O.orElse(() => api.tags.category)
    )
    const category = O.map(role, (role) => ({
      "@id": `${url}#category-${encodeURIComponent(role)}`,
      "@type": "DefinedTerm",
      name: role,
      termCode: role
    }))
    const related = A.flatMap(api.see, ({ links }) =>
      A.flatMap(links, (link) =>
        DocLinkResolution.match(link.resolution, {
          Resolved: ({ apiId }) => O.toArray(R.get(hrefs, apiId)),
          Unresolved: () => []
        })
      )
    )
    const node = {
      ...sourceCode({
        id,
        name: api.apiName,
        identifier: api.apiFqn,
        description: api.description.lead,
        text: api.signature
      }),
      ...O.match(category, { onNone: () => ({}), onSome: (term) => ({ about: nodeRef(term["@id"]) }) }),
      hasPart: A.map(overloads, ({ node }) => nodeRef(node["@id"])),
      workExample: A.map(examples, (example) => nodeRef(example["@id"])),
      relatedLink: A.map(A.dedupe(related), (href) => nodeRef(origin + href))
    }
    return { node, examples, overloads, category }
  })
  return {
    "@context": context,
    "@graph": [
      {
        "@id": url,
        "@type": "APIReference",
        name: module.moduleName,
        ...O.match(module.description.lead, { onNone: () => ({}), onSome: (description) => ({ description }) }),
        mainEntity: nodeRef(moduleId),
        breadcrumb: nodeRef(`${url}#breadcrumbs`)
      },
      {
        ...sourceCode({
          id: moduleId,
          name: module.moduleName,
          identifier: module.moduleName,
          description: module.description.lead,
          text: O.none()
        }),
        hasPart: A.map(exports, ({ node }) => nodeRef(node["@id"])),
        workExample: A.map(examples, (example) => nodeRef(example["@id"]))
      },
      {
        "@id": `${url}#breadcrumbs`,
        "@type": "BreadcrumbList",
        itemListElement: A.map(items, (item) => nodeRef(item["@id"]))
      },
      ...items,
      ...examples,
      ...R.values(
        R.fromEntries(
          A.flatMap(exports, ({ category }) =>
            category.pipe(
              O.toArray,
              A.map((term) => [term["@id"], term] as const)
            )
          )
        )
      ),
      ...A.flatMap(exports, ({ node, examples, overloads }) => [
        node,
        ...examples,
        ...A.flatMap(overloads, ({ node, examples }) => [node, ...examples])
      ])
    ]
  }
}

/**
 * A directory page describes the child reference pages it lists.
 *
 * @category converting
 */
export const indexGraph = (input: {
  readonly url: string
  readonly name: string
  readonly children: ReadonlyArray<string>
}) => ({
  "@context": context,
  "@id": input.url,
  "@type": "CollectionPage",
  name: input.name,
  hasPart: A.map(input.children, nodeRef)
})
