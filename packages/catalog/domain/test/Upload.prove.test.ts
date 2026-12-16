/**
 * Proves the upload's five rules for each of its three commands, for every state and every input. The upload also
 * folds `UploadFinished`, which only the staging records: what the staging does to these rules is proved in its own
 * test (`Staging.prove.test.ts`), and this test says that event is the only one left to it. It also says that some
 * state lets each command record, and that the code did what the prover read.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import * as Str from "effect/String"

import * as Prove from "@alchemy.run/domain/Prove"

import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"

import { aggregateFailures, whatBroke } from "./proving.ts"

layer(NodeServices.layer)("Upload", (it) => {
  it.effect(
    "each of its commands keeps every rule, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(Upload, {
        source: new URL("../src/Upload/Upload.aggregate.ts", import.meta.url)
      })
      // The report always ends on the event the upload leaves to the staging: that is said below, not a failure.
      const said = whatBroke(Str.replace(/✗ Upload folds [^\n]*\n[^\n]*\n/, "")(Prove.render(report)))
      expect(aggregateFailures(report), said).toEqual([])
      expect(report.transitions.length, said).toBe(5)
      expect(
        A.map(report.commands, (command) => command.command),
        said
      ).toEqual(["BeginUpload", "DiscardUpload", "ExpireUpload"])
      // Past 4,096 paths the prover proves nothing: a check that adds paths shows here first.
      expect(
        A.filter(report.commands, (command) => command.paths > 4_096),
        said
      ).toEqual([])
      // The one event no command of the upload records: the staging does, and its test proves it.
      expect(report.outside).toEqual(["UploadFinished"])
      // Every check of every schema is one the prover reads, so a broken rule comes back with its counterexample.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
    }),
    600_000
  )
})
