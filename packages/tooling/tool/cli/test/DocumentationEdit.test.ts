/**
 * Document edits use file positions even after a stream separator or a Markdown
 * opener. An incomplete read must never become a syntax error.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { documentationEdit } from "../src/commands/Hook/DocumentationEdit.task.ts"
import { inTree } from "./support/tree.ts"

const edit = Effect.fn("DocumentationEdit.test.edit")(function* (
  file: string
): Effect.fn.Return<Effect.Success<ReturnType<typeof documentationEdit>>, never, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  return yield* documentationEdit(repo.join(repo.root, file))
})

describe("documentationEdit", () => {
  it.effect(
    "locates duplicate keys in later YAML documents and in Markdown headers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const yaml = yield* inTree({ "jobs.yml": "a: 1\n---\nb: 2\nb: 3\n" }, edit("jobs.yml"))
      const markdown = yield* inTree({ "page.mdx": "---\r\na: 1\r\na: 2\r\n---\r\n<App />" }, edit("page.mdx"))
      const conflict = yield* inTree({ "merge.md": "# Title\n<<<<<<< HEAD\n" }, edit("merge.md"))
      const marker = yield* Effect.fromResult(conflict).pipe(Effect.orDie)
      expect(O.getOrUndefined(marker)).toContain("merge.md:2:1: Resolve")
      const yamlProblem = yield* Effect.fromResult(yaml).pipe(Effect.orDie)
      const markdownProblem = yield* Effect.fromResult(markdown).pipe(Effect.orDie)
      expect(O.getOrUndefined(yamlProblem)).toContain("jobs.yml:4:1: Fix the YAML")
      expect(O.getOrUndefined(markdownProblem)).toContain("page.mdx:3:1: Fix the YAML")
    })
  )

  it.effect(
    "leaves examples and custom tags alone and identifies templates",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = {
        "notes.md": "---\n# Introduction\n\n~~~yaml\nbroken: [\n~~~\n",
        "page.mdx": "---\ntitle: Page\n---\n<App data={{ a: 1 }} />",
        "jobs.yaml": "step: !reference [.build, script]\n---\nstep: run\n",
        "chart.yml": "{{- if .Values.enabled }}\nname: test\n{{- end }}\n",
        "fence.md": "~~~\n<<<<<<< HEAD\n~~~\n"
      }
      for (const file of ["notes.md", "page.mdx", "jobs.yaml", "fence.md"]) {
        const checked = yield* inTree(files, edit(file))
        assertSuccess(checked, O.none())
      }
      const template = yield* inTree(files, edit("chart.yml"))
      assertFailure(template, "Template")
    })
  )

  it.effect(
    "skips an oversized file even when its prefix contains a duplicate key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const large = `a: 1\na: 2\n# ${Str.repeat(256 * 1024)("x")}`
      const result = yield* inTree({ "large.yaml": large }, edit("large.yaml"))
      assertFailure(result, "TooLarge")
    })
  )
})
