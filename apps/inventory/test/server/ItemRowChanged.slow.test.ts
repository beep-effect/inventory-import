/**
 * The migration that gives an item's row who last changed it and when, on rows stored before it. The one thing not to
 * break: it fills them in place from what is stored already, for the row from `item` and for the copy a replace put
 * aside from `importReplaced`, and a row neither table knows keeps them empty. No row is emptied or moved, so the
 * Items page's search still finds each. On a fresh local D1 in workerd, with Alchemy's own code, as a deploy runs it.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { readMigrationRecords } from "@alchemy.run/sql/Migrations"

import { appliedFrom, foldersOnly, freshExecutor, migrations } from "./support/migrations.ts"

/**
 * Two organizations, each with an item of the same SKU. In the first, Marcus edited it, then Dana's confirm replaced it.
 * The first organization also holds an item nobody changed, and a model's row that `item` does not hold.
 */
const storedBefore = `
INSERT INTO organization (id, name, slug, createdAt) VALUES
  ('org', 'Example Works (test)', 'example', '2026-12-01T00:00:00.000Z'),
  ('other', 'Sample Supply Co. (test)', 'sample', '2026-12-01T00:00:00.000Z');
INSERT INTO member (id, organizationId, name, role, createdAt) VALUES
  ('marcus', 'org', 'Marcus Oyelaran', 'editor', '2026-12-01T00:00:00.000Z'),
  ('dana', 'org', 'Dana Whitfield', 'admin', '2026-12-01T00:00:00.000Z'),
  ('tom', 'other', 'Tom Becker', 'editor', '2026-12-01T00:00:00.000Z');
INSERT INTO importDraft (id, organizationId, actorId, actorName, fileName, headJson, rowCount, status, createdAt) VALUES
  ('first', 'org', 'marcus', 'Marcus Oyelaran', 'a.csv', '{}', 2, 'Imported', '2026-12-01T00:00:00.000Z'),
  ('second', 'org', 'dana', 'Dana Whitfield', 'b.csv', '{}', 1, 'Imported', '2026-12-03T00:00:00.000Z'),
  ('theirs', 'other', 'tom', 'Tom Becker', 'c.csv', '{}', 1, 'Imported', '2026-12-01T00:00:00.000Z');
INSERT INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName, confirmedAt) VALUES
  ('confirm-1', 'org', 'first', 'marcus', 'Marcus Oyelaran', '2026-12-01T00:00:00.000Z'),
  ('confirm-2', 'org', 'second', 'dana', 'Dana Whitfield', '2026-12-03T00:00:00.000Z'),
  ('confirm-3', 'other', 'theirs', 'tom', 'Tom Becker', '2026-12-01T00:00:00.000Z');
INSERT INTO item (id, organizationId, sku, skuKey, name, category, uom, unitCost, importId, batchId, sourceRow,
  createdById, createdBy, createdAt, revision, updatedById, updatedBy, updatedAt) VALUES
  ('bolt', 'org', 'BLT-0001', 'BLT-0001', 'Steel Bolt XL', 'Components', 'EA', '1', 'first', 'confirm-1', 2,
    'marcus', 'Marcus Oyelaran', '2026-12-01T00:00:00.000Z', 3, 'dana', 'Dana Whitfield', '2026-12-03T00:00:00.000Z'),
  ('peg', 'org', 'PEG-0001', 'PEG-0001', 'Oak Peg', 'Components', 'EA', '1', 'first', 'confirm-1', 3,
    'marcus', 'Marcus Oyelaran', '2026-12-01T00:00:00.000Z', 1, NULL, NULL, NULL),
  ('theirs', 'other', 'BLT-0001', 'BLT-0001', 'Their Bolt', 'Components', 'EA', '1', 'theirs', 'confirm-3', 2,
    'tom', 'Tom Becker', '2026-12-01T00:00:00.000Z', 2, 'tom', 'Tom Becker', '2026-12-04T00:00:00.000Z');
INSERT INTO importReplaced (organizationId, importId, batchId, itemId, sourceRow, name, category, uom, unitCost,
  quantityOnHand, isActive, lotTracked, tags, vendors, revision, updatedById, updatedBy, updatedAt, revisionAfter) VALUES
  ('org', 'second', 'confirm-2', 'bolt', 2, 'Steel Bolt, edited', 'Components', 'EA', '1',
    0, 1, 0, '[]', '[]', 2, 'marcus', 'Marcus Oyelaran', '2026-12-02T00:00:00.000Z', 3);
INSERT INTO itemRow (organizationId, item, createdBy, importId, confirm, sourceRow, sourcePart, fields, version,
  createdAt, revision) VALUES
  ('org', 'org/OLD-0001', 'marcus', 'first', 'confirm-1', 4, 0, '{"sku":"OLD-0001","name":"Gone Bolt"}', 'v0',
    '2026-12-01T00:00:00.000Z', 1),
  ('org', 'org/BLT-0001', 'marcus', 'first', 'confirm-1', 2, 0, '{"sku":"BLT-0001","name":"Steel Bolt XL"}', 'v3',
    '2026-12-01T00:00:00.000Z', 3),
  ('org', 'org/PEG-0001', 'marcus', 'first', 'confirm-1', 3, 0, '{"sku":"PEG-0001","name":"Oak Peg"}', 'v1',
    '2026-12-01T00:00:00.000Z', 1),
  ('other', 'other/BLT-0001', 'tom', 'theirs', 'confirm-3', 2, 0, '{"sku":"BLT-0001","name":"Their Bolt"}', 'v2',
    '2026-12-01T00:00:00.000Z', 2);
INSERT INTO itemRowCopy (organizationId, item, stream, seq, importId, confirm, replacedById, fields, version,
  replacedBy, restored) VALUES
  ('org', 'org/BLT-0001', 'Item/BLT-0001', 3, 'second', 'confirm-2', 'dana',
    '{"sku":"BLT-0001","name":"Steel Bolt, edited"}', 'v2', 'v3', 0),
  ('org', 'org/OLD-0001', 'Item/OLD-0001', 2, 'second', 'confirm-2', 'dana',
    '{"sku":"OLD-0001","name":"Gone Bolt"}', 'v0', 'v9', 0);
`

const unchanged = { changedById: null, changedBy: null, changedAt: null }

layer(NodeServices.layer, { timeout: "120 seconds" })("the migration that adds who last changed an item", (it) => {
  it.effect(
    "fills the rows stored before it from item and importReplaced, and moves none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope | FileSystem.FileSystem | Path.Path> {
      const path = yield* Path.Path
      const all = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
      const records = yield* readMigrationRecords(all).pipe(Effect.orDie)
      const names = A.map(records, ({ name }) => name)
      const index = A.findFirstIndex(names, Str.endsWith("_item_row_changed"))
      const at = yield* Effect.fromOption(index).pipe(Effect.orDie)
      const prior = yield* foldersOnly(A.take(names, at))

      const executor = yield* freshExecutor()
      yield* appliedFrom({ executor, dir: prior })
      yield* executor.batch([storedBefore]).pipe(Effect.orDie)
      const kept = "SELECT rowid, item, fields, version, revision FROM itemRow ORDER BY rowid"
      const before = yield* executor.query(kept).pipe(Effect.orDie)
      expect(before).toHaveLength(4)

      yield* appliedFrom({ executor, dir: all })
      const after = yield* executor.query(kept).pipe(Effect.orDie)
      expect(after).toEqual(before)

      const rows = yield* executor
        .query("SELECT item, changedById, changedBy, changedAt FROM itemRow ORDER BY item")
        .pipe(Effect.orDie)
      expect(rows).toEqual([
        {
          item: "org/BLT-0001",
          changedById: "dana",
          changedBy: "Dana Whitfield",
          changedAt: "2026-12-03T00:00:00.000Z"
        },
        { item: "org/OLD-0001", ...unchanged },
        { item: "org/PEG-0001", ...unchanged },
        {
          item: "other/BLT-0001",
          changedById: "tom",
          changedBy: "Tom Becker",
          changedAt: "2026-12-04T00:00:00.000Z"
        }
      ])
      const copies = yield* executor
        .query("SELECT item, changedById, changedBy, changedAt FROM itemRowCopy ORDER BY item")
        .pipe(Effect.orDie)
      expect(copies).toEqual([
        {
          item: "org/BLT-0001",
          changedById: "marcus",
          changedBy: "Marcus Oyelaran",
          changedAt: "2026-12-02T00:00:00.000Z"
        },
        { item: "org/OLD-0001", ...unchanged }
      ])
      const found = yield* executor
        .query("SELECT item FROM itemRowSearch WHERE itemRowSearch MATCH 'Steel'")
        .pipe(Effect.orDie)
      expect(found).toEqual([{ item: "org/BLT-0001" }])
    }, Effect.scoped),
    120_000
  )
})
