/**
 * Which folders of Claude Code projects are found on a machine, and which places are named as not read. Every folder and
 * session here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it, layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"

import { claudePlaces, unnamedPlaces } from "../src/ThreadPlaces.task.ts"

const one = "00000001-0000-4000-8000-000000000000"
const two = "00000002-0000-4000-8000-000000000000"

describe("the places that nobody named", () => {
  it("are the folders of Codex and those two above a session's transcript, each with what is missing elsewhere", () => {
    const found = unnamedPlaces({
      files: [
        `/kept/b/-x/${one}.jsonl`,
        `/kept/a/-x/${one}.jsonl`,
        `/kept/a/-y/${one}.jsonl`,
        `/kept/a/-y/${two}.jsonl`,
        // Codex keeps a folder for each day.
        `/kept/codex/2031/01/02/rollout-2031-01-02T00-00-00-${one}.jsonl`,
        `/kept/codex/2031/01/03/rollout-2031-01-03T00-00-00-${two}.jsonl`,
        // No session has a name like these.
        "/kept/c/-x/notes.jsonl",
        `/kept/e/-x/${one}/subagents/agent-1.jsonl`,
        ""
      ],
      named: [],
      sessions: HashSet.make(one)
    })
    deepStrictEqual(found.places, [
      { place: "/kept/a", what: "2 sessions, 1 of them in no place that was read" },
      { place: "/kept/b", what: "1 sessions, 0 of them in no place that was read" },
      { place: "/kept/codex", what: "threads of Codex" }
    ])
    deepStrictEqual(A.sort(found.sessions, Str.Order), [one, two])
  })

  it("leave out what is under a named place, and not a folder whose name only begins like one", () => {
    const found = unnamedPlaces({
      files: [`/kept/projects/-a/${one}.jsonl`, `/kept/projects-old/-a/${one}.jsonl`],
      named: ["/kept/projects"],
      sessions: HashSet.empty()
    })
    deepStrictEqual(found.places, [
      { place: "/kept/projects-old", what: "1 sessions, 1 of them in no place that was read" }
    ])
  })
})

type Fails = Config.ConfigError | PlatformError.PlatformError | SourceUnreadable
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope

const makeHome = Effect.fnUntraced(function* (
  folders: ReadonlyArray<string>
): Effect.fn.Return<(...parts: ReadonlyArray<string>) => string, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const home = yield* Effect.flatMap(fs.makeTempDirectoryScoped(), (made) => fs.realPath(made))
  const at = (...parts: ReadonlyArray<string>) => path.join(home, ...parts)
  yield* Effect.forEach(folders, (folder) => fs.makeDirectory(at(folder), { recursive: true }), {
    discard: true,
    concurrency: 1
  })
  return at
})

const settings = (given: Readonly<Record<string, string>>) =>
  Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(given))

layer(NodeServices.layer)("the folders of projects on a machine", (it) => {
  it.effect(
    "are none where Claude Code never ran",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const at = yield* makeHome([])
      const found = yield* claudePlaces({ home: at(), listed: [] }).pipe(settings({}))
      deepStrictEqual(found, [])
    })
  )

  it.effect(
    "are those of each configuration folder, each account and the one the settings name, then the listed ones",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const at = yield* makeHome([
        ".claude/projects",
        ".claude-b/projects",
        ".claude-none",
        ".claudette/projects",
        ".t3/userdata/claude-usage/me/projects",
        "chosen/projects",
        "copies"
      ])
      yield* fs.writeFileString(at(".claude-settings"), "a file")
      yield* fs.symlink(at(".claude-settings"), at(".claude-settings-link"))
      yield* fs.symlink(at(".claude-b"), at(".claude-link"))
      yield* fs.symlink(at("copies"), at("copies-link"))
      // Two links to a disk that is not there.
      yield* fs.symlink("/nowhere/claude", at(".claude-c"))
      yield* fs.makeDirectory(at(".claude-d"))
      yield* fs.symlink("/nowhere/projects", at(".claude-d/projects"))
      const found = yield* claudePlaces({
        home: at(),
        listed: [at("copies-link"), at("gone"), at(".claude/projects")]
      }).pipe(settings({ CLAUDE_CONFIG_DIR: at("chosen") }))
      deepStrictEqual(
        found,
        A.map(
          [
            ".claude/projects",
            ".claude-b/projects",
            ".claude-c/projects",
            ".claude-d/projects",
            ".t3/userdata/claude-usage/me/projects",
            "chosen/projects",
            "copies",
            "gone"
          ],
          (folder) => at(folder)
        )
      )
    })
  )
})
