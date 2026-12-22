/**
 * The SSH keepalive the install sets for a push, and what the install does with an SSH command git already has.
 * A push opens its connection first and holds it open and silent while the pre-push hook runs, and a connection left
 * silent that long can be dropped after the hook has passed. The one thing not to break: a value already set is
 * never replaced.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The key of git's configuration that holds the SSH command git runs for a push.
 *
 * @category constants
 */
export const keepaliveKey = "core.sshCommand"

/**
 * The SSH options that keep a push's connection alive while its hook runs: a message every 30 seconds, and up to six
 * unanswered before the connection is given up.
 *
 * @category constants
 */
export const keepaliveOptions = "-o ServerAliveInterval=30 -o ServerAliveCountMax=6"

/**
 * The SSH command the install writes when git has none: `ssh` with the keepalive's options.
 *
 * @category constants
 */
export const keepaliveCommand = `ssh ${keepaliveOptions}`

/**
 * What the install does with git's SSH command: write the keepalive, find it there, or leave another value alone
 *
 * **Details**
 *
 * `Write` when no configuration git reads (the clone's, the person's, the system's, or one they include) has an SSH
 * command, `AlreadySet` when it has the keepalive's own, and `LeaveOther` with the value it found when it has any other:
 * that value is the person's, and the install only says what to add to it.
 *
 * @see {@link KeepaliveStep.Encoded} for the input alternatives including `Write.Encoded` and `AlreadySet.Encoded`
 * @category models
 */
export const KeepaliveStep = S.TaggedUnion({
  Write: {},
  AlreadySet: {},
  LeaveOther: {
    found: S.String.pipe(S.annotateKey({ description: "The SSH command git already has, left as it is" }))
  }
}).pipe(
  $I.annotate("KeepaliveStep", {
    description:
      "What the install does with git's SSH command: write the keepalive, find it there, or leave another value alone"
  }),
  withStatics((schema) => ({
    /**
     * What the install's one line says of the keepalive, once the step is done: the value written, or the value left with
     * what to add to it for OpenSSH; nothing when the keepalive was already there.
     *
     * @category formatting
     */
    keepaliveClause: schema.match({
      Write: () => O.some(`${keepaliveKey} set to ${keepaliveCommand}, the keepalive a push needs while its hook runs`),
      AlreadySet: () => O.none(),
      LeaveOther: ({ found }) =>
        O.some(
          `${keepaliveKey} left as it is (${Str.isEmpty(found) ? "empty" : found}): for OpenSSH, add ${keepaliveOptions} to it for the keepalive a push needs while its hook runs`
        )
    })
  }))
)
export type KeepaliveStep = typeof KeepaliveStep.Type
export declare namespace KeepaliveStep {
  /**
   * Git has no SSH command, and the install writes the keepalive's in the clone.
   *
   * @category models
   */
  export type Write = Extract<KeepaliveStep, { readonly _tag: "Write" }>
  /**
   * The written form of `Write`.
   *
   * @category models
   */
  export namespace Write {
    /**
     * `Write` as it is written: its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Write"
    }
  }
  /**
   * Git already has the keepalive's own SSH command, and there is nothing to do.
   *
   * @category models
   */
  export type AlreadySet = Extract<KeepaliveStep, { readonly _tag: "AlreadySet" }>
  /**
   * The written form of `AlreadySet`.
   *
   * @category models
   */
  export namespace AlreadySet {
    /**
     * `AlreadySet` as it is written: its tag alone.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AlreadySet"
    }
  }
  /**
   * Git has another SSH command, which the install leaves as it is.
   *
   * @category models
   */
  export type LeaveOther = Extract<KeepaliveStep, { readonly _tag: "LeaveOther" }>
  /**
   * The written form of `LeaveOther`.
   *
   * @category models
   */
  export namespace LeaveOther {
    /**
     * `LeaveOther` as it is written: its tag and the SSH command found.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LeaveOther"
      readonly found: string
    }
  }
  /**
   * `KeepaliveStep` as it is written: one of its three cases.
   *
   * @see {@link KeepaliveStep} for the schema that distinguishes the cases including `Write.Encoded` and `AlreadySet.Encoded`
   * @category models
   */
  export type Encoded = Write.Encoded | AlreadySet.Encoded | LeaveOther.Encoded
}

/**
 * The step for git's reading of its SSH command: none read, the keepalive's own, or another value.
 *
 * **Details**
 *
 * The reading is the value as `git config --get` prints it, so the line break git ends it with and any space
 * around it are taken off before it is compared. Any value but the keepalive's own, an empty one included, is left as
 * it is.
 *
 * @category constructors
 */
export const keepaliveStepOf = (reading: O.Option<string>): KeepaliveStep =>
  reading.pipe(
    O.map(Str.trim),
    O.match({
      onNone: () => KeepaliveStep.cases.Write.make({}),
      onSome: (found) =>
        found === keepaliveCommand
          ? KeepaliveStep.cases.AlreadySet.make({})
          : KeepaliveStep.cases.LeaveOther.make({ found })
    })
  )
