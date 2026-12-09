/**
 * The SSH keepalive `conflicts install` sets for a push: the step for each reading of git's SSH command, and the
 * install itself in a clone made here, with no SSH command, with the keepalive's own, with another, with another in a
 * file the clone's configuration includes, and outside a clone; and a git that cannot read or write the value, which is
 * a sentence on standard error and not a failed install.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import type { Line } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { driverCommand } from "../src/commands/Conflicts/Driver.data.ts"
import { installDriver, runInstall } from "../src/commands/Conflicts/Driver.task.ts"
import { KeepaliveStep, keepaliveStepOf } from "../src/commands/Conflicts/Keepalive.schema.ts"
import { inTree, printed, repoRunLayer } from "./support/tree.ts"

const keepalive = "ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=6"
const other = "ssh -o BatchMode=yes"

const lines = (found: ReadonlyArray<Line>) => printed(render((line: Line) => line)(found))

/** The clone's own SSH command, as `git config --local --get` reads it (no included file): none when it has none. */
const sshCommand = Effect.fn("sshCommand")(function* (): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const read = yield* repo.run("git", ["config", "--local", "--get", "core.sshCommand"])
  return read.code === 0 ? O.some(Str.trim(read.stdout)) : O.none()
})

/** A clone made here, with `value` as its SSH command when one is given, installed, and what it then holds. */
const installedIn = Effect.fn("installedIn")(function* (
  value: O.Option<string>
): Effect.fn.Return<readonly [ReadonlyArray<string>, O.Option<string>], RepoError, Scope.Scope> {
  return yield* inTree(
    {},
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.run("git", ["init", "-q", "-b", "main"])
      if (O.isSome(value)) yield* repo.run("git", ["config", "--local", "core.sshCommand", value.value])
      const said = yield* installDriver()
      const held = yield* sshCommand()
      return [lines(said), held] as const
    })
  )
})

/** What the stubbed git answers: the exit code and standard error given, nothing on standard output. */
const answer = (said: { readonly code: number; readonly stderr: string }) =>
  Effect.succeed(toolAnswer({ ...said, stdout: "", bytes: new Uint8Array() }))

/** A git with no SSH command whose write of one fails; every other call succeeds. */
const failingWrite = repoRunLayer((_, args) => {
  if (A.getUnsafe(args, 0) === "config" && A.getUnsafe(args, 1) === "--get") return answer({ code: 1, stderr: "" })
  if (A.getUnsafe(args, 0) === "config" && A.getUnsafe(args, 2) === "core.sshCommand")
    return answer({ code: 255, stderr: "error: could not lock config file\n" })
  return answer({ code: 0, stderr: "" })
})

/** An install run with the stubbed git `layer` in place of the temporary repository's. */
const provided =
  (layer: Layer.Layer<Repo, never, Repo>) =>
  <A, E>(effect: Effect.Effect<A, E, Repo>): Effect.Effect<A, E, Repo | Scope.Scope> =>
    layer.pipe(
      Layer.build,
      Effect.flatMap((context) => Effect.provideContext(effect, context))
    )

describe("the push keepalive", () => {
  it("writes the keepalive where the clone has no SSH command", () => {
    expect(keepaliveStepOf(O.none())).toEqual(KeepaliveStep.cases.Write.make({}))
    assertSome(
      KeepaliveStep.keepaliveClause(KeepaliveStep.cases.Write.make({})),
      `core.sshCommand set to ${keepalive}, the keepalive a push needs while its hook runs`
    )
  })

  it("does nothing where the clone has the keepalive's own, as git prints it", () => {
    expect(keepaliveStepOf(O.some(`${keepalive}\n`))).toEqual(KeepaliveStep.cases.AlreadySet.make({}))
    assertNone(KeepaliveStep.keepaliveClause(KeepaliveStep.cases.AlreadySet.make({})))
  })

  it("leaves another SSH command as it is, and says what to add to it", () => {
    expect(keepaliveStepOf(O.some(`${other}\n`))).toEqual(KeepaliveStep.cases.LeaveOther.make({ found: other }))
    expect(keepaliveStepOf(O.some(""))).toEqual(KeepaliveStep.cases.LeaveOther.make({ found: "" }))
    assertSome(
      KeepaliveStep.keepaliveClause(KeepaliveStep.cases.LeaveOther.make({ found: other })),
      `core.sshCommand left as it is (${other}): for OpenSSH, add -o ServerAliveInterval=30 -o ServerAliveCountMax=6 to it for the keepalive a push needs while its hook runs`
    )
    assertSome(
      KeepaliveStep.keepaliveClause(KeepaliveStep.cases.LeaveOther.make({ found: "" })),
      "core.sshCommand left as it is (empty): for OpenSSH, add -o ServerAliveInterval=30 -o ServerAliveCountMax=6 to it for the keepalive a push needs while its hook runs"
    )
  })

  it.effect(
    "the install writes it in a clone with none, and says so in its one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const [said, held] = yield* installedIn(O.none())
      assertSome(held, keepalive)
      expect(said).toHaveLength(1)
      expect(A.getUnsafe(said, 0)).toMatch(/^out: conflicts install/)
      expect(A.getUnsafe(said, 0)).toContain(
        `; core.sshCommand set to ${keepalive}, the keepalive a push needs while its hook runs`
      )
    })
  )

  it.effect(
    "the install leaves the keepalive's own as it is and says nothing of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const [said, held] = yield* installedIn(O.some(keepalive))
      assertSome(held, keepalive)
      expect(said).toHaveLength(1)
      expect(A.getUnsafe(said, 0)).toMatch(/^out: conflicts install/)
      expect(A.getUnsafe(said, 0)).not.toContain("core.sshCommand")
    })
  )

  it.effect(
    "the install leaves another SSH command as it is, and says what to add to it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const [said, held] = yield* installedIn(O.some(other))
      assertSome(held, other)
      expect(said).toHaveLength(1)
      expect(A.getUnsafe(said, 0)).toMatch(/^out: conflicts install/)
      expect(A.getUnsafe(said, 0)).toContain(
        `; core.sshCommand left as it is (${other}): for OpenSSH, add -o ServerAliveInterval=30 -o ServerAliveCountMax=6 to it`
      )
    })
  )

  it.effect(
    "the install leaves an SSH command set outside the clone's own file as it is, and writes none over it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      // A file the clone's configuration includes stands for the person's or the system's: git reads it for a push,
      // and a value written in the clone's own file would take its place.
      const [said, held] = yield* inTree(
        { "shared.gitconfig": `[core]\n\tsshCommand = ${other}\n` },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q", "-b", "main"])
          yield* repo.run("git", ["config", "--local", "include.path", "../shared.gitconfig"])
          const said = yield* installDriver()
          const held = yield* sshCommand()
          return [lines(said), held] as const
        })
      )
      assertNone(held)
      expect(said).toHaveLength(1)
      expect(A.getUnsafe(said, 0)).toContain(`; core.sshCommand left as it is (${other}): for OpenSSH, add`)
    })
  )

  it.effect(
    "outside a git clone the install says so and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      // Git answers that this is no clone, whatever folder the test runs in. Any further call is answered with a
      // failure, so the install would say more than the one line expected below.
      const noClone = repoRunLayer((_, args) =>
        A.getUnsafe(args, 0) === "rev-parse"
          ? answer({ code: 128, stderr: "fatal: not a git repository\n" })
          : answer({ code: 1, stderr: `the install ran git ${A.join(args, " ")} outside a clone\n` })
      )
      const said = yield* inTree({}, provided(noClone)(installDriver()))
      expect(lines(said)).toEqual(["out: conflicts install: not a git clone, nothing registered"])
    })
  )

  it.effect(
    "a git that cannot write the keepalive is one sentence on standard error, and the driver is still registered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const said = yield* inTree({}, provided(failingWrite)(installDriver()))
      expect(lines(said)).toEqual([
        `out: conflicts install OK  merge.beep.driver is ${driverCommand}`,
        `err: conflicts install: git config could not set core.sshCommand to ${keepalive}, the keepalive a push needs: error: could not lock config file`
      ])
    })
  )

  it.effect(
    "a git that cannot read the SSH command is one sentence on standard error, and nothing is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const failingRead = repoRunLayer((_, args) => {
        if (A.getUnsafe(args, 0) === "config" && A.getUnsafe(args, 1) === "--get")
          return answer({ code: 3, stderr: "error: invalid config file\n" })
        if (A.getUnsafe(args, 0) === "config" && A.getUnsafe(args, 2) === "core.sshCommand")
          return answer({ code: 1, stderr: "the install wrote core.sshCommand after a failed read\n" })
        return answer({ code: 0, stderr: "" })
      })
      const said = yield* inTree({}, provided(failingRead)(installDriver()))
      expect(lines(said)).toEqual([
        `out: conflicts install OK  merge.beep.driver is ${driverCommand}`,
        "err: conflicts install: git config could not read core.sshCommand, so the keepalive a push needs is not set: error: invalid config file"
      ])
    })
  )

  it.effect(
    "the command does not fail when git cannot write the keepalive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      yield* inTree({}, provided(failingWrite)(runInstall()))
    })
  )
})
