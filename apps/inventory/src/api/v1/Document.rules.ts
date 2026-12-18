/**
 * What the OpenAPI document says that the contract's own types cannot: corrections made to the generated document
 * only (`OpenApi.Transform` on the `Api`, applied last). Nothing here changes a route, a payload or an answer; the
 * one thing not to break is that every line below states what the server already does, never what it should do.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../internal/identity.ts"

/**
 * The name of the security scheme every signed-in endpoint lists: the session cookie Better Auth sets.
 *
 * @category constants
 */
export const sessionCookieScheme = "sessionCookie"

/**
 * The session cookie as an OpenAPI security scheme. Declared here, in the document, and not as `security` on the
 * `Identity` middleware: that would make Effect hand the middleware a decoded cookie, and both implementations (the
 * session's, and the tests' header identity, which reads no cookie) would have to change shape for a line of docs.
 */
const sessionCookie = {
  type: "apiKey",
  in: "cookie",
  name: "inventory.session_token",
  description:
    "The session cookie Better Auth sets when you sign in at `POST /api/auth/sign-in/email` (HttpOnly, " +
    "SameSite=Lax). A copy served over https names it `__Secure-inventory.session_token`. The browser sends it by " +
    "itself; nothing in a header or a payload can choose who a request acts as."
}

/** The document, or one of its objects, as JSON writes it: each read is narrowed where it is made. */
type Json = Record<string, unknown>

/** The object `node` holds under `key`, the very one so a write to it lands in the document; empty when there is none. */
const objectAt: {
  (key: string): (node: Json) => Json
  (node: Json, key: string): Json
} = dual(2, (node: Json, key: string): Json => {
  const child = node[key]
  return P.isObject(child) ? child : {}
})

const methods = ["get", "put", "post", "delete", "patch", "head", "options"]

/** The generated operation fields this document transform reads; other fields stay on the original object. */
class Operation extends S.Opaque<Operation, { readonly brand: unique symbol }>()(
  S.Struct({
    responses: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Responses the generated operation can send" }),
      S.OptionFromOptionalKey
    ),
    parameters: S.Array(S.Unknown).pipe(
      S.annotateKey({ description: "Path and query parameters" }),
      S.OptionFromOptionalKey
    ),
    requestBody: S.Unknown.pipe(
      S.annotateKey({ description: "Request body, when the operation accepts one" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("Operation", { description: "The read view of a generated OpenAPI operation" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(Operation)
}

/** The response reference used to recognize the cross-site refusal; inline schemas carry no reference. */
class ResponseReference extends S.Opaque<ResponseReference, { readonly brand: unique symbol }>()(
  S.Struct({
    content: S.Record(
      S.String,
      S.Struct({
        schema: S.Struct({
          $ref: S.String.pipe(S.annotateKey({ description: "Component reference" }), S.OptionFromOptionalKey)
        }).pipe(S.annotateKey({ description: "Response schema" }), S.OptionFromOptionalKey)
      })
    ).pipe(S.annotateKey({ description: "Response media types" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("ResponseReference", { description: "Reference fields of an OpenAPI response" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(ResponseReference)
}

/** Every operation of the document, decoded where read, beside its original mutable write target. */
const operationsOf = (
  spec: Json
): Array<{ readonly method: string; readonly operation: Json; readonly read: Operation }> =>
  A.flatMap(R.values(objectAt(spec, "paths")), (item) =>
    P.isObject(item)
      ? A.filterMap(
          methods,
          Filter.fromPredicateOption((method) =>
            O.map(Operation.decodeUnknownOption(item[method]), (read) => ({
              method,
              operation: objectAt(item, method),
              read
            }))
          )
        )
      : []
  )

const refPrefix = "#/components/schemas/"

/** The new `$ref` of a reference to a renamed component schema; none for any other value. */
const renamedRef = ({
  ref,
  renamed
}: {
  readonly ref: unknown
  readonly renamed: R.ReadonlyRecord<string, string>
}): O.Option<string> =>
  P.isString(ref) && Str.startsWith(refPrefix)(ref)
    ? O.map(R.get(renamed, Str.slice(refPrefix.length)(ref)), (name) => `${refPrefix}${name}`)
    : O.none()

/** Every `$ref` to a component schema, anywhere in the document, pointed at the component's new name. */
const renameRefs: {
  (renamed: R.ReadonlyRecord<string, string>): (node: unknown) => void
  (node: unknown, renamed: R.ReadonlyRecord<string, string>): void
} = dual(2, (node: unknown, renamed: R.ReadonlyRecord<string, string>): void => {
  if (A.isArray(node)) {
    for (const item of node) renameRefs(item, renamed)
    return
  }
  if (!P.isObject(node)) return
  const ref = renamedRef({ ref: node["$ref"], renamed })
  if (O.isSome(ref)) R.assignProperty(node, "$ref", ref.value)
  for (const value of R.values(node)) renameRefs(value, renamed)
})

/** A part of the document as JSON writes it, told apart by its structure, not by Effect's opaque `Schema.Json`. */
const DocumentPartShape: S.Codec<S.Json> = S.suspend((): S.Codec<S.Json> =>
  S.Union([S.Null, S.Boolean, S.Finite, S.String, S.Array(DocumentPartShape), S.Record(S.String, DocumentPartShape)])
)

/**
 * True when two parts of the document say the same thing: the same keys and values, whatever order the keys are in.
 * Derived from the structure, so it compares afresh on every pass: `Equal.equals` would remember a pair of objects
 * that a later pass has changed in place.
 */
const DocumentPart = DocumentPartShape.pipe(
  withStatics((schema) => ({ equivalence: S.toEquivalence(schema), is: S.is(schema) }))
)
const sameShape: {
  (other: unknown): (one: unknown) => boolean
  (one: unknown, other: unknown): boolean
} = dual(2, (one: unknown, other: unknown): boolean =>
  DocumentPart.is(one) && DocumentPart.is(other) ? DocumentPart.equivalence(one, other) : one === other
)

/** A regular expression's first capture, present only when the complete name matches. */
const nameGroup: {
  (pattern: RegExp): (name: string) => O.Option<string>
  (name: string, pattern: RegExp): O.Option<string>
} = dual(2, (name: string, pattern: RegExp): O.Option<string> =>
  O.flatMap(O.fromNullOr(pattern.exec(name)), (match) => A.get(match, 1))
)

/** The component's declaration name, outside Effect's package and encoded-side spelling. */
const shortComponentName = (name: string): string => {
  const unsuffixed = O.getOrElse(nameGroup(name, /^(.+)Encoded$/), () => name)
  return O.getOrElse(
    nameGroup(unsuffixed, /^(?:_[a-z0-9-][a-z0-9._-]*_)?[a-z0-9-][a-z0-9._-]*_([A-Z][A-Za-z0-9]*)$/),
    () => unsuffixed
  )
}

/** One pass of naming: true when a component was renamed or folded, so another pass may find more. */
const nameOnce = (spec: Json): boolean => {
  const components = objectAt(spec, "components")
  const schemas = objectAt(components, "schemas")
  const source = R.toEntries(schemas)
  const [, aliases] = A.mapAccum(source, HashMap.fromIterable(source), (occupied, [name, schema]) => {
    const sameAs = (candidate: string): boolean =>
      O.exists(R.get(schemas, candidate), (matched) => sameShape(schema, matched))
    const original = O.flatMap(nameGroup(name, /^(.+)_\d+$/), (base) =>
      O.liftPredicate(R.has(schemas, base) ? base : shortComponentName(base), sameAs)
    )
    if (O.isSome(original)) return [occupied, [name, O.some(original.value)] as const] as const
    const plain = shortComponentName(name)
    const held = HashMap.get(occupied, plain)
    if (plain !== name && (O.isNone(held) || sameShape(schema, held.value))) {
      return [HashMap.set(occupied, plain, schema), [name, O.some(plain)] as const] as const
    }
    return [occupied, [name, O.none<string>()] as const] as const
  })
  const renamed = R.getSomes(R.fromEntries(aliases))
  const groups = A.groupBy(source, ([name]) => O.getOrElse(R.get(renamed, name), () => name))
  R.assignProperty(
    components,
    "schemas",
    R.map(groups, (entries) => A.headNonEmpty(entries)[1])
  )
  renameRefs(spec, renamed)
  return !R.isEmptyRecord(renamed)
}

/**
 * Publish short component names and fold matching copies. Effect names the wire side of a class with
 * `Encoded`, qualifies package names, and appends a number to copies. A copy can match its original after
 * a pass shortens their references, so repeat the pass until nothing changes.
 */
const nameComponents = (spec: Json): void => {
  let passes = 0
  while (passes < 12 && nameOnce(spec)) passes += 1
}

/**
 * Responses the server can never send, taken off the operations that list them. `SameOrigin` and `ProblemDetails`
 * cover the whole API, so Effect documents their errors on every operation; but `SameOrigin` lets every read through
 * (`RequestSource.allows` in the kernel's `SameOrigin` module), so a GET never answers `CrossSiteRequest`, and an operation with no
 * path parameter, no query and no body has nothing a caller sent that could fail its Schema with a 400. A 403 that
 * also covers `Forbidden` (a role too low) is shared by both errors and is left as it is.
 */
const dropImpossibleResponses = (spec: Json): void => {
  for (const { method, operation, read } of operationsOf(spec)) {
    if (O.isNone(read.responses)) continue
    const responses = read.responses.value
    const refused = R.get(responses, "403").pipe(
      O.flatMap(ResponseReference.decodeUnknownOption),
      O.flatMap((response) =>
        O.flatMap(response.content, (content) =>
          O.flatMap(R.get(content, "application/json"), (media) => O.flatMap(media.schema, (schema) => schema.$ref))
        )
      )
    )
    if (method === "get" && O.contains(refused, `${refPrefix}CrossSiteRequest`))
      delete objectAt(operation, "responses")["403"]
    const noParameters = !O.exists(read.parameters, A.isReadonlyArrayNonEmpty)
    if (noParameters && O.isNone(read.requestBody)) delete objectAt(operation, "responses")["400"]
  }
}

/**
 * The session cookie declared as a scheme, and required on every operation that can answer 401: exactly the
 * endpoints under the `Identity` middleware, whose error (`NotSignedIn`) is that 401. `identity.session` answers for
 * nobody too, has no 401, and stays open.
 */
const declareSessionCookie = (spec: Json): void => {
  const components = objectAt(spec, "components")
  R.assignProperty(
    components,
    "securitySchemes",
    R.set(objectAt(components, "securitySchemes"), sessionCookieScheme, sessionCookie)
  )
  for (const { operation, read } of operationsOf(spec)) {
    if (O.exists(read.responses, (responses) => R.has(responses, "401")))
      R.assignProperty(operation, "security", [R.singleton(sessionCookieScheme, [])])
  }
}

/**
 * The generated OpenAPI document with what only the document can say. Given to `OpenApi.Transform` on the `Api`.
 *
 * @category combinators
 */
export const describeDocument = (spec: Json): Json => {
  nameComponents(spec)
  dropImpossibleResponses(spec)
  declareSessionCookie(spec)
  return spec
}

/** The operator's access token, the bearer /mcp accepts, as an OpenAPI security scheme. */
const operatorBearer = {
  type: "http",
  scheme: "Bearer",
  description: "The operator's OAuth access token accepted by /mcp."
}

/**
 * The operator's document with short component names, and either credential (the bearer or the session cookie)
 * accepted on each of its operations. Given to `OpenApi.Transform` on the `OperatorApi`.
 *
 * @category combinators
 */
export const describeOperatorDocument = (spec: Json): Json => {
  nameComponents(spec)
  const components = objectAt(spec, "components")
  const schemes = pipe(
    objectAt(components, "securitySchemes"),
    R.set("bearer", operatorBearer),
    R.set(sessionCookieScheme, sessionCookie)
  )
  R.assignProperty(components, "securitySchemes", schemes)
  for (const { operation } of operationsOf(spec))
    R.assignProperty(operation, "security", [R.singleton("bearer", []), R.singleton(sessionCookieScheme, [])])
  return spec
}
