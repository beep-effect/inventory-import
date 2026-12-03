/**
 * Bundle the same ingest entry point used by the deployed Worker.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { build } from "esbuild"

/** The ingest module, ready for a local isolate. */
export const workerScript = Effect.promise(() =>
  build({
    entryPoints: [
      fileURLToPath(new URL("../../../../../drivers/agent-record-ingest/src/internal/worker.ts", import.meta.url))
    ],
    write: false,
    format: "esm",
    platform: "browser",
    bundle: true
  })
).pipe(
  Effect.map((bundle) =>
    A.join(
      A.map(bundle.outputFiles, (file) => file.text),
      "\n"
    )
  )
)
