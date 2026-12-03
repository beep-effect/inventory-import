/**
 * What the ports' tests share: the identifier and description a schema resolves to, the `$defs` key and `$ref` the
 * JSON Schema document gives it, and whether a port reads and writes every value as its original does.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

/** The identifier a schema resolves to, as Effect reads it (the last check's annotations, or the node's own). */
export const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)

/** The description a schema resolves to. */
export const descriptionOf = (schema: S.Top): string | undefined => SchemaAST.resolveDescription(schema.ast)

/** What `S.toJsonSchemaDocument` says of a schema: the root's `$ref`, if it is one, and the keys of `$defs`. */
export const jsonSchemaOf = (schema: S.Top): { readonly ref: unknown; readonly defs: ReadonlyArray<string> } => {
  const document = S.toJsonSchemaDocument(schema)
  return { ref: document.schema["$ref"], defs: R.keys(document.definitions) }
}

/** What one value gives through a codec: the decoded value and its encoding again, or none where decoding fails. */
const through = (schema: S.Codec<unknown, unknown>, input: unknown): O.Option<readonly [unknown, unknown]> =>
  O.flatMap(S.decodeUnknownOption(schema)(input), (decoded) =>
    O.map(S.encodeUnknownOption(schema)(decoded), (encoded) => [decoded, encoded] as const)
  )

/**
 * Each input through the original and through the port: the two lists are equal when the port reads and writes
 * every value as the original does (`toEqual` on the result).
 */
export const bothWays: {
  (inputs: ReadonlyArray<unknown>): (
    schemas: readonly [S.Codec<unknown, unknown>, S.Codec<unknown, unknown>]
  ) => readonly [ReadonlyArray<O.Option<readonly [unknown, unknown]>>, ReadonlyArray<O.Option<readonly [unknown, unknown]>>]
  (
    schemas: readonly [S.Codec<unknown, unknown>, S.Codec<unknown, unknown>],
    inputs: ReadonlyArray<unknown>
  ): readonly [ReadonlyArray<O.Option<readonly [unknown, unknown]>>, ReadonlyArray<O.Option<readonly [unknown, unknown]>>]
} = dual(
  2,
  (
    schemas: readonly [S.Codec<unknown, unknown>, S.Codec<unknown, unknown>],
    inputs: ReadonlyArray<unknown>
  ): readonly [ReadonlyArray<O.Option<readonly [unknown, unknown]>>, ReadonlyArray<O.Option<readonly [unknown, unknown]>>] => [
    A.map(inputs, (input) => through(schemas[0], input)),
    A.map(inputs, (input) => through(schemas[1], input))
  ]
)

/** How many of the inputs decode: so a test shows it tried values on both sides of the rule. */
export const decodedCount = (results: ReadonlyArray<O.Option<unknown>>): number => A.length(A.getSomes(results))
