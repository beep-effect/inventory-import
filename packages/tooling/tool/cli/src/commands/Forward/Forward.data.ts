/**
 * The CLIs `beep` forwards to, each where it lives (`Forward.schema.ts`). The paths are the ones each package's own
 * `package.json` lines run from; `@beep/repo-cli` imports neither CLI, it starts them.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { Forwarded } from "./Forward.schema.ts"
import { ForwardTarget } from "./Forward.schema.ts"

/**
 * Each forwarded CLI's folder, entry and the line `beep --help` gives its group.
 *
 * @category constants
 */
export const forwardTargets: R.ReadonlyRecord<Forwarded, ForwardTarget> = {
  agents: ForwardTarget.make({
    folder: "packages/tooling/tool/agent-record",
    entry: "src/bin.main.ts",
    description:
      "The coding-agent record's own CLI (packages/tooling/tool/agent-record): capture of the enrolled repositories' sessions into a local outbox; every word after `agents` is handed to it"
  }),
  app: ForwardTarget.make({
    folder: "apps/inventory",
    entry: "cli/src/bin.main.ts",
    description:
      "The app's own CLI (apps/inventory/cli): its database, dev server, build, telemetry and journeys; every word after `app` is handed to it"
  }),
  knowledge: ForwardTarget.make({
    folder: "packages/knowledge/host",
    entry: "src/bin.main.ts",
    description:
      "The knowledge CLI (packages/knowledge/host): propose a goal step's state and read what is published, with the grant in KNOWLEDGE_TOKEN; every word after `knowledge` is handed to it"
  }),
  map: ForwardTarget.make({
    folder: "packages/tooling/tool/app-map",
    entry: "src/bin.main.ts",
    description: "Scrub captured app traffic using a target file"
  }),
  ontology: ForwardTarget.make({
    folder: "packages/ontology",
    entry: "src/bin.main.ts",
    description:
      "The ontology's own CLI (packages/ontology): writing and reasoning over the vocabulary; every word after `ontology` is handed to it"
  })
}
