/**
 * A delete leaves the initial state. Prove checks only that limited claim for each rewrite.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { ForgetGroup } from "../src/Group/ForgetGroup.rewrite.ts"
import { ForgetImport } from "../src/Import/ForgetImport.rewrite.ts"
import { ForgetItem } from "../src/Item/ForgetItem.rewrite.ts"
import { ForgetRow } from "../src/Row/ForgetRow.rewrite.ts"
import { ForgetUpload } from "../src/Upload/ForgetUpload.rewrite.ts"

layer(NodeServices.layer)("Departure", (it) => {
  it.effect(
    "each catalog rewrite deletes the selected instance",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Prove.ProveError | Prove.RewriteNotProved,
      FileSystem.FileSystem | Path.Path
    > {
      const upload = yield* Prove.rewrite(ForgetUpload, {
        source: new URL("../src/Upload/ForgetUpload.rewrite.ts", import.meta.url)
      })
      expect(upload.deletes).toBe(true)
      const imported = yield* Prove.rewrite(ForgetImport, {
        source: new URL("../src/Import/ForgetImport.rewrite.ts", import.meta.url)
      })
      expect(imported.deletes).toBe(true)
      const row = yield* Prove.rewrite(ForgetRow, {
        source: new URL("../src/Row/ForgetRow.rewrite.ts", import.meta.url)
      })
      expect(row.deletes).toBe(true)
      const group = yield* Prove.rewrite(ForgetGroup, {
        source: new URL("../src/Group/ForgetGroup.rewrite.ts", import.meta.url)
      })
      expect(group.deletes).toBe(true)
      const item = yield* Prove.rewrite(ForgetItem, {
        source: new URL("../src/Item/ForgetItem.rewrite.ts", import.meta.url)
      })
      expect(item.deletes).toBe(true)
    })
  )
})
