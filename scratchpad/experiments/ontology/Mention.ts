import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

/**
 * An ontology's classes and properties as things an `AI.Process` can
 * mention: the model is told what each term means, and given tools that
 * read it as whoever the session acts for.
 *
 * Nothing here imports `@alchemy.run/ai`: a mention is an object with a
 * well-known key, as a `Domain.Model`'s mentions are.
 *
 * ```typescript
 * import { mention } from "@alchemy.run/ontology/Mention";
 * ```
 *
 * @module
 */
import * as RequestContext from "@alchemy.run/domain/RequestContext"

import { kindsOf } from "./Evaluate.ts"
import type { ClassExpression, NamedClass, NamedProperty } from "./Expression.ts"
import { termOf } from "./Expression.ts"
import { describe } from "./Manchester.ts"
import { NotReadable, has, members, subjects, values } from "./Read.ts"
import type { StoreError } from "./Store.ts"
import { NotListable } from "./Store.ts"
import type { Ontology, StoreKey, Terms } from "./Vocabulary.ts"

/**
 * Something an `AI.Process` can mention. `R` is what running the process
 * then requires, and `As` what a session of it must be started as.
 */
export interface Mention<R = never, As = never> {
  readonly "~alchemy/AI/Mention": {
    readonly name: string
    readonly tools: Effect.Effect<ReadonlyArray<never>, never, R>
    readonly as: ((context: Context.Context<never>) => Effect.Effect<RequestContext.Json>) | undefined
  }
  /** Phantom: what a session of a process that mentions this must be started as. */
  readonly "~as"?: As
}

/** What the session of a tool call acts as (`AI.Acting`), read by its key. */
class Acting extends Context.Service<Acting, { readonly as: RequestContext.Json }>()(
  "@inventory/scratchpad/experiments/ontology/Mention/Acting"
) {}

type Term = NamedClass<string, any> | NamedProperty<string, any, any>

/** Characters every MCP client and model provider accepts in a tool name. */
const unsafe = /[^A-Za-z0-9_-]/g

/** The schema of a class's individuals: a datatype's own, a kind's ids, or a string. */
const schemaOf = (ontology: Terms, expression: ClassExpression): S.Top => {
  if (expression._tag === "Datatype") return expression.schema
  const kinds = kindsOf(ontology, expression)
  return (kinds.length === 1 ? kinds[0]!.id : undefined) ?? S.String
}

interface Read<Name extends string, R> {
  readonly operation: string
  readonly description: string
  readonly parameters: S.Top
  readonly success: S.Top
  readonly run: (payload: never) => Effect.Effect<object, NotReadable | NotListable | StoreError, StoreKey<Name> | R>
}

const readsOf = <Name extends string, R>(ontology: Ontology<Name, R>, term: Term): ReadonlyArray<Read<Name, R>> => {
  const meaning = describe(term)
  if (term._tag === "Class") {
    const individual = schemaOf(ontology, term)
    return [
      {
        operation: "members",
        description: `List the individuals of ${term.name} you may read.\n${meaning}`,
        parameters: S.Struct({}),
        success: S.Struct({ individuals: S.Array(individual) }),
        run: () =>
          term.pipe(
            members(ontology),
            Effect.map((individuals) => ({ individuals }))
          )
      },
      {
        operation: "has",
        description: `Whether an individual is of ${term.name}.\n${meaning}`,
        parameters: S.Struct({ individual }),
        success: S.Struct({ value: S.Boolean }),
        run: (payload: { readonly individual: unknown }) =>
          term.pipe(
            has(payload.individual, ontology),
            Effect.map((value) => ({ value }))
          )
      }
    ]
  }
  const subject = schemaOf(ontology, term.domain)
  const value = schemaOf(ontology, term.range)
  return [
    {
      operation: "values",
      description: `Get a subject's values of ${term.name}.\n${meaning}`,
      parameters: S.Struct({ subject }),
      success: S.Struct({ values: S.Array(value) }),
      run: (payload: { readonly subject: unknown }) =>
        term.pipe(
          values(payload.subject, ontology),
          Effect.map((values) => ({ values }))
        )
    },
    {
      operation: "subjects",
      description: `List the subjects you may read that have a value of ${term.name}.\n${meaning}`,
      parameters: S.Struct({ value }),
      success: S.Struct({ subjects: S.Array(subject) }),
      run: (payload: { readonly value: unknown }) =>
        term.pipe(
          subjects(payload.value, ontology),
          Effect.map((subjects) => ({ subjects }))
        )
    }
  ]
}

/**
 * Some of an ontology's classes and properties as a mention. A class gives
 * the tools `<ontology>_<class>_members` and `_has`; a property gives
 * `<ontology>_<property>_values` and `_subjects`. Each tool's description
 * says what the term means, as `Ontology.describe` writes it.
 *
 * Every tool reads through the ontology's `readable` rules, as whoever the
 * session was started as: a rule that asks who is calling is answered by
 * the session's request context. What the caller may not read comes back
 * as the tool's `NotReadable` failure.
 *
 * **Example:** A process that reviews overdrawn accounts
 * ```typescript
 * export const ReviewLive = Review.toLayer({
 *   description: "Review one customer's overdrawn accounts.",
 * })`
 *   Find the accounts to review with ${mention(BankOntology, Overdrawn, HeldBy)}.
 *   Freeze one that looks like fraud with ${() => Bank.FreezeAccount}.
 * `;
 * ```
 */
export const mention = <Name extends string, R>(
  given: Ontology<Name, R>,
  ...terms: ReadonlyArray<Term>
): Mention<StoreKey<Name>, R> => {
  const ontology = termOf(given)
  const reads = pipe(
    terms,
    A.map((term): Term => termOf(term)),
    A.flatMap((term) =>
      A.map(readsOf(ontology, term), (read) => ({
        ...read,
        term,
        toolName: Str.replace(unsafe, "_")(`${ontology.name}_${term.name}_${read.operation}`)
      }))
    )
  )
  return {
    "~alchemy/AI/Mention": {
      name: A.join(
        A.map(reads, (read) => `\`${read.toolName}\``),
        ", "
      ),
      // Only a rule can ask who is calling. With none, a session acts as nobody.
      as:
        ontology.readable.size > 0
          ? (context) => RequestContext.capture.pipe(Effect.provideContext(context))
          : undefined,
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
          handler: Effect.fn("handler")(function* (payload: never) {
            const sessionOption = yield* Effect.serviceOption(Acting)
            const session = O.getOrUndefined(sessionOption)
            const acting = yield* RequestContext.restore(session?.as ?? {})
            return yield* read.run(payload).pipe(
              // Not being allowed is the tool's answer; a store that fails is a defect.
              Effect.catchTag("StoreError", Effect.die),
              // What a rule asks for is what the session was started as: `~as` requires it.
              Effect.provideContext(acting as Context.Context<R>)
            )
          }, Effect.provideContext(context))
        })) as unknown as ReadonlyArray<never>
      })
    }
  }
}
