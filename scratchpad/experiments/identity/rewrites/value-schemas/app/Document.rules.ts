/**
 * What the OpenAPI document says that the contract's own types cannot: corrections made to the generated document
 * only (`OpenApi.Transform` on the `Api`, applied last). Nothing here changes a route, a payload or an answer; the
 * one thing not to break is that every line below states what the server already does, never what it should do.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

/** The name of the security scheme every signed-in endpoint lists: the session cookie Better Auth sets. */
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
) {}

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
) {}

/** Every operation of the document, decoded where read, beside its original mutable write target. */
const operationsOf = (
  spec: Json
): Array<{ readonly method: string; readonly operation: Json; readonly read: Operation }> =>
  A.flatMap(R.values(objectAt(spec, "paths")), (item) =>
    P.isObject(item)
      ? A.getSomes(
          A.map(methods, (method) =>
            O.map(S.decodeUnknownOption(Operation)(item[method]), (read) => ({
              method,
              operation: objectAt(item, method),
              read
            }))
          )
        )
      : []
  )

const refPrefix = "#/components/schemas/"

/** Every `$ref` to a component schema, anywhere in the document, pointed at the component's new name. */
const renameRefs: {
  (renamed: Readonly<Record<string, string>>): (node: unknown) => void
  (node: unknown, renamed: Readonly<Record<string, string>>): void
} = dual(2, (node: unknown, renamed: Readonly<Record<string, string>>): void => {
  if (A.isArray(node)) {
    for (const item of node) renameRefs(item, renamed)
    return
  }
  if (!P.isObject(node)) return
  const ref = node["$ref"]
  if (P.isString(ref) && Str.startsWith(refPrefix)(ref)) {
    const name = Str.slice(refPrefix.length)(ref)
    if (R.has(renamed, name)) node["$ref"] = `${refPrefix}${renamed[name]}`
  }
  for (const value of R.values(node)) renameRefs(value, renamed)
})

/**
 * Component names a reader and a generated client can use. Effect names the wire side of a `Schema.Class` or a
 * `Schema.TaggedError` with `Encoded` appended (`MemberEncoded`), names a schema with an identity identifier by its
 * whole identifier, each character OpenAPI refuses in a key (`@`, `/`) made `_` (`_inventory_kernel_Forbidden`, from
 * `@inventory/kernel/Forbidden`), and emits a second copy
 * (`RowDecision_1`) of a named schema it meets through two routes. Here a schema takes its own name (the last part of
 * the path) when that name is free, and a numbered copy that is identical to the original is folded into it. A copy
 * that differs keeps its number.
 */
/** A part of the document as JSON writes it, told apart by its structure, not by Effect's opaque `Schema.Json`. */
const DocumentPart: S.Codec<S.Json> = $I.annotate(
  S.suspend((): S.Codec<S.Json> =>
    S.Union([S.Null, S.Boolean, S.Finite, S.String, S.Array(DocumentPart), S.Record(S.String, DocumentPart)])
  ),
  "DocumentPart",
  { description: "A part of the document as JSON writes it" }
)

/**
 * True when two parts of the document say the same thing: the same keys and values, whatever order the keys are in.
 * Derived from the structure, so it compares afresh on every pass: `Equal.equals` would remember a pair of objects
 * that a later pass has changed in place.
 */
const sameJson = S.toEquivalence(DocumentPart)
const isDocumentPart = S.is(DocumentPart)
const sameShape: {
  (other: unknown): (one: unknown) => boolean
  (one: unknown, other: unknown): boolean
} = dual(2, (one: unknown, other: unknown): boolean =>
  isDocumentPart(one) && isDocumentPart(other) ? sameJson(one, other) : one === other
)

/** A regular expression's first capture, present only when the complete name matches. */
const nameGroup: {
  (pattern: RegExp): (name: string) => O.Option<string>
  (name: string, pattern: RegExp): O.Option<string>
} = dual(2, (name: string, pattern: RegExp): O.Option<string> =>
  O.flatMap(O.fromNullOr(pattern.exec(name)), (match) => A.get(match, 1))
)

/**
 * An identifier as OpenAPI keys it: `@<scope>/<package>/<Name>` with `@` and each `/` made `_`, so
 * `_<scope>_<package>_<Name>`. The scope and the package are npm names (small letters, digits, `.`, `~`, `-`); the
 * name is the capture.
 */
export const componentName = /^_[a-z0-9.~-]+_[a-z0-9.~-]+_([A-Za-z0-9]+)$/

/** One pass of naming: true when a component was renamed or folded, so another pass may find more. */
const nameOnce = (spec: Json): boolean => {
  const schemas = objectAt(objectAt(spec, "components"), "schemas")
  const renamed: Record<string, string> = {}
  for (const name of R.keys(schemas)) {
    const original = O.filter(
      nameGroup(name, /^(.+)_\d+$/),
      (original) => R.has(schemas, original) && sameShape(schemas[name], schemas[original])
    )
    if (O.isSome(original)) {
      renamed[name] = original.value
      continue
    }
    const unsuffixed = O.match(nameGroup(name, /^(.+)Encoded$/), { onNone: () => name, onSome: identity })
    const plain = O.match(nameGroup(unsuffixed, componentName), {
      onNone: () => unsuffixed,
      onSome: identity
    })
    // Its own name when that is free, or when what holds it is the very same shape.
    if (plain !== name && (!R.has(schemas, plain) || sameShape(schemas[name], schemas[plain]))) {
      renamed[name] = plain
    }
  }
  const next: Json = {}
  for (const [name, schema] of R.toEntries(schemas)) {
    const to = O.match(O.fromNullishOr(renamed[name]), { onNone: () => name, onSome: identity })
    if (!R.has(next, to)) next[to] = schema
  }
  objectAt(spec, "components")["schemas"] = next
  renameRefs(spec, renamed)
  return !R.isEmptyRecord(renamed)
}

// A copy that points at another copy is identical to its original only once that one has been folded, so the
// naming is repeated until a pass changes nothing (a few passes: one per level of nesting).
const nameComponents = (spec: Json): void => {
  let passes = 0
  while (passes < 12 && nameOnce(spec)) passes += 1
}

/**
 * Responses the server can never send, taken off the operations that list them. `SameOrigin` and `ProblemDetails`
 * cover the whole API, so Effect documents their errors on every operation; but `SameOrigin` lets every read through
 * (`RequestSource.allows` in @inventory/kernel/SameOrigin), so a GET never answers `CrossSiteRequest`, and an operation with no
 * path parameter, no query and no body has nothing a caller sent that could fail its Schema with a 400. A 403 that
 * also covers `Forbidden` (a role too low) is shared by both errors and is left as it is.
 */
const dropImpossibleResponses = (spec: Json): void => {
  for (const { method, operation, read } of operationsOf(spec)) {
    if (O.isNone(read.responses)) continue
    const responses = read.responses.value
    const refused = O.flatMap(
      O.flatMap(R.get(responses, "403"), S.decodeUnknownOption(ResponseReference)),
      (response) =>
        O.flatMap(response.content, (content) =>
          O.flatMap(R.get(content, "application/json"), (media) => O.flatMap(media.schema, (schema) => schema.$ref))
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
  components["securitySchemes"] = {
    ...objectAt(components, "securitySchemes"),
    [sessionCookieScheme]: sessionCookie
  }
  for (const { operation, read } of operationsOf(spec)) {
    if (O.exists(read.responses, (responses) => R.has(responses, "401")))
      operation["security"] = [{ [sessionCookieScheme]: [] }]
  }
}

/**
 * The generated OpenAPI document with what only the document can say. Given to `OpenApi.Transform` on the `Api`.
 */
export const describeDocument = (spec: Json): Json => {
  nameComponents(spec)
  dropImpossibleResponses(spec)
  declareSessionCookie(spec)
  return spec
}
