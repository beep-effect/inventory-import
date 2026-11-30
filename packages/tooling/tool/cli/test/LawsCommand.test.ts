/**
 * The `laws` group lists its commands in the order of their names (goals/ui-grammar, step 6): a new law goes where its
 * name sorts, so laws built side by side add their lines at different places and never meet on one hunk.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Str from "effect/String"

import { lawsCommand } from "../src/commands/Laws/Laws.command.ts"

describe("laws, the group", () => {
  it("lists its commands in the order of their names", () => {
    const names = A.flatMap(lawsCommand.subcommands, (group) => A.map(group.commands, (command) => command.name))
    expect(names).toEqual(A.sort(names, Str.Order))
    expect(A.dedupe(names)).toEqual(names)
  })
})
