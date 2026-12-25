/**
 * Searches repository files for private home paths. The scratchpad also refuses private folders kept by tools.
 * Known synthetic and CI accounts are allowed only in the files that use them.
 *
 * **Details**
 *
 * It names the file and line, never what it found: CI's logs are public too. A real customer's name has no pattern;
 * no list of names exists to refuse, so that part rests on the person.
 *
 * "Every file git would commit" is git's answer to give, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { readGrepHits } from "../../GitAnswer.schema.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A home folder of a named person on Linux, macOS or Windows, or a folder kept outside the repository.
 *
 * @category constants
 */
export const privatePath =
  "(^|[^A-Za-z0-9_.-])(/home/[A-Za-z0-9_][A-Za-z0-9._-]*|/Users/[A-Za-z0-9_][A-Za-z0-9._-]*|[A-Za-z]:[\\\\/]Users[\\\\/][A-Za-z]|~/\\.claude\\b|\\.config/Claude\\b|side-session-notes|claude-tmp/)"

// Each exception names both the fixture file and its synthetic Linux account.
const fixtureAccounts: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
  "goals/redacted-audit/LEDGER.md": ["ada", "ben", "rows", "someone"],
  "goals/redacted-audit/PLAN.md": ["ada", "someone"],
  "goals/redacted-audit/census/critic.md": ["ada", "ben", "rows", "someone"],
  "goals/redacted-audit/census/tooling.md": ["ben", "runner", "someone"],
  "goals/redacted-audit/history/2026-12-03-step-1-ledger.md": ["ada", "runner", "someone"],
  "packages/foundation/modeling/agent-record-model/test/Records.test.ts": ["someone"],
  "packages/infra/test/LocalWorkerName.test.ts": ["ada"],
  "packages/tooling/tool/agent-record/src/Agents.command.ts": ["me"],
  "packages/tooling/tool/agent-record/src/Owners.command.ts": ["me"],
  "packages/tooling/tool/agent-record/src/Transfer.command.ts": ["me"],
  "packages/tooling/tool/agent-record/test/ClaudeThreads.test.ts": ["x"],
  "packages/tooling/tool/agent-record/test/Redaction.test.ts": ["canary", "someone"],
  "packages/tooling/tool/agent-record/test/Threads.test.ts": ["x"],
  "packages/tooling/tool/agent-record/test/WrittenPaths.test.ts": ["x"],
  "packages/tooling/tool/cli/test/Hook.test.ts": ["someone"],
  "packages/tooling/tool/cli/test/HookCommand.test.ts": ["someone"],
  "packages/tooling/tool/cli/test/Infra.test.ts": ["ben"],
  "packages/tooling/tool/cli/test/PushHook.test.ts": ["someone"]
}

const permitted = (record: string): boolean => {
  const hit = /^(.+?):[0-9]+:(.*)$/.exec(record)
  if (hit === null) return false
  const [, file, match] = hit
  if (file === undefined || match === undefined || Str.startsWith(file, scratchpadFolder + "/")) return false
  return permittedMatch({ file, match })
}

/** Whether a matched line names only a home folder its file may: a fixture's own account, never a Users folder. */
const permittedMatch = ({ file, match }: { readonly file: string; readonly match: string }): boolean => {
  const account = /(?:^|[^A-Za-z0-9_.-])\/home\/([A-Za-z0-9._-]+)/.exec(match)?.[1]
  if (account !== undefined) return A.contains(fixtureAccounts[file] ?? [], account)
  return !/(?:\/Users\/|[A-Za-z]:[\\/]Users[\\/])/.test(match)
}

/**
 * No private home path in the repository or private folder in the scratchpad, or a refusal and each place one is
 *
 * **Details**
 *
 * What `laws private-paths` finds: nothing, or a refusal and each place one is. Never what was found.
 *
 * @see {@link PrivatePathsFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Refused.Encoded`
 * @category models
 */
export const PrivatePathsFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: { place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })) }
}).pipe(
  $I.annotate("PrivatePathsFinding", {
    description:
      "No private home path in the repository or private folder in the scratchpad, or a refusal and each place one is"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    privatePathsSentence: schema.match({
      Clean: () =>
        out("private-paths:check OK  no private home path in the repository or private folder in the scratchpad"),
      Refused: () =>
        err(
          "private-paths:check FAIL  a private home path is named in the repository or a private folder in the scratchpad: write a path from the repository's root, or a placeholder, at:"
        ),
      At: ({ place }) => err(place)
    })
  }))
)

export type PrivatePathsFinding = typeof PrivatePathsFinding.Type

export declare namespace PrivatePathsFinding {
  /**
   * Narrows `PrivatePathsFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<PrivatePathsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `PrivatePathsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `PrivatePathsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `PrivatePathsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<PrivatePathsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `PrivatePathsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `PrivatePathsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `PrivatePathsFinding` to records whose `_tag` is `"At"`. Read the decoded payload from `place`.
   *
   * @category models
   */
  export type At = Extract<PrivatePathsFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `PrivatePathsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `PrivatePathsFinding` in its serialized form, with `place`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
    }
  }
  /**
   * The encoded form accepted by the `PrivatePathsFinding` schema.
   *
   * @see {@link PrivatePathsFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | At.Encoded
}

/**
 * Searches every text file git would commit.
 *
 * @category programs
 */
export const privatePaths = Effect.fn("PrivatePaths.privatePaths")(function* (): Effect.fn.Return<
  ReadonlyArray<PrivatePathsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["grep", "--untracked", "-I", "-n", "-o", "-E", privatePath, "--"])
  // git grep answers 1 when nothing matched; anything above is git failing, which is no answer.
  if (answer.code > 1) {
    return yield* RepoError.make({
      path: "git grep",
      message: "git could not search the repository for private paths"
    })
  }
  const hits = yield* readGrepHits(
    A.join(
      A.filter(Str.split(answer.stdout, "\n"), (record) => !permitted(record)),
      "\n"
    )
  )
  const found = A.dedupe(A.map(hits, ({ file, line }) => `${file}:${line}`))
  return A.isArrayNonEmpty(found)
    ? A.prepend<PrivatePathsFinding, PrivatePathsFinding>(
        A.map(found, (place) => PrivatePathsFinding.cases.At.make({ place })),
        PrivatePathsFinding.cases.Refused.make({})
      )
    : A.of<PrivatePathsFinding>(PrivatePathsFinding.cases.Clean.make({}))
})
