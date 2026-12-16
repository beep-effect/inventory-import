/**
 * The text of the generated models module: each SDK declaration as an `S.Opaque` struct or a named schema, each
 * operation's payload and answer, and the encoded type of every one written out beside it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { encodedMember, fieldsText, type GeneratedField, literalText, type Rendered, schemaText } from "./sdkSchema.ts"
import { GeneratedDeclaration, type ManagerMethod } from "./sdkSurface.ts"

/** The mark that keeps the Box API's own spelling of a literal. */
const literalMark = "// literal-case: Box API values, sent and read as box-node-sdk writes them\n"

/** The block of an encoded type's namespace. */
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

const docBlock = (declared: { readonly name: string; readonly description: string }): string => `/**
 * ${declared.description}
 *
 * @see {@link ${declared.name}.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
`

/** A struct as an `S.Opaque` class, with its encoded interface. */
const structText = (declared: {
  readonly name: string
  readonly description: string
  readonly fields: ReadonlyArray<GeneratedField>
}): string => {
  const members = A.join(
    A.map(declared.fields, (field) => `    ${encodedMember(field)}`),
    "\n"
  )
  const body = A.match(declared.fields, {
    onEmpty: () => "export type Encoded = { readonly [x: string]: never }",
    onNonEmpty: () => `export interface Encoded {\n${members}\n  }`
  })
  const struct = A.match(declared.fields, {
    onEmpty: () => "S.Record(S.String, S.Never)",
    onNonEmpty: (fields) => `S.Struct({\n${fieldsText(fields)}\n  })`
  })
  return `${docBlock(declared)}export class ${declared.name} extends S.Opaque<${declared.name}, { readonly brand: unique symbol }>()(
  ${struct}.pipe($I.annotate(${literalText(declared.name)}, { description: ${literalText(declared.description)} }))
) {}
${encodedNamespace({ name: declared.name, body })}`
}

/** A named schema, its type and its encoded type. */
const aliasText = (declared: {
  readonly name: string
  readonly description: string
  readonly rendered: Rendered
}): string => {
  const annotated: Rendered = {
    ...declared.rendered,
    pipes: A.append(
      declared.rendered.pipes,
      `$I.annotate(${literalText(declared.name)}, { description: ${literalText(declared.description)} })`
    )
  }
  return `${docBlock(declared)}${declared.rendered.literal ? literalMark : ""}export const ${declared.name} = ${schemaText(annotated)}

export type ${declared.name} = typeof ${declared.name}.Type
${encodedNamespace({ name: declared.name, body: `export type Encoded = ${declared.rendered.encoded}` })}`
}

const declarationText = (declaration: GeneratedDeclaration): string =>
  GeneratedDeclaration.$match(declaration, {
    Alias: (alias) =>
      aliasText({
        name: alias.name,
        description: `The Box API's ${alias.name} values, as box-node-sdk declares them.`,
        rendered: alias.rendered
      }),
    Struct: (struct) =>
      structText({
        name: struct.name,
        description: `The Box API's ${struct.name} record, as box-node-sdk declares it.`,
        fields: struct.fields
      })
  })

const payloadText = (method: ManagerMethod): string =>
  structText({
    name: method.payloadName,
    description: `What a caller gives box-node-sdk's ${method.fullMethodName} operation.`,
    fields: A.map(method.parameters, (parameter): GeneratedField => ({
      key: parameter.name,
      optional: parameter.optional,
      rendered: parameter.rendered,
      description: O.none()
    }))
  })

const successText = (method: ManagerMethod): string =>
  aliasText({
    name: method.successName,
    description: `What box-node-sdk's ${method.fullMethodName} operation answers.`,
    rendered: method.success
  })

const leaf = (written: { readonly base: string; readonly encoded: string; readonly literal: boolean }): Rendered => ({
  base: written.base,
  pipes: [],
  encoded: written.encoded,
  literal: written.literal,
  refs: []
})

/** The schemas every generated module may refer to, whatever the SDK declares. */
const preludeText = (methodNames: ReadonlyArray<string>): string =>
  A.join(
    [
      aliasText({
        name: "BoxSerializedData",
        description: "A JSON value box-node-sdk keeps as it was sent.",
        rendered: leaf({ base: "S.Unknown", encoded: "unknown", literal: false })
      }),
      aliasText({
        name: "BoxSdkDate",
        description: "A date as box-node-sdk holds it: its wrapper of a JavaScript date, or the date's text.",
        rendered: leaf({
          base: "S.Union([S.String, S.Struct({ value: S.Date })])",
          encoded: "string | { readonly value: Date }",
          literal: false
        })
      }),
      aliasText({
        name: "BoxSdkDateTime",
        description: "A date and time as box-node-sdk holds it: its wrapper of a JavaScript date, or the text.",
        rendered: leaf({
          base: "S.Union([S.String, S.Struct({ value: S.Date })])",
          encoded: "string | { readonly value: Date }",
          literal: false
        })
      }),
      aliasText({
        name: "BoxMethodName",
        description: "The box-node-sdk operations the driver wraps, each as its manager and method.",
        rendered: leaf({
          base: `LiteralKit([\n${A.join(A.map(methodNames, literalText), ",\n")}\n])`,
          encoded: A.join(A.map(methodNames, literalText), " | "),
          literal: true
        })
      })
    ],
    "\n"
  )

/** The text of the generated models module. */
export const modelsText = (generated: {
  readonly declarations: ReadonlyArray<GeneratedDeclaration>
  readonly methods: ReadonlyArray<ManagerMethod>
  readonly methodNames: ReadonlyArray<string>
}): string => {
  const body = A.join(
    A.flatten([
      [preludeText(generated.methodNames)],
      A.map(generated.declarations, declarationText),
      A.map(generated.methods, payloadText),
      A.map(generated.methods, successText)
    ]),
    "\n"
  )
  return `/**
 * The Box API's records as box-node-sdk declares them, each an Effect schema with its encoded type written out, and
 * the payload and answer of every generated operation.
 *
 * **Details**
 *
 * Generated from the installed box-node-sdk by the package's \`generate\` command: run the command again rather than
 * editing this module.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

${pipe(body, Str.replace(/\n{3,}/g, "\n\n"))}
`
}
