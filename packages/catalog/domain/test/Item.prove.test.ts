/**
 * Proves the item's seventeen rules for each of its five commands, for every state and every input: a second create
 * changes nothing; a replace, a restore, a removal and an edit each land only on the version they name; a restore puts
 * back exactly what is named; an edit that changes nothing records nothing, and only an edit changes the aisle label;
 * nothing changes organization or creator. It also says that some state lets each command
 * record, that no event is left to a decision, and that the code did what the prover read. Seconds, in `prove`.
 *
 * What it does not say: that a valid create, replace, restore, removal or edit is taken. The stories hold that
 * (`Item.story.test.ts`).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"

import { aggregateFailures, whatBroke } from "./proving.ts"

layer(NodeServices.layer)("Item", (it) => {
  it.effect(
    "each of its commands keeps every rule, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(Item, { source: new URL("../src/Item/Item.aggregate.ts", import.meta.url) })
      const said = whatBroke(Prove.render(report))
      expect(aggregateFailures(report), said).toEqual([])
      // The seventeen rules, each asked of each of the five commands.
      expect(report.transitions.length, said).toBe(17)
      expect(
        A.every(report.transitions, (rule) => rule.commands.length === 5),
        said
      ).toBe(true)
      // Past 4,096 paths the prover proves nothing: a check that adds paths shows here first.
      expect(
        A.map(report.commands, (command) => `${command.command} ${command.paths}`),
        said
      ).toEqual(["CreateItem 19", "ReplaceItem 23", "RestoreItem 25", "RemoveItem 21", "EditItem 27"])
      // Every event of the item is recorded by one of its own commands.
      expect(report.outside).toEqual([])
      // Every check of every schema is one the prover reads, so a broken rule comes back with its counterexample.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
    }),
    600_000
  )
})
