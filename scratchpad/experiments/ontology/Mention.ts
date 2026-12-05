/**
 * An ontology's classes and properties as things an `AI.Process` can mention: the model is told what each term means,
 * and given tools that read it as whoever the session acts for. Nothing here imports `@alchemy.run/ai`: a mention is an
 * object with a well-known key, as a `Domain.Model`'s mentions are. What a reader must not break: every tool reads
 * through the ontology's `readable` rules, as the session's request context, never as the system.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as RequestContext from "@alchemy.run/domain/RequestContext"

import { kindsOf } from "./Evaluate.ts"
import type { ClassExpression, NamedClass, NamedProperty } from "./Expression.ts"
import { isDatatype, termOf } from "./Expression.ts"
import { describe } from "./Manchester.ts"
import { NotReadable, has, members, subjects, values } from "./Read.ts"
import type { StoreError } from "./Store.ts"
import { NotListable } from "./Store.ts"
import type { Ontology, StoreKey, Terms } from "./Vocabulary.ts"

/**
 * Something an `AI.Process` can mention. `Needs` is what running the process then requires, and `As` what a session
 * of it must be started as.
 *
 * @category models
 */
export interface Mention<Needs = never, As = never> {
  readonly "~alchemy/AI/Mention": {
    readonly name: string
    /** The tools, each an inline tool the process reads by its well-known key. */
    readonly tools: Effect.Effect<ReadonlyArray<unknown>, never, Needs>
    readonly as: ((context: Context.Context<never>) => Effect.Effect<RequestContext.Json>) | undefined
  }
  /** Phantom: what a session of a process that mentions this must be started as. */
  readonly "~as"?: As
}

/**
 * What the session of a tool call acts as, as `AI.Acting` provides it.
 *
 * @category models
 */
export interface ActingShape {
  readonly as: RequestContext.Json
}

/** What the session of a tool call acts as (`AI.Acting`), read by its key. */
class Acting extends Context.Service<Acting, ActingShape>()(
  "@inventory/scratchpad/experiments/ontology/Mention/Acting"
) {}

type Term = NamedClass<string, any> | NamedProperty<string, any, any>

/** Characters every MCP client and model provider accepts in a tool name. */
const unsafe = /[^A-Za-z0-9_-]/g

/** The schema of a class's individuals: a datatype's own, its one kind's ids, or a string. */
const schemaOf =
  (ontology: Terms) =>
  (expression: ClassExpression): S.Top => {
    if (isDatatype(expression)) return expression.schema
    const id = A.match(kindsOf(ontology, expression), {
      onEmpty: (): O.Option<S.Top> => O.none(),
      onNonEmpty: (kinds) => (A.isReadonlyArrayEmpty(A.tailNonEmpty(kinds)) ? A.headNonEmpty(kinds).id : O.none())
    })
    return O.isSome(id) ? id.value : S.String
  }

interface Read<Name extends string, Needs> {
  readonly operation: string
  readonly description: string
  readonly parameters: S.Top
  readonly success: S.Top
  readonly run: (
    payload: never
  ) => Effect.Effect<object, NotReadable | NotListable | StoreError, StoreKey<Name> | Needs>
}

const readsOf =
  <Name extends string, Needs>(ontology: Ontology<Name, Needs>) =>
  (term: Term): ReadonlyArray<Read<Name, Needs>> => {
    const meaning = describe(term)
    const schema = schemaOf(ontology)
    return Match.valueTags(term, {
      Property: (property): ReadonlyArray<Read<Name, Needs>> => {
        const subject = schema(property.domain)
        const value = schema(property.range)
        return [
          {
            operation: "values",
            description: `Get a subject's values of ${property.name}.\n${meaning}`,
            parameters: S.Struct({ subject }),
            success: S.Struct({ values: S.Array(value) }),
            run: (payload: { readonly subject: unknown }) =>
              property.pipe(
                values(payload.subject, ontology),
                Effect.map((found) => ({ values: found }))
              )
          },
          {
            operation: "subjects",
            description: `List the subjects you may read that have a value of ${property.name}.\n${meaning}`,
            parameters: S.Struct({ value }),
            success: S.Struct({ subjects: S.Array(subject) }),
            run: (payload: { readonly value: unknown }) =>
              property.pipe(
                subjects(payload.value, ontology),
                Effect.map((found) => ({ subjects: found }))
              )
          }
        ]
      },
      Class: (named): ReadonlyArray<Read<Name, Needs>> => {
        const individual = schema(named)
        return [
          {
            operation: "members",
            description: `List the individuals of ${named.name} you may read.\n${meaning}`,
            parameters: S.Struct({}),
            success: S.Struct({ individuals: S.Array(individual) }),
            run: () =>
              named.pipe(
                members(ontology),
                Effect.map((individuals) => ({ individuals }))
              )
          },
          {
            operation: "has",
            description: `Whether an individual is of ${named.name}.\n${meaning}`,
            parameters: S.Struct({ individual }),
            success: S.Struct({ value: S.Boolean }),
            run: (payload: { readonly individual: unknown }) =>
              named.pipe(
                has(payload.individual, ontology),
                Effect.map((value) => ({ value }))
              )
          }
        ]
      }
    })
  }

/**
 * Some of an ontology's classes and properties as a mention. A class gives the tools `<ontology>_<class>_members` and
 * `_has`; a property gives `<ontology>_<property>_values` and `_subjects`. Each tool's description says what the term
 * means, as `Ontology.describe` writes it.
 *
 * Every tool reads through the ontology's `readable` rules, as whoever the session was started as: a rule that asks
 * who is calling is answered by the session's request context. What the caller may not read comes back as the tool's
 * `NotReadable` failure.
 *
 * **Example** (A process that reviews overdrawn accounts)
 *
 * ```ts
 * export const ReviewLive = Review.toLayer({
 *   description: "Review one customer's overdrawn accounts."
 * })`
 *   Find the accounts to review with ${mention(BankOntology, [Overdrawn, HeldBy])}.
 *   Freeze one that looks like fraud with ${() => Bank.FreezeAccount}.
 * `
 * ```
 *
 * @category constructors
 */
export const mention: {
  (
    terms: ReadonlyArray<Term>
  ): <Name extends string, Needs>(given: Ontology<Name, Needs>) => Mention<StoreKey<Name>, Needs>
  <Name extends string, Needs>(given: Ontology<Name, Needs>, terms: ReadonlyArray<Term>): Mention<StoreKey<Name>, Needs>
} = dual(
  2,
  <Name extends string, Needs>(
    given: Ontology<Name, Needs>,
    terms: ReadonlyArray<Term>
  ): Mention<StoreKey<Name>, Needs> => {
    const ontology = termOf(given)
    const reads = pipe(
      terms,
      A.map((term): Term => termOf(term)),
      A.flatMap((term) =>
        term.pipe(
          readsOf(ontology),
          A.map((read) => ({
            ...read,
            term,
            toolName: Str.replace(unsafe, "_")(`${ontology.name}_${term.name}_${read.operation}`)
          }))
        )
      )
    )
    return {
      "~alchemy/AI/Mention": {
        name: A.join(
          A.map(reads, (read) => `\`${read.toolName}\``),
          ", "
        ),
        // Only a rule can ask who is calling. With none, a session acts as nobody.
        as: R.isEmptyReadonlyRecord(ontology.readable)
          ? undefined
          : (context) => RequestContext.capture.pipe(Effect.provideContext(context)),
        tools: Effect.gen(function* () {
          const context = yield* Effect.context<StoreKey<Name>>()
          return A.map(reads, (read) => ({
            "~alchemy/AI/Tool": "inline",
            toolName: read.toolName,
            // What a plan lists the mention as: a piece of the ontology, not a tool.
            refers: {
              relation: read.operation,
              kind: "Ontology",
              name: `${ontology.name}.${read.term.name}`
            },
            spec: {
              description: read.description,
              parameters: S.toCodecJson(read.parameters),
              success: S.toCodecJson(read.success),
              failure: S.toCodecJson(S.Union([NotReadable, NotListable]))
            },
            handler: Effect.fn("handler")(function* (
              payload: never
            ): Effect.fn.Return<object, NotReadable | NotListable, StoreKey<Name> | Needs> {
              const session = yield* Effect.serviceOption(Acting)
              const acting = yield* session.pipe(
                O.match({ onNone: (): RequestContext.Json => ({}), onSome: ({ as }) => as }),
                RequestContext.restore
              )
              return yield* read.run(payload).pipe(
                // Not being allowed is the tool's answer; a store that fails is a defect.
                Effect.catchTag("StoreError", Effect.die),
                // What a rule asks for is what the session was started as: `~as` requires it.
                Effect.provideContext(acting)
              )
            }, Effect.provideContext(context))
          }))
        })
      }
    }
  }
)
