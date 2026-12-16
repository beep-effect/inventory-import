/**
 * Exercise the Oxlint rule against the two former client waits and lookalikes that must stay legal.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Str from "effect/String"

import { RuleTester } from "oxlint/plugins-dev"

import plugin from "../src/commands/Laws/internal/atomWaits.ts"

const imports = `
import * as Effect from "effect/Effect"
import * as Registry from "effect/reactivity/AtomRegistry"
`
const wait = `${imports}
const known = (registry: Registry.AtomRegistry) =>
  Effect.callback<void>((resume) => {
    if (!registry.get(asked)) return resume(Effect.void)
    const stop = registry.subscribe(asked, (pending) => {
      if (pending) return
      stop()
      resume(Effect.void)
    })
    return Effect.sync(stop)
  })
`
const rule = plugin.rules["no-manual-atom-wait"]
assertDefined(rule)
RuleTester.describe = describe
RuleTester.it = it
const tester = new RuleTester()
const filename = "Wait.ts"
tester.run("no-manual-atom-wait", rule, {
  invalid: [
    {
      filename,
      code: Str.replace(
        wait,
        "const known = (registry: Registry.AtomRegistry) =>",
        "const registry = Registry.make(); const known ="
      ),
      errors: 1
    },
    {
      filename,
      code:
        Str.replace(
          wait,
          "const known = (registry: Registry.AtomRegistry) =>",
          "function* known() { const registry = yield* Registry.AtomRegistry; return"
        ) + "}",
      errors: 1
    },
    { filename, code: wait, errors: [{ message: /AtomRegistry.getResult/, line: 8 }] },
    {
      filename,
      code: `${imports}
const back = ({ registry: r }: { readonly registry: Registry.AtomRegistry }) =>
  Effect.callback((finish) => {
    const cancel = r.subscribe(member, value => {
      if (matches(value)) { cancel(); finish(Effect.void) }
    })
    return Effect.sync(cancel)
  })`,
      errors: 1
    },
    {
      filename,
      code: `${imports}
function refresh(r: Registry.AtomRegistry) {
  return Effect.callback<void>(resume => {
    let answered = false
    let stop: (() => void) | undefined
    stop = r.subscribe(read, result => {
      if (result.waiting || answered) return
      answered = true
      stop?.()
      resume(Effect.void)
    }, { immediate: true })
    if (answered) stop()
    return Effect.sync(() => stop?.())
  })
}`,
      errors: 1
    }
  ],
  valid: [
    { filename, code: Str.replace(wait, "const stop =", "queueMicrotask(() => resume(Effect.void)); const stop =") },
    { filename, code: `${imports}const observed = (r: Registry.AtomRegistry) => r.subscribe(read, render)` },
    { filename, code: `${imports}const answer = registry => Registry.getResult(registry, read)` },
    { filename, code: `${imports}const stream = registry => Registry.toStream(registry, read).pipe(Stream.runHead)` },
    { filename, code: Str.replace(wait, "effect/Effect", "other/effect") },
    { filename, code: Str.replace(wait, "effect/reactivity/AtomRegistry", "other/registry") },
    { filename, code: Str.replace(wait, "Registry.AtomRegistry", "EventBus") },
    { filename, code: Str.replace(wait, "(pending)", "(pending, resume)") },
    { filename, code: Str.replace(wait, "stop()", "const stop = another; stop()") },
    { filename, code: Str.replace(wait, "Effect.sync(stop)", "Effect.sync(unsubscribeElsewhere)") },
    { filename, code: Str.replace(wait, "stop()", "record(pending)") },
    { filename, code: Str.replace(wait, "stop()", "if (failed) return resume(Effect.fail(reason)); stop()") },
    { filename, code: Str.replace(wait, "stop()", "stop(); if (done) return resume(Effect.void)") },
    { filename, code: Str.replace(wait, "const stop =", "const timer = schedule(resume); const stop =") },
    { filename, code: Str.replace(wait, "const known = (", "const known = (Effect: Other, ") },
    { filename, code: Str.replace(wait, "resume(Effect.void)\n    })", "resume(Effect.fail(reason))\n    })") },
    { filename, code: Str.replace(wait, "Effect.sync(stop)", "Effect.sync(() => { stop(); releaseLock() })") }
  ]
})
