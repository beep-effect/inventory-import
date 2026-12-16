/**
 * The text of the generated models modules: each entry as an `S.Opaque` struct, a literal kit or a named schema, with
 * its encoded type written out beside it, and each file's imports of the files before it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { ModelFile } from "./modelPlan.ts"
import { ModelEntry, StructItem, dependenciesOf } from "./modelPlan.ts"
import type { LiteralValue, Rendered } from "./sdkSchema.ts"
import { encodedMember, fieldText, leaf, literalMark, literalText, schemaText } from "./sdkSchema.ts"

/** The doc block above a declaration, its lead the description its annotation carries. */
const docBlock = (declared: { readonly name: string; readonly description: string }): string => `/**
 * ${declared.description}
 *
 * @see {@link ${declared.name}.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
`

/** The namespace that holds a declaration's encoded type, and that type's doc block. */
const encodedNamespace = (declared: { readonly name: string; readonly body: string }): string => `
export declare namespace ${declared.name} {
  /**
   * Encoded representation of {@link ${declared.name}}.
   *
   * @see {@link ${declared.name}} for the schema that decodes and checks this encoded input.
   * @category models
   */
  ${declared.body}
}
`

/** The annotation a declaration's schema is piped through. */
const annotation = (declared: { readonly name: string; readonly description: string }): string =>
  `$I.annotate(${literalText(declared.name)}, { description: ${literalText(declared.description)} })`

/** One item of a struct as the lines of its fields. */
const itemText = (item: StructItem): string =>
  StructItem.$match(item, {
    Field: ({ field }) => fieldText(field),
    Spread: (spread) => A.join(A.prepend(A.map(spread.overrides, fieldText), `...${spread.name}.fields,`), "\n")
  })

/** A struct as an `S.Opaque` class, with its encoded interface. */
const structText = (struct: Extract<ModelEntry, { readonly _tag: "Struct" }>): string => {
  const spreads = A.getSomes(
    A.map(struct.items, (item) => (StructItem.$is("Spread")(item) ? O.some(`${item.name}.Encoded`) : O.none<string>()))
  )
  const members = A.getSomes(
    A.map(struct.items, (item) =>
      StructItem.$is("Field")(item) ? O.some(`    ${encodedMember(item.field)}`) : O.none<string>()
    )
  )
  const heritage = A.match(spreads, { onEmpty: () => "", onNonEmpty: (names) => ` extends ${A.join(names, ", ")}` })
  const body = A.match(struct.items, {
    onEmpty: () => "export type Encoded = { readonly [x: string]: never }",
    onNonEmpty: () => `export interface Encoded${heritage} {\n${A.join(members, "\n")}\n  }`
  })
  const schema = A.match(struct.items, {
    onEmpty: () => "S.Record(S.String, S.Never)",
    onNonEmpty: (items) => `S.Struct({\n${A.join(A.map(items, itemText), "\n")}\n  })`
  })
  return `${docBlock(struct)}export class ${struct.name} extends S.Opaque<${struct.name}, { readonly brand: unique symbol }>()(
  ${schema}.pipe(${annotation(struct)})
) {}
${encodedNamespace({ name: struct.name, body })}`
}

/** A named schema, its type and its encoded type. */
const aliasText = (alias: Extract<ModelEntry, { readonly _tag: "Alias" }>): string => {
  const annotated: Rendered = { ...alias.rendered, pipes: A.append(alias.rendered.pipes, annotation(alias)) }
  return `${docBlock(alias)}${alias.rendered.literal ? literalMark : ""}export const ${alias.name} = ${schemaText(annotated)}

export type ${alias.name} = typeof ${alias.name}.Type
${encodedNamespace({ name: alias.name, body: `export type Encoded = ${alias.rendered.encoded}` })}`
}

/** A list of literal values as a `LiteralKit`, its encoded type read from the kit's own values. */
const kitText = (kit: Extract<ModelEntry, { readonly _tag: "Kit" }>): string =>
  `${docBlock(kit)}${A.some(kit.values, P.isString) ? literalMark : ""}export const ${kit.name} = LiteralKit([
${A.join(A.map(kit.values, literalText), ",\n")}
]).pipe(${annotation(kit)})

export type ${kit.name} = typeof ${kit.name}.Type
${encodedNamespace({ name: kit.name, body: `export type Encoded = (typeof ${kit.name}.literals)[number]` })}`

/**
 * One entry as the text of its declarations.
 *
 * @category formatting
 */
export const entryText = (entry: ModelEntry): string =>
  ModelEntry.$match(entry, { Struct: structText, Alias: aliasText, Kit: kitText })

/**
 * The entries every generated models file may refer to, whatever the SDK declares: the SDK's raw JSON, its two date
 * wrappers, and the names of the operations the driver wraps.
 *
 * @category constructors
 */
export const preludeEntries = (methodNames: ReadonlyArray<string>): ReadonlyArray<ModelEntry> =>
  A.appendAll(
    [
      ModelEntry.Alias({
        name: "BoxSerializedData",
        description: "A JSON value box-node-sdk keeps as it was sent.",
        rendered: leaf({ base: "S.Unknown", encoded: "unknown" })
      }),
      ModelEntry.Alias({
        name: "BoxSdkDate",
        description: "A date as box-node-sdk holds it: its wrapper of a JavaScript date, or the date's text.",
        rendered: leaf({
          base: "S.Union([S.String, S.Struct({ value: S.Date })])",
          encoded: "string | { readonly value: Date }"
        })
      }),
      ModelEntry.Alias({
        name: "BoxSdkDateTime",
        description: "A date and time as box-node-sdk holds it: its wrapper of a JavaScript date, or the text.",
        rendered: leaf({
          base: "S.Union([S.String, S.Struct({ value: S.Date })])",
          encoded: "string | { readonly value: Date }"
        })
      })
    ],
    A.match(methodNames, {
      onEmpty: () => A.empty<ModelEntry>(),
      onNonEmpty: (values: A.NonEmptyReadonlyArray<LiteralValue>) => [
        ModelEntry.Kit({
          name: "BoxMethodName",
          description: "The box-node-sdk operations the driver wraps, each as its manager and method.",
          values
        })
      ]
    })
  )

/** The module header of one generated models file. */
const headerText = (reading: { readonly index: number; readonly count: number }): string =>
  reading.index === 0
    ? `/**
 * The Box API's records as box-node-sdk declares them that the driver's own modules read, and every record those
 * refer to, each an Effect schema with its encoded type written out.
 *
 * **Details**
 *
 * Generated from the installed box-node-sdk by the package's \`generate\` command, with the ${reading.count - 1} other
 * models modules: run the command again rather than editing this module.
 *
 * @packageDocumentation
 */`
    : `/**
 * Part ${reading.index + 1} of the Box API's generated models: records as box-node-sdk declares them, and the payload
 * and answer of generated operations, each an Effect schema with its encoded type written out.
 *
 * **Details**
 *
 * Generated from the installed box-node-sdk by the package's \`generate\` command: run the command again rather than
 * editing this module. It imports only from the models modules before it.
 *
 * @packageDocumentation
 */`

/**
 * The module every generated model is declared in, by the model's name.
 *
 * @category getters
 */
export const modulesByName = (files: ReadonlyArray<ModelFile>): HashMap.HashMap<string, string> =>
  HashMap.fromIterable(A.flatMap(files, (file) => A.map(file.entries, (entry) => [entry.name, file.name] as const)))

/**
 * The imports of names from the generated models modules, one line for each module, the names sorted.
 *
 * @category formatting
 */
export const importsText = (reading: {
  readonly names: ReadonlyArray<string>
  readonly modules: HashMap.HashMap<string, string>
  readonly from: string
  readonly kind: "import" | "import type"
}): string =>
  pipe(
    A.dedupe(reading.names),
    A.filterMap(
      Filter.fromPredicateOption((name: string) =>
        HashMap.get(reading.modules, name).pipe(O.map((module) => [module, name] as const))
      )
    ),
    A.groupBy(([module]) => module),
    R.toEntries,
    A.sort(Order.mapInput(Order.String, ([module]: readonly [string, unknown]) => module)),
    A.map(
      ([module, pairs]) =>
        `${reading.kind} { ${A.join(
          A.sort(
            A.map(pairs, ([, name]) => name),
            Order.String
          ),
          ", "
        )} } from "${reading.from}${module}.schema.ts"`
    ),
    A.join("\n")
  )

/**
 * The text of every generated models file, by its module name.
 *
 * @category formatting
 */
export const modelFilesText = (
  files: ReadonlyArray<ModelFile>
): ReadonlyArray<{ readonly name: string; readonly text: string }> => {
  const modules = modulesByName(files)
  return A.map(files, (file, index) => {
    const own = A.map(file.entries, (entry) => entry.name)
    const body = pipe(A.join(A.map(file.entries, entryText), "\n"), Str.replace(/\n{3,}/g, "\n\n"))
    const imported = importsText({
      names: A.filter(A.flatMap(file.entries, dependenciesOf), (name) => !A.contains(own, name)),
      modules,
      from: "./",
      kind: "import"
    })
    return {
      name: file.name,
      text: `${headerText({ index, count: files.length })}

import * as S from "effect/Schema"

${Str.includes("LiteralKit(")(body) ? 'import { LiteralKit } from "@beep/schema/LiteralKit"\n\n' : ""}import { $I } from "../internal/identity.ts"
${imported}

${body}
`
    }
  })
}
