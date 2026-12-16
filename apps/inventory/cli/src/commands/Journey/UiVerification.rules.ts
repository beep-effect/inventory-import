/**
 * Paired expectations independent of the rendered controls. Each comparison must detect its own fault.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

const refusal =
  'The person said no to "Takes back this import: removes the items it created and puts back the ones it changed".'

const checks = [
  { name: "Name", fault: "label", clean: "Next item", broken: "unnamed button" },
  { name: "Tab", fault: "skip", clean: "button#next", broken: "button Take back this import" },
  { name: "Refusal", fault: "marker", clean: `refused: ${refusal} calls=0`, broken: "success calls=1" },
  { name: "Geometry", fault: "clip", clean: "center hit", broken: "center miss" }
] as const

/**
 * One fresh page and the observation it must produce.
 *
 * @category models
 */
export type Trial = {
  readonly name: (typeof checks)[number]["name"]
  readonly fault: string
  readonly expected: string
}

/**
 * Run even the restored examples after a failure. Only geometry can lack evidence without blocking merge.
 *
 * @category programs
 */
export const compareControls = (
  observe: (trial: Trial) => Effect.Effect<{ readonly value: string; readonly detail: string }, string>
) =>
  Effect.forEach(
    checks,
    (check) =>
      Effect.forEach(
        ["clean", check.fault, "restored"],
        (fault) => {
          const trial = { name: check.name, fault, expected: fault === check.fault ? check.broken : check.clean }
          return observe(trial).pipe(
            Effect.match({
              onFailure: (reason) => ({ verdict: "MISSING", observed: reason }),
              onSuccess: ({ value, detail }) => ({
                verdict: value === trial.expected ? "PASS" : "FAIL",
                observed: value + detail
              })
            }),
            Effect.timed,
            Effect.map(([duration, result]) => ({ ...trial, ...result, duration, required: check.name !== "Geometry" }))
          )
        },
        { concurrency: 1 }
      ),
    { concurrency: 1 }
  ).pipe(
    Effect.map(A.flatten),
    Effect.map((rows) => ({
      rows,
      required: A.every(rows, (row) => !row.required || row.verdict === "PASS"),
      advisory: A.every(rows, (row) => row.required || row.verdict === "PASS")
    }))
  )
