import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Order from "effect/Order"

import { rootCommand } from "@beep/repo-cli/Root"

import { Group } from "../src/Group.schema.ts"
import { docsModelCommand } from "../src/commands/Docs/DocsModel.command.ts"

// The entry loads a group alone when the first word of a call names it (`src/Groups.command.ts`), so a group the root
// lists and `Group` does not is reached only through the whole tree, and a name `Group` lists that the root does not
// would load a group no call can find.
describe("the groups a call can name", () => {
  it("are the root's groups, every one and no other", () => {
    const listed = A.flatMap(rootCommand.subcommands, (entry) => A.map(entry.commands, (command) => command.name))
    deepStrictEqual(A.sort(listed, Order.String), A.sort(Group.literals, Order.String))
  })

  // `docs model` is loaded alone (`Groups.command.ts`), under a `docs` of its own: it is the very command the whole
  // tree's `docs` group lists, so the two cannot say different things.
  it("docs model, loaded alone, is the command the whole tree's docs group lists", () => {
    const docs = A.flatMap(rootCommand.subcommands, (entry) =>
      A.filter(entry.commands, (command) => command.name === "docs")
    )
    const model = A.flatMap(docs, (group) =>
      A.flatMap(group.subcommands, (entry) => A.filter(entry.commands, (command) => command.name === "model"))
    )
    deepStrictEqual(model, [docsModelCommand])
  })
})
