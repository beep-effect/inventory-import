/** What the `PreToolUse` hook on Bash reads of Claude Code's payload: the command. @packageDocumentation */
import { $RepoCliId } from "@beep/identity/packages"
import * as S from "effect/Schema"

const $I = $RepoCliId.create("commands/Pr/PrHook.schema")

/**
 * A `PreToolUse` payload for a Bash call, as far as the hook reads it.
 *
 * @category schemas
 */
export class PrHookInput extends S.Opaque<PrHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    tool_name: S.tag("Bash").pipe(S.annotateKey({ description: "The tool Claude Code is about to call" })),
    tool_input: S.Struct({
      command: S.String.pipe(S.annotateKey({ description: "The command it is about to run" }))
    }).pipe(S.annotateKey({ description: "The arguments of the Bash call" }))
  }).pipe($I.annoteSchema("PrHookInput", { description: "A PreToolUse payload for a Bash call: its command" }))
) {}

/**
 * `PrHookInput` as it is written.
 *
 * @category models
 */
export declare namespace PrHookInput {
  export interface Encoded {
    readonly tool_name: "Bash"
    readonly tool_input: { readonly command: string }
  }
}
