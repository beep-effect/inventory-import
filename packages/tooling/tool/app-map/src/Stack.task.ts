/**
 * Read a target app's stack from one saved capture and its saved bundles, with one DNS query per apex host.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"

import {
  apexes,
  classifyHosts,
  decodeKeys,
  fingerprint,
  mergeFindings,
  readBundle,
  readCapture,
  readDns,
  scanLibraries,
  scanMarkers
} from "./Stack.rules.ts"
import { SavedCapture, StackError, StackReport } from "./Stack.schema.ts"
import { StackDns } from "./StackDns.service.ts"
import { bundleMarkers } from "./StackMarkers.data.ts"
import { StackSources } from "./StackSources.service.ts"
import type { Target } from "./Target.schema.ts"

const bundleFile = /\.[mc]?js$/
const hostList = "third-party-web@0.30.0"

/**
 * Read the stack of a target app
 *
 * **Details**
 *
 * Reads the saved capture and every `.js`, `.mjs` and `.cjs` file under the bundles folder, the two pinned rule
 * sets with this package's framework markers, and the TXT records of each apex of the target's hosts, one query
 * each. It sends nothing to the target.
 *
 * @category programs
 */
export const readStack = Effect.fn("Map.readStack")(function* (input: {
  readonly target: Target
  readonly capture: string
  readonly bundles: O.Option<string>
}): Effect.fn.Return<StackReport, StackError, StackSources | StackDns | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const unreadable = (what: string) => () => StackError.make({ message: `Could not read ${what}` })
  const capture = yield* fs
    .readFileString(input.capture)
    .pipe(
      Effect.flatMap(SavedCapture.FromJson.decodeEffect),
      Effect.mapError(unreadable("the saved capture as an HTTP archive"))
    )
  const bundleNames = yield* O.match(input.bundles, {
    onNone: () => Effect.succeed<ReadonlyArray<string>>([]),
    onSome: (folder) =>
      fs.readDirectory(folder, { recursive: true }).pipe(
        Effect.mapBoth({
          onSuccess: (names) =>
            A.map(
              A.filter(names, (name) => bundleFile.test(name)),
              (name) => paths.join(folder, name)
            ),
          onFailure: unreadable("the bundles folder")
        })
      )
  })
  const bundles = yield* Effect.forEach(
    A.sort(bundleNames, Order.String),
    (file) =>
      fs.readFileString(file).pipe(
        Effect.mapBoth({
          onSuccess: (value) => readBundle({ file, value }),
          onFailure: unreadable(`the bundle ${file}`)
        })
      ),
    { concurrency: 1 }
  )
  const sources = yield* StackSources
  const rules = yield* sources.technologies
  const signatures = yield* sources.signatures
  const dns = yield* StackDns
  const asked = yield* Effect.forEach(
    apexes(input.target.hosts),
    (apex) => Effect.map(dns.txt(apex), (answers) => ({ apex, answers })),
    { concurrency: 1 }
  )
  const saved = readCapture({ file: input.capture, capture })
  const observations = [
    ...saved.observations,
    ...A.flatMap(bundles, (bundle) => bundle.observations),
    ...A.flatMap(asked, readDns)
  ]
  const texts = [...saved.texts, ...A.flatMap(bundles, (bundle) => bundle.texts)]
  return StackReport.make({
    target: input.target.id,
    capture: input.capture,
    rules: StackSources.rulesAddress,
    signatures: StackSources.signaturesAddress,
    dns: asked,
    findings: mergeFindings([
      ...fingerprint({ rules, observations }),
      ...classifyHosts({ file: input.capture, capture, ownHosts: input.target.hosts, hostList }),
      ...scanLibraries({ signatures, source: "jsrepository-v5.json", texts }),
      ...decodeKeys(texts),
      ...scanMarkers({ markers: bundleMarkers, texts })
    ])
  })
})
