// Prints the plan for the checkout it is in: `bun scratchpad/experiments/pattern-keys/show.ts`. Writes nothing.
import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Str from "effect/String"
import { readPlans } from "./read.ts"

const program = Effect.fnUntraced(function* () {
  const path = yield* Path.Path
  const root = yield* path.fromFileUrl(new URL("../../../", import.meta.url))
  const { plans, readings } = yield* readPlans(root)
  yield* Effect.forEach(
    plans,
    Effect.fnUntraced(function* (one) {
      const named = A.filter(readings, (reading) => reading.name === one.name)
      const imports = A.filter(named, (reading) => R.has(one.renames, `${one.name}/${Str.slice(2)(reading.key)}`))
      const files = A.dedupe(A.map(imports, (reading) => reading.file))
      yield* Console.log(`${one.name}
  keys: ${R.size(one.renames) + R.size(one.kept)} hand-written, ${R.size(one.exports)} after
  imports by an export key: ${A.length(imports)} in ${A.length(files)} files
  strings shaped like an import that name no key (a service's key), left alone: ${A.length(named) - A.length(imports)}
  open (${A.length(one.open)}): ${A.join(one.open, ", ")}
  closed (${A.length(one.closed)}): ${A.join(one.closed, ", ")}
  kept as written: ${A.join(R.keys(one.kept), ", ")}
  newly open (${A.length(one.newlyOpen)}):${A.join(A.map(one.newlyOpen, (file) => `\n    ${file}`), "")}
  newly closed (${A.length(one.newlyClosed)}):${A.join(A.map(one.newlyClosed, (file) => `\n    ${file}`), "")}`)
    }),
    { concurrency: 1 }
  )
})

void Effect.runPromise(program().pipe(Effect.provide(NodeServices.layer)))
