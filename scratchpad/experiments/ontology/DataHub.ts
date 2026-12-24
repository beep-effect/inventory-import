/**
 * An ontology in DataHub: its classes and properties are the terms of a business glossary there. Every term is
 * written by the urn its ontology and name make, so publishing twice writes the same terms.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { termOf } from "./Expression.ts"
import { describe } from "./Manchester.ts"
import type { Terms } from "./Vocabulary.ts"
import { answerOf } from "./internal/http.ts"
import { $I } from "./internal/identity.ts"
import { JsonText } from "./internal/text.ts"

/**
 * DataHub could not be reached, or refused a call.
 *
 * @see {@link DataHubError.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class DataHubError extends S.TaggedError<DataHubError, { readonly brand: unique symbol }>($I.id("DataHubError"))(
  "DataHubError",
  {
    message: S.String.pipe(S.annotateKey({ description: "What DataHub was asked, and how it refused" })),
    cause: S.Defect().pipe(S.annotateKey({ description: "What the call failed with, or DataHub's answer" }))
  },
  { description: "DataHub could not be reached, or refused a call." }
) {}

export declare namespace DataHubError {
  /**
   * An error as it is encoded.
   *
   * @see {@link DataHubError} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DataHubError"
    readonly message: string
    readonly cause: unknown
  }
}

/**
 * A DataHub metadata service, the token it asks for, and what the glossary covers.
 *
 * @see {@link DataHubServer.Encoded} for fields such as `url` and `token`
 * @category models
 */
export class DataHubServer extends S.Opaque<DataHubServer, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(
      S.annotateKey({ description: "The metadata service's address, such as `https://datahub.internal:8080`" })
    ),
    token: S.Redacted(S.String).pipe(
      S.annotateKey({ description: "A personal access token, where the service asks for one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    description: S.String.pipe(S.annotateKey({ description: "What the glossary covers" }))
  }).pipe(
    $I.annotate("DataHubServer", {
      description: "A DataHub metadata service, the token it asks for, and what the glossary covers."
    })
  )
) {}

export declare namespace DataHubServer {
  /**
   * A server as it is encoded.
   *
   * @see {@link DataHubServer} for the schema that checks fields such as `url` and `token`
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly token?: Redacted.Redacted<string>
    readonly description: string
  }
}

/**
 * What a publish left in DataHub's business glossary.
 *
 * **Details**
 *
 * The result includes the term group’s URN, each published term’s URN by name and the URNs of deleted
 * terms.
 *
 * @see {@link Glossary.Encoded} for fields such as `group` and `terms`
 * @category models
 */
export class Glossary extends S.Opaque<Glossary, { readonly brand: unique symbol }>()(
  S.Struct({
    group: S.String.pipe(S.annotateKey({ description: "The urn of the ontology's term group" })),
    terms: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "Each term's urn, by the term's name" })),
    removed: S.Array(S.String).pipe(S.annotateKey({ description: "The urns of the terms the ontology no longer has" }))
  }).pipe($I.annotate("Glossary", { description: "What a publish left in DataHub's business glossary." }))
) {}

export declare namespace Glossary {
  /**
   * A glossary as it is encoded.
   *
   * @see {@link Glossary} for the schema that checks fields such as `group` and `terms`
   * @category models
   */
  export interface Encoded {
    readonly group: string
    readonly terms: { readonly [name: string]: string }
    readonly removed: ReadonlyArray<string>
  }
}

/** The kinds of entity a glossary is written as; each one's aspect is its name followed by `Info`. */
// literal-case: DataHub names its entity types so on the wire
const GlossaryEntity = LiteralKit(["glossaryNode", "glossaryTerm"]).pipe(
  $I.annotate("GlossaryEntity", { description: "A kind of entity a DataHub glossary is written as." })
)

/** One aspect of one entity, as it is written. */
class Aspect extends S.Opaque<Aspect, { readonly brand: unique symbol }>()(
  S.Struct({
    entity: GlossaryEntity,
    urn: S.String,
    info: S.Unknown
  }).pipe($I.annotate("Aspect", { description: "One aspect of one DataHub entity, as it is written." }))
) {}

/** DataHub's list of the glossary's terms. */
class TermList extends S.Opaque<TermList, { readonly brand: unique symbol }>()(
  S.Struct({
    entities: S.Array(S.Struct({ urn: S.String })).pipe(S.withDecodingDefaultKey(Effect.succeed([])))
  }).pipe($I.annotate("TermList", { description: "DataHub's list of a glossary's terms." }))
) {
  /** The list as the JSON text DataHub sends. */
  static readonly FromJson = S.fromJsonString(TermList)
}

/** A name as part of a DataHub urn: letters, digits, and what joins them. */
const urnPart = (name: string): string => Str.replaceAll(/[^A-Za-z0-9_.-]/g, "_")(name)

/**
 * Publish an ontology to DataHub's business glossary: a term group named after the ontology, and in it a term for each
 * class and property. A term's definition is the term's own `description`, followed by the definition as
 * `Ontology.describe` writes it, so whoever searches DataHub reads what the code means.
 *
 * Each term has a urn made from the ontology's name and its own, so running it again writes the same terms. A term
 * taken out of the ontology is deleted.
 *
 * It speaks the REST API of DataHub's metadata service: the open-source server, or DataHub Cloud.
 *
 * **Example:** Publish the bank's definitions
 * ```typescript
 * yield* OntologyDataHub.publish(
 *   BankOntology,
 *   OntologyDataHub.DataHubServer.make({
 *     url: "https://datahub.internal:8080",
 *     token: Option.some(Redacted.make(token)),
 *     description: "What the bank's words mean.",
 *   }),
 * );
 * ```
 *
 * @category constructors
 */
export const publish: {
  (server: DataHubServer): (ontology: Terms) => Effect.Effect<Glossary, DataHubError, HttpClient.HttpClient>
  (ontology: Terms, server: DataHubServer): Effect.Effect<Glossary, DataHubError, HttpClient.HttpClient>
} = dual(
  2,
  Effect.fn("DataHub.publish")(function* (
    ontology: Terms,
    server: DataHubServer
  ): Effect.fn.Return<Glossary, DataHubError, HttpClient.HttpClient> {
    const client = yield* HttpClient.HttpClient
    const { name, namespace, classes, properties } = termOf(ontology)
    const base = Str.replace(/\/+$/, "")(server.url)

    const call: {
      (what: string): (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<string, DataHubError>
      (request: HttpClientRequest.HttpClientRequest, what: string): Effect.Effect<string, DataHubError>
    } = dual(
      2,
      Effect.fn("DataHub.call")(function* (
        request: HttpClientRequest.HttpClientRequest,
        what: string
      ): Effect.fn.Return<string, DataHubError> {
        const refused = (cause: unknown) => DataHubError.make({ message: `DataHub refused to ${what}.`, cause })
        const response = yield* answerOf({ client, request, token: server.token, refused })
        const text = response.text
        if (response.status < 200 || response.status >= 300) {
          return yield* DataHubError.make({
            message: `DataHub refused to ${what}: status ${response.status}: ${Str.slice(0, 500)(text)}`,
            cause: text
          })
        }
        return text
      })
    )

    const write = Effect.fn("DataHub.write")(function* (aspect: Aspect): Effect.fn.Return<string, DataHubError> {
      const aspectName = `${aspect.entity}Info`
      const value = yield* S.encodeUnknownEffect(JsonText)(aspect.info).pipe(
        Effect.mapError((cause) =>
          DataHubError.make({ message: `DataHub could not encode ${aspectName} for ${aspect.urn}.`, cause })
        )
      )
      return yield* call(
        HttpClientRequest.post(`${base}/aspects`).pipe(
          HttpClientRequest.setUrlParams({ action: "ingestProposal" }),
          HttpClientRequest.setHeaders({ "X-RestLi-Protocol-Version": "2.0.0" }),
          HttpClientRequest.bodyJsonUnsafe({
            proposal: {
              entityType: aspect.entity,
              entityUrn: aspect.urn,
              changeType: "UPSERT",
              aspectName,
              aspect: { contentType: "application/json", value }
            },
            async: "false"
          })
        ),
        `write ${aspect.urn}`
      )
    })

    const prefix = `urn:li:glossaryTerm:${urnPart(name)}.`
    const group = `urn:li:glossaryNode:${urnPart(name)}`
    const all = A.appendAll(R.values(classes), R.values(properties))
    const terms = R.fromIterableWith(all, (term): readonly [string, string] => [
      term.name,
      `${prefix}${urnPart(term.name)}`
    ])

    yield* write(
      Aspect.make({
        entity: GlossaryEntity.Enum.glossaryNode,
        urn: group,
        info: { name, definition: server.description }
      })
    )
    yield* Effect.forEach(
      all,
      (term) =>
        write(
          Aspect.make({
            entity: GlossaryEntity.Enum.glossaryTerm,
            urn: `${prefix}${urnPart(term.name)}`,
            info: {
              name: term.name,
              definition: A.join([...A.fromOption(term.annotations.description), describe(term)], "\n\n"),
              termSource: "INTERNAL",
              sourceRef: "alchemy",
              sourceUrl: `${namespace}${term.name}`,
              parentNode: group
            }
          })
        ),
      { concurrency: 1, discard: true }
    )

    const listed = yield* call(
      HttpClientRequest.get(`${base}/openapi/v3/entity/glossaryterm`).pipe(
        HttpClientRequest.setUrlParams({ count: "1000", aspects: "glossaryTermKey" })
      ),
      "list the glossary's terms"
    )
    const known = yield* S.decodeEffect(TermList.FromJson)(listed).pipe(
      Effect.mapBoth({
        onFailure: (cause) => DataHubError.make({ message: "DataHub listed its terms as what is not JSON.", cause }),
        onSuccess: (list) => A.map(list.entities, (entity) => entity.urn)
      })
    )
    const wanted = HashSet.fromIterable(R.values(terms))
    const removed = A.filter(known, (urn) => Str.startsWith(prefix)(urn) && !HashSet.has(wanted, urn))
    yield* Effect.forEach(
      removed,
      (urn) =>
        call(
          HttpClientRequest.delete(`${base}/openapi/v3/entity/glossaryterm/${encodeURIComponent(urn)}`),
          `delete ${urn}`
        ),
      { concurrency: 1, discard: true }
    )
    return Glossary.make({ group, terms, removed })
  })
)
