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

import { ForgetGroup } from "@inventory/catalog-domain/Group/ForgetGroup.rewrite"
import { ForgetImport } from "@inventory/catalog-domain/Import/ForgetImport.rewrite"
import { ForgetItem } from "@inventory/catalog-domain/Item/ForgetItem.rewrite"
import { ForgetRow } from "@inventory/catalog-domain/Row/ForgetRow.rewrite"
import { ForgetUpload } from "@inventory/catalog-domain/Upload/ForgetUpload.rewrite"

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
