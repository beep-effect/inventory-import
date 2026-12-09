/**
 * Walk a target's routes and shoot each component, variant and state its component rules name, each screenshot a raw
 * file in the run's folder outside the repository.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { ComponentPage } from "./ComponentPage.service.ts"
import { chooseElements, deniedRoute, hoverUnseen, readFibers, readableName } from "./Components.rules.ts"
import type { FoundElement } from "./Components.schema.ts"
import {
  ComponentEntry,
  ComponentShot,
  ComponentState,
  ComponentsError,
  ComponentsReport,
  MissedShot,
  SkippedRoute
} from "./Components.schema.ts"
import type { Target } from "./Target.schema.ts"

/** What one route, or one rule on it, gave. */
interface Walked {
  readonly skipped: ReadonlyArray<SkippedRoute>
  readonly found: ReadonlyArray<FoundElement>
  readonly entries: ReadonlyArray<ComponentEntry>
  readonly missed: ReadonlyArray<MissedShot>
}

/** What one state of one element gave: its entry, or why it was missed. */
interface StateShot {
  readonly entry: O.Option<ComponentEntry>
  readonly missed: O.Option<MissedShot>
}

const unseenHover =
  "The screenshot did not show the hover the styles read; keep the system pointer off a visible browser's window"

// A hovered shot whose bytes are the rest shot's, while its styles changed, is listed as missed, not as an entry.
const seenHovers = (shots: ReadonlyArray<StateShot>): ReadonlyArray<StateShot> => {
  const rest = A.findFirst(A.getSomes(A.map(shots, ({ entry }) => entry)), (entry) =>
    ComponentState.is.Rest(entry.state)
  )
  return A.map(shots, (shot) =>
    shot.entry.pipe(
      O.filter(
        (entry) => ComponentState.is.Hover(entry.state) && O.exists(rest, (atRest) => hoverUnseen(entry, atRest))
      ),
      O.match({
        onNone: () => shot,
        onSome: ({ component, variant, state, route }) => ({
          entry: O.none(),
          missed: O.some(MissedShot.make({ component, variant, state, route, reason: unseenHover }))
        })
      })
    )
  )
}

const statesOf = (element: FoundElement): ReadonlyArray<ComponentState> =>
  element.focusable ? ["Rest", "Hover", "Focus"] : ["Rest", "Hover"]

/**
 * Shoot every component, variant and state on the given routes
 *
 * **Details**
 *
 * A route the target keeps off film is skipped with its reason. On each other route, each rule's matches are read,
 * the first on screen of each component and variant is chosen, and it is shot at rest, with the pointer over it and,
 * when it takes focus, focused. A state that cannot be shot is listed as missed and the walk goes on. Each screenshot
 * is written once, never overwritten, to the shots folder, and its entry holds its path and SHA-256 digest.
 *
 * @category programs
 */
export const readComponents = Effect.fn("Map.readComponents")(function* (input: {
  readonly target: Target
  readonly routes: ReadonlyArray<string>
  readonly shots: string
}): Effect.fn.Return<ComponentsReport, ComponentsError, ComponentPage | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const page = yield* ComponentPage
  const unwritable = () => ComponentsError.make({ message: "A screenshot could not be written to the shots folder" })
  yield* fs.makeDirectory(input.shots, { recursive: true, mode: 0o700 }).pipe(Effect.mapError(unwritable))
  const counter = yield* Ref.make(0)
  const save = Effect.fnUntraced(function* (png: Uint8Array): Effect.fn.Return<ComponentShot, ComponentsError> {
    const n = yield* Ref.updateAndGet(counter, Num.increment)
    const file = paths.join(input.shots, `shot-${Str.padStart(4, "0")(String(n))}.png`)
    yield* fs.writeFile(file, png, { flag: "wx", mode: 0o600 }).pipe(Effect.mapError(unwritable))
    return ComponentShot.make({ path: file, sha256: bytesToHex(sha256(png)) })
  })
  const walked = yield* Effect.forEach(
    input.routes,
    Effect.fnUntraced(function* (route): Effect.fn.Return<Walked, ComponentsError, ComponentPage> {
      const denied = deniedRoute(route, input.target)
      if (O.isSome(denied))
        return { skipped: [SkippedRoute.make({ route, reason: denied.value })], found: [], entries: [], missed: [] }
      yield* page.visit(route)
      const perRule = yield* Effect.forEach(
        input.target.components,
        Effect.fnUntraced(function* (rule): Effect.fn.Return<Walked, ComponentsError, ComponentPage> {
          const found = yield* page.find(rule.pattern)
          const shot = yield* Effect.forEach(
            chooseElements(found, rule),
            ({ element, component, variant }) =>
              Effect.forEach(
                statesOf(element),
                (state) =>
                  page.shoot({ pattern: rule.pattern, index: element.index, state }).pipe(
                    Effect.flatMap(({ styles, png }) =>
                      Effect.map(save(png), (file) =>
                        O.some(
                          ComponentEntry.make({
                            component,
                            rule: rule.pattern,
                            variant,
                            state,
                            route,
                            fiber: O.filter(element.fiber, readableName),
                            styles,
                            shot: file
                          })
                        )
                      )
                    ),
                    Effect.map((entry) => ({ entry, missed: O.none<MissedShot>() })),
                    Effect.catch((error) =>
                      Effect.succeed({
                        entry: O.none<ComponentEntry>(),
                        missed: O.some(MissedShot.make({ component, variant, state, route, reason: error.message }))
                      })
                    )
                  ),
                { concurrency: 1 }
              ).pipe(Effect.map(seenHovers)),
            { concurrency: 1 }
          )
          const results = A.flatten(shot)
          return {
            skipped: [],
            found,
            entries: A.getSomes(A.map(results, ({ entry }) => entry)),
            missed: A.getSomes(A.map(results, ({ missed }) => missed))
          }
        }),
        { concurrency: 1 }
      )
      return {
        skipped: [],
        found: A.flatMap(perRule, ({ found }) => found),
        entries: A.flatMap(perRule, ({ entries }) => entries),
        missed: A.flatMap(perRule, ({ missed }) => missed)
      }
    }),
    { concurrency: 1 }
  )
  return ComponentsReport.make({
    target: input.target.id,
    routes: input.routes,
    skipped: A.flatMap(walked, ({ skipped }) => skipped),
    entries: A.flatMap(walked, ({ entries }) => entries),
    missed: A.flatMap(walked, ({ missed }) => missed),
    fibers: readFibers(A.flatMap(walked, ({ found }) => found))
  })
})
