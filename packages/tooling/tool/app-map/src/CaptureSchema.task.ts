/**
 * Open the schema the target owner already saved. Capture does not perform discovery requests.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as G from "graphql"

import { expandHome } from "./RecordJournal.service.ts"

const invalid = "The saved GraphQL schema is invalid. Capture cannot authorize GraphQL operations with it."
const decodeDocument = S.decodeEffect(S.fromJsonString(S.JsonObject))

// graphql-js reads the rest of the introspection result itself while it builds the schema.
const isIntrospection = (value: unknown): value is G.IntrospectionQuery => P.hasProperty(value, "__schema")

const introspected = Effect.fnUntraced(function* (input: {
  readonly text: string
  readonly assumeValid: boolean
}): Effect.fn.Return<G.GraphQLSchema, string> {
  const doc = yield* decodeDocument(input.text).pipe(Effect.mapError(() => invalid))
  const data = doc.data ?? doc
  if (doc.errors !== undefined || !isIntrospection(data)) return yield* Effect.fail(invalid)
  // graphql-js constructs all types and relationships before validating the resulting schema.
  return yield* Effect.try({
    try: () => withSpecifiedDirectives(G.buildClientSchema(data, { assumeValid: input.assumeValid })),
    catch: () => invalid
  })
})

// A server may leave GraphQL's own directives (`@include`, `@skip` and the rest) out of its introspection answer;
// every server supports them all the same, so a schema read from one holds each it does not list.
const withSpecifiedDirectives = (schema: G.GraphQLSchema): G.GraphQLSchema => {
  const listed = A.map(schema.getDirectives(), (directive) => directive.name)
  const missing = A.filter(G.specifiedDirectives, (directive) => !A.contains(listed, directive.name))
  return A.isReadonlyArrayEmpty(missing)
    ? schema
    : new G.GraphQLSchema({ ...schema.toConfig(), directives: [...missing, ...schema.getDirectives()] })
}

// An enum with no values admits no value, so an operation that sends one is refused all the same; graphql-js counts
// such an enum as invalid, and a server may still list one.
const emptyEnum = (error: G.GraphQLError): boolean =>
  /^Enum type \w+ must define one or more values\.$/.test(error.message)

const buildSchema = (input: { readonly text: string; readonly assumeValid: boolean }) =>
  Str.startsWith(Str.trimStart(input.text), "{")
    ? introspected(input)
    : Effect.try({ try: () => G.buildSchema(input.text, { assumeValid: input.assumeValid }), catch: () => invalid })

/** Validate a local SDL document or GraphQL introspection response with graphql-js before admitting operations. A
 * path that starts `~/` is read from the home directory. Of graphql-js's schema errors, only an enum with no values is
 * let through: it admits no value, so it authorizes nothing.
 * @category programs
 */
export const readCaptureSchema = Effect.fn("Map.readCaptureSchema")(function* (input: {
  readonly directory: string
  readonly file: string
}): Effect.fn.Return<G.GraphQLSchema, string, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const text = yield* fs
    .readFileString(paths.resolve(input.directory, expandHome(paths, input.file)))
    .pipe(Effect.mapError(() => "Could not read the saved schema"))
  const checked = yield* buildSchema({ text, assumeValid: false })
  if (!A.every(G.validateSchema(checked), emptyEnum)) return yield* Effect.fail(invalid)
  // Built again as valid, so graphql-js does not refuse each operation for the enum it was just shown to be harmless.
  return yield* buildSchema({ text, assumeValid: true })
})
