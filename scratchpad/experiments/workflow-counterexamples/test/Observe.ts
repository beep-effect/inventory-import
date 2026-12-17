/** A new catalogue, recipient and pair of gates for every replay. */
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"

import { InMemory } from "@alchemy.run/domain"

import { providedBy } from "@beep/layer-tests/ProvidedBy"
import { CatalogName } from "@beep/workflow/CatalogName"
import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
import { Transition, WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
import type { DefinitionNotFound, DefinitionRefused, RunNotFound, VersionTaken } from "@beep/workflow/WorkflowErrors"
import { WorkflowRunner } from "@beep/workflow/WorkflowRunner"
import type { WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"

import { Invariant } from "@inventory/kernel/Invariant"

import type { Observation, Reply, Schedule } from "./Schedules.ts"
import { decision, target } from "./Schedules.ts"

interface Site {
  readonly first: boolean
  readonly name: string
}
interface Delivery {
  readonly run: string
  readonly event: string
}
const publish = CatalogName.make("publish")
const notify = CatalogName.make("notify")
const definition = (events: ReadonlyArray<string>) => {
  const end = (event: string) => (event === "approve" ? "Approved" : "Denied")
  return WorkflowDefinition.make({
    id: "decision",
    version: 1,
    initial: "Draft",
    states: [
      WorkflowState.make({ name: "Draft", ending: false }),
      ...A.map(events, (event) => WorkflowState.make({ name: end(event), ending: true }))
    ],
    transitions: A.map(events, (event) =>
      Transition.make({
        from: "Draft",
        event,
        to: end(event),
        actions: event === "approve" ? [publish, notify] : [publish]
      })
    )
  })
}

const view = (snapshot: WorkflowSnapshot) =>
  (snapshot.definition.id === "decision" && snapshot.definition.version === 1 ? "" : "unpinned/") +
  snapshot.state +
  A.join(
    A.map(snapshot.steps, (step) => `/${step.from}>${step.event}>${step.to}`),
    ""
  )

export type ObservationError = DefinitionNotFound | DefinitionRefused | VersionTaken | RunNotFound | Cause.TimeoutError

export const observe = Effect.fnUntraced(function* ({
  engine,
  s
}: {
  readonly engine: boolean
  readonly s: Schedule
}): Effect.fn.Return<Observation, ObservationError> {
  const entered = yield* Deferred.make<void>()
  const release = yield* Deferred.make<void>()
  const trace: Array<string> = []
  const actions: Array<string> = []
  const messages: Array<string> = []
  const events = A.dedupe(A.map(s.calls, decision))
  let held = false
  let paused = false
  let injected = false
  const reserveFault = ({ first, name }: Site) => {
    const fail = first && !injected && name === s.fault
    if (fail) injected = true
    return fail
  }
  const pause = Effect.fnUntraced(function* ({ first, name }: Site): Effect.fn.Return<void> {
    if (!first || paused || name !== s.hold) return
    paused = true
    held = true
    yield* Deferred.succeed(entered, undefined)
    yield* Deferred.await(release)
  })
  const deliver = ({ run, event }: Delivery) => {
    const message = `${run}:${event}:${event === "approve" && s.provisional ? "provisional" : "final"}`
    messages.push(message)
    trace.push(`deliver:${message}`)
  }
  const isFirstEvent = ({ run, event }: Delivery) => run === "one" && event === decision(A.headNonEmpty(s.calls))
  const catalog = WorkflowCatalog.layerMemory({
    guards: [],
    events: A.map(events, (name) => ({ name, decode: (payload) => Effect.succeed(payload === "one" ? "one" : "two") })),
    actions: A.map([publish, notify], (name) => ({
      name,
      run: Effect.fnUntraced(function* (event): Effect.fn.Return<void> {
        const run = event.payload === "one" ? "one" : "two"
        const action = `${run}:${name}:${event.name}`
        actions.push(action)
        trace.push(`enter:${action}`)
        if (held && run === "one") trace.push("overlap")
        const first = isFirstEvent({ run, event: event.name })
        // Reserve the fault before waiting so a duplicate cannot steal it.
        const fail = reserveFault({ first, name })
        yield* pause({ first, name })
        if (fail) {
          trace.push(`fault:${action}`)
          return yield* Effect.die(Invariant.make({ message: `Injected workflow action failure at ${action}` }))
        }
        if (name === publish) deliver({ run, event: event.name })
        trace.push(`leave:${action}`)
      })
    }))
  })
  const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalog))
  const runner = engine ? WorkflowRunner.layerEngine.pipe(Layer.provide(InMemory)) : WorkflowRunner.layerMemory
  const layer = runner.pipe(Layer.provide(catalog), Layer.provideMerge(definitions))
  return yield* Effect.gen(function* () {
    const service = yield* WorkflowRunner
    const stored = yield* WorkflowDefinitions
    yield* stored.save(definition(events))
    const one = yield* service.start("decision", 1)
    const second = A.some(s.calls, (letter) => target(letter) === "two")
    const two = second ? yield* service.start("decision", 1) : one
    const send = Effect.fnUntraced(function* ({
      letter,
      index
    }: {
      readonly letter: string
      readonly index: number
    }): Effect.fn.Return<Reply> {
      const run = target(letter)
      const start = trace.push(`call:${index}:${letter}`)
      const exit = yield* service.send(run === "one" ? one : two, decision(letter), run).pipe(Effect.exit)
      const result = Exit.match(exit, {
        onFailure: () => "Failed",
        onSuccess: (value) =>
          `${value.kind}:${value.kind === "Refused" ? value.refusal.kind : A.join(value.actions, ",")}:${view(value.snapshot)}`
      })
      if (held && run === "one" && index !== 0) trace.push("overlap")
      const end = trace.push(`return:${index}:${result}`)
      return { start, end, letter, result }
    })
    const replies: Array<Reply> = []
    let read = "absent"
    let progress = true
    if (s.hold === "none") {
      for (const [i, letter] of s.calls.entries()) {
        const reply = yield* send({ letter, index: i })
        replies.push(reply)
      }
    } else {
      const first = yield* send({ letter: A.headNonEmpty(s.calls), index: 0 }).pipe(
        Effect.forkChild({ startImmediately: true })
      )
      const waiting: Array<Fiber.Fiber<Reply>> = []
      const probe = yield* Effect.gen(function* () {
        yield* Deferred.await(entered).pipe(Effect.timeout("2 seconds"))
        trace.push("read")
        const pending = yield* service.read(one).pipe(
          Effect.tap((snapshot) =>
            Effect.sync(() => {
              read = held ? view(snapshot) : `waited:${view(snapshot)}`
              trace.push(`read:${read}`)
            })
          ),
          Effect.forkChild({ startImmediately: true })
        )
        for (const [i, letter] of A.tailNonEmpty(s.calls).entries()) {
          const child = yield* send({ letter, index: i + 1 }).pipe(Effect.forkChild({ startImmediately: true }))
          waiting.push(child)
        }
        yield* Effect.yieldNow
        for (const [i, letter] of A.tailNonEmpty(s.calls).entries()) {
          if (target(letter) === "two") {
            yield* Fiber.join(A.getUnsafe(waiting, i)).pipe(
              Effect.timeoutOrElse({
                duration: "1 second",
                orElse: () =>
                  Effect.sync(() => {
                    trace.push(`pending:${i + 1}`)
                    progress = false
                  })
              })
            )
          }
        }
        return pending
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            held = false
            trace.push("release")
          }).pipe(Effect.andThen(Deferred.succeed(release, undefined)))
        )
      )
      const head = yield* Fiber.join(first)
      replies.push(head)
      for (const fiber of waiting) {
        const reply = yield* Fiber.join(fiber)
        replies.push(reply)
      }
      yield* Fiber.join(probe)
    }
    const primary = yield* service.read(one)
    const snapshots = [`one:${view(primary)}`]
    if (second) {
      const other = yield* service.read(two)
      snapshots.push(`two:${view(other)}`)
    }
    return { replies, stored: snapshots, actions, messages, trace, read, progress } satisfies Observation
  }).pipe(providedBy(layer))
})
