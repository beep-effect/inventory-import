import { stdout } from "node:process"

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { ObservationError } from "./Observe.ts"
import { observe } from "./Observe.ts"
import type { Example, Schedule } from "./Schedules.ts"
import { byKey, findings, key, schedules, smaller, target } from "./Schedules.ts"

const report = (line: string) =>
  Effect.sync(() => {
    stdout.write(line + "\n")
  })
const evidence = ({ s, o }: Example) =>
  `${key(s)} [${A.join(findings({ s, o }), ",")}] ${A.join(o.trace, " ")} stored=${A.join(o.stored, ",")}`

const shrink = Effect.fnUntraced(function* ({
  engine,
  seed,
  rule
}: {
  readonly engine: boolean
  readonly seed: Schedule
  readonly rule: string
}): Effect.fn.Return<{ readonly current: Schedule; readonly attempts: number }, ObservationError> {
  let current = seed
  let attempts = 0
  for (;;) {
    let changed = false
    for (const s of smaller(current)) {
      attempts++
      const o = yield* observe({ engine, s })
      if (A.contains(findings({ s, o }), rule)) {
        current = s
        changed = true
        break
      }
    }
    if (!changed) return { current, attempts }
  }
})

interface Hit {
  readonly rule: string
  readonly seed: Schedule
  readonly firstMs: number
  readonly count: number
}

interface Tally extends Example {
  readonly hits: ReadonlyArray<Hit>
  readonly start: number
}

const tally = Effect.fnUntraced(function* ({ hits, start, s, o }: Tally): Effect.fn.Return<ReadonlyArray<Hit>> {
  let updated = hits
  for (const rule of findings({ s, o })) {
    const now = yield* Clock.currentTimeMillis
    updated = O.match(
      A.findFirstIndex(updated, (h) => h.rule === rule),
      {
        onNone: () => A.append(updated, { rule, seed: s, firstMs: now - start, count: 1 }),
        onSome: (index) => A.map(updated, (hit, i) => (i === index ? { ...hit, count: hit.count + 1 } : hit))
      }
    )
  }
  return updated
})

const checksProgress = (s: Schedule) => s.hold !== "none" && A.some(s.calls, (c) => target(c) === "two")

const runnerVerdict = (hits: ReadonlyArray<Hit>) => {
  if (A.some(hits, (h) => A.contains(["two-winners", "no-serial-order", "concurrent-admission"], h.rule)))
    return "violation"
  return A.some(hits, (h) => h.rule === "progress-inconclusive") ? "inconclusive" : "consistent"
}

const search = Effect.fnUntraced(function* (engine: boolean): Effect.fn.Return<void, ObservationError> {
  let hits: ReadonlyArray<Hit> = []
  const start = yield* Clock.currentTimeMillis
  let total = 0
  let independent = 0
  let progressed = 0
  for (const batch of A.chunksOf(A.fromIterable(schedules()), 12)) {
    const observations = yield* Effect.forEach(batch, (s) => observe({ engine, s }), { concurrency: 12 })
    for (const [i, s] of batch.entries()) {
      const o = A.getUnsafe(observations, i)
      total++
      if (checksProgress(s)) {
        independent++
        progressed += Number(o.progress)
      }
      hits = yield* tally({ hits, start, s, o })
    }
  }
  const end = yield* Clock.currentTimeMillis
  const verdict = runnerVerdict(hits)
  yield* report(
    `${engine ? "engine" : "memory"} runner=${verdict} cases=${total} searchMs=${end - start} progress=${progressed}/${independent}`
  )
  for (const hit of hits) {
    const [elapsed, { current, attempts }] = yield* Effect.timed(shrink({ engine, seed: hit.seed, rule: hit.rule }))
    const [replay, o] = yield* Effect.timed(observe({ engine, s: current }))
    yield* report(
      `${hit.rule} count=${hit.count} seed=${key(hit.seed)} firstMs=${hit.firstMs} attempts=${attempts} shrinkMs=${Duration.toMillis(elapsed)} replayMs=${Duration.toMillis(replay)} reproduced=${A.contains(findings({ s: current, o }), hit.rule)} ${evidence({ s: current, o })}`
    )
  }
})

const examples = [
  "AD-notify-none-final",
  "AAD-publish-none-final",
  "Aa-notify-none-final",
  "AD-publish-publish-final",
  "AD-notify-notify-final",
  "AD-none-notify-final",
  "AD-none-notify-provisional"
]

const checkExample = ({ s, o }: Example) => {
  const conflict = s.fault === "notify" && !s.provisional
  expect(
    A.filter(findings({ s, o }), (rule) => rule !== "read-during-action" && rule !== "read-after-release")
  ).toEqual(conflict ? ["conflicting-finals"] : [])
  if (s.fault === "notify") {
    expect(o.messages).toEqual([s.provisional ? "one:approve:provisional" : "one:approve:final", "one:deny:final"])
    expect(o.stored).toEqual(["one:Denied/Draft>deny>Denied"])
  }
}

const selectedExamples = (mode: string) => (mode === "test" || mode === "report" ? examples : [mode])

for (const engine of [false, true]) {
  it.live(
    `${engine ? "engine" : "memory"} checks callers, history and recipient`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ObservationError | Config.ConfigError> {
      const mode = yield* Config.String("WORKFLOW_TRIAL").pipe(Config.withDefault("test"))
      if (mode === "search") return yield* search(engine)
      for (const id of selectedExamples(mode)) {
        const s = byKey(id)
        const [elapsed, o] = yield* Effect.timed(observe({ engine, s }))
        if (mode !== "test") {
          yield* report(`${engine ? "engine" : "memory"} replayMs=${Duration.toMillis(elapsed)} ${evidence({ s, o })}`)
          continue
        }
        checkExample({ s, o })
      }
    }),
    120000
  )
}

it("allows either overlapping waiter to win after a fault and rejects a winner that started too late", () => {
  const s = byKey("AAD-publish-publish-final")
  const failed = { letter: "A", start: 1, end: 5, result: "Failed" }
  const loser = { letter: "A", start: 2, end: 7, result: "Refused:AlreadyFinished:Denied/Draft>deny>Denied" }
  const winner = { letter: "D", start: 3, end: 6, result: "Finished:publish:Denied/Draft>deny>Denied" }
  const o = {
    replies: [failed, loser, winner],
    stored: ["one:Denied/Draft>deny>Denied"],
    actions: ["one:publish:approve", "one:publish:deny"],
    messages: ["one:deny:final"],
    trace: [],
    read: "waited:Denied/Draft>deny>Denied",
    progress: true
  }
  expect(findings({ s, o })).toEqual(["read-after-release"])
  expect(findings({ s, o: { ...o, replies: [failed, loser, { ...winner, start: 8, end: 9 }] } })).toContain(
    "no-serial-order"
  )
  expect(findings({ s, o: { ...o, messages: [] } })).toContain("no-serial-order")
  expect(findings({ s, o: { ...o, stored: ["one:Draft"] } })).toContain("no-serial-order")
})
