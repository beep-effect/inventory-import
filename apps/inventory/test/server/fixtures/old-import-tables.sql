-- Rows of every kind the import's old tables held, beside the model's rows of the same imports, as a database held them
-- just before the old tables went. The organizations and members are the seeds'. Each file's name says its case:
--   back.csv       confirmed and taken back; both sides kept the same counts
--   counts.csv     confirmed and taken back; the old side counted 1 item kept and the model none
--   replaced.csv   a confirm that wrote over an item, whose earlier values both sides kept
--   late.csv       a confirm cut off and finished later, with the later line that says so
--   twice.csv      confirmed, reopened for the rows left out, and confirmed again
--   old-only.csv   confirmed before the model kept imports: only the old tables and one Activity line know it
--   open.csv       still open, with decisions, a suggestion, a history and a decision taken back

INSERT INTO importDraft
  (rowid, organizationId, id, actorId, actorName, fileName, headJson, rowCount, needsAtStart, choicesJson, createdAt,
    movesJson, takenBackJson, draftUploadJson, draftChange, draftStanding, status, importedBy, importedAt, revision)
VALUES
  (41, 'org_prairie', '10000000-0000-4000-8000-000000000001', 'mem_dana', 'Dana Whitfield', 'back.csv', '{"fileName":"back.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    2, 1, '[]', '2026-12-01T08:00:00.000Z', '[]', '[]', '{"by":"mem_dana","action":"UploadedAFile","detail":"back.csv: 2 rows staged, nothing imported yet"}',
    2, 'TakenBack', 'TakenBack', 'Dana Whitfield', '2026-12-01T09:00:00.000Z', 4),
  (7, 'org_prairie', '10000000-0000-4000-8000-000000000002', 'mem_dana', 'Dana Whitfield', 'counts.csv', '{"fileName":"counts.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    2, 1, '[]', '2026-12-02T08:00:00.000Z', '[]', '[]', '{"by":"mem_dana","action":"UploadedAFile","detail":"counts.csv: 2 rows staged, nothing imported yet"}',
    2, 'TakenBack', 'TakenBack', 'Dana Whitfield', '2026-12-02T09:00:00.000Z', 4),
  (12, 'org_prairie', '10000000-0000-4000-8000-000000000003', 'mem_dana', 'Dana Whitfield', 'replaced.csv', '{"fileName":"replaced.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    2, 1, '[]', '2026-12-03T08:00:00.000Z', '[]', '[]', '{"by":"mem_dana","action":"UploadedAFile","detail":"replaced.csv: 2 rows staged, nothing imported yet"}',
    1, 'Imported', 'Imported', 'Dana Whitfield', '2026-12-03T09:00:00.000Z', 3),
  (3, 'org_prairie', '10000000-0000-4000-8000-000000000004', 'mem_dana', 'Dana Whitfield', 'late.csv', '{"fileName":"late.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    2, 1, '[]', '2026-12-04T08:00:00.000Z', '[]', '[]', '{"by":"mem_dana","action":"UploadedAFile","detail":"late.csv: 2 rows staged, nothing imported yet"}',
    1, 'Imported', 'Imported', 'Dana Whitfield', '2026-12-04T09:00:00.000Z', 3),
  (29, 'org_prairie', '10000000-0000-4000-8000-000000000005', 'mem_dana', 'Dana Whitfield', 'twice.csv', '{"fileName":"twice.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    2, 1, '[]', '2026-12-05T08:00:00.000Z', '[]', '[]', '{"by":"mem_dana","action":"UploadedAFile","detail":"twice.csv: 2 rows staged, nothing imported yet"}',
    3, 'Imported', 'Imported', 'Dana Whitfield', '2026-12-05T09:00:00.000Z', 5),
  (2, 'org_prairie', '10000000-0000-4000-8000-000000000006', 'mem_dana', 'Dana Whitfield', 'old-only.csv', '{"fileName":"old-only.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    2, 1, '[]', '2026-12-06T08:00:00.000Z', '[]', '[]', NULL,
    0, 'Imported', 'Imported', 'Dana Whitfield', '2026-12-06T09:00:00.000Z', 2),
  (18, 'org_prairie', '10000000-0000-4000-8000-000000000007', 'mem_dana', 'Dana Whitfield', 'open.csv', '{"fileName":"open.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    2, 1, '[]', '2026-12-07T08:00:00.000Z', '[]', '[]', '{"by":"mem_dana","action":"UploadedAFile","detail":"open.csv: 2 rows staged, nothing imported yet"}',
    4, 'Open', 'Open', NULL, NULL, 6);
-- The old side's confirms, with the counts it wrote.
INSERT INTO importBatch
  (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt, created, updated, already, notImported,
    takeBackId, takenBackById, takenBackByName, takenBackAt, removed, restored, kept, takenBackLate, locale)
VALUES
  ('org_prairie', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'mem_dana', 'Dana Whitfield', '2026-12-01T09:00:00.000Z', 2, 0, 0, 0,
    '30000000-0000-4000-8000-000000000001', 'mem_marcus', 'Marcus Oyelaran', '2026-12-01T10:00:00.000Z', 2, 0, 0, 0, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'mem_dana', 'Dana Whitfield', '2026-12-02T09:00:00.000Z', 2, 0, 0, 0,
    '30000000-0000-4000-8000-000000000002', 'mem_marcus', 'Marcus Oyelaran', '2026-12-02T10:00:00.000Z', 1, 0, 1, 0, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'mem_dana', 'Dana Whitfield', '2026-12-03T09:00:00.000Z', 1, 1, 0, 0,
    NULL, NULL, NULL, NULL, 0, 0, 0, 0, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004', 'mem_dana', 'Dana Whitfield', '2026-12-04T09:00:00.000Z', 2, 0, 0, 0,
    NULL, NULL, NULL, NULL, 0, 0, 0, 0, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', 'mem_dana', 'Dana Whitfield', '2026-12-05T09:00:00.000Z', 1, 0, 0, 1,
    NULL, NULL, NULL, NULL, 0, 0, 0, 0, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000005', 'mem_dana', 'Dana Whitfield', '2026-12-05T11:00:00.000Z', 1, 0, 1, 0,
    NULL, NULL, NULL, NULL, 0, 0, 0, 0, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000006', 'mem_dana', 'Dana Whitfield', '2026-12-06T09:00:00.000Z', 2, 0, 0, 0,
    NULL, NULL, NULL, NULL, 0, 0, 0, 0, NULL);
-- The model's confirms of the imports it knows.
INSERT INTO importBatchRow
  (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt, created, updated, already, notImported,
    takeBackId, takeBackChange, takenBackById, takenBackByName, takenBackAt, removed, restored, kept)
VALUES
  ('org_prairie', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'mem_dana', 'Dana Whitfield', '2026-12-01T09:00:00.000Z', 2, 0, 0, 0,
    '30000000-0000-4000-8000-000000000001', 2, 'mem_marcus', 'Marcus Oyelaran', '2026-12-01T10:00:00.000Z', 2, 0, 0),
  ('org_prairie', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'mem_dana', 'Dana Whitfield', '2026-12-02T09:00:00.000Z', 2, 0, 0, 0,
    '30000000-0000-4000-8000-000000000002', 2, 'mem_marcus', 'Marcus Oyelaran', '2026-12-02T10:00:00.000Z', 2, 0, 0),
  ('org_prairie', '20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'mem_dana', 'Dana Whitfield', '2026-12-03T09:00:00.000Z', 1, 1, 0, 0,
    NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004', 'mem_dana', 'Dana Whitfield', '2026-12-04T09:00:00.000Z', 2, 0, 0, 0,
    NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', 'mem_dana', 'Dana Whitfield', '2026-12-05T09:00:00.000Z', 1, 0, 0, 1,
    NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
  ('org_prairie', '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000005', 'mem_dana', 'Dana Whitfield', '2026-12-05T11:00:00.000Z', 1, 0, 1, 0,
    NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
-- The items, on each side. Those of old-only.csv are only in the old table.
INSERT INTO item
  (id, organizationId, sku, skuKey, name, category, uom, unitCost, quantityOnHand, importId, batchId, sourceRow,
    createdById, createdBy, createdAt, revision)
VALUES
  ('item-0301', 'org_prairie', 'ABC-0301', 'ABC-0301', 'Bracket', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 2,
    'mem_dana', 'Dana Whitfield', '2026-12-03T09:00:00.000Z', 1),
  ('item-0302', 'org_prairie', 'ABC-0302', 'ABC-0302', 'Clamp, renamed', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 3,
    'mem_dana', 'Dana Whitfield', '2026-12-03T09:00:00.000Z', 2),
  ('item-0401', 'org_prairie', 'ABC-0401', 'ABC-0401', 'Hinge', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', 2,
    'mem_dana', 'Dana Whitfield', '2026-12-04T09:00:00.000Z', 1),
  ('item-0402', 'org_prairie', 'ABC-0402', 'ABC-0402', 'Latch', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', 3,
    'mem_dana', 'Dana Whitfield', '2026-12-04T09:00:00.000Z', 1),
  ('item-0501', 'org_prairie', 'ABC-0501', 'ABC-0501', 'Washer', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000005', 2,
    'mem_dana', 'Dana Whitfield', '2026-12-05T09:00:00.000Z', 1),
  ('item-0502', 'org_prairie', 'ABC-0502', 'ABC-0502', 'Spacer', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000006', 3,
    'mem_dana', 'Dana Whitfield', '2026-12-05T09:00:00.000Z', 1),
  ('item-0601', 'org_prairie', 'ABC-0601', 'ABC-0601', 'Gasket', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000007', 2,
    'mem_dana', 'Dana Whitfield', '2026-12-06T09:00:00.000Z', 1),
  ('item-0602', 'org_prairie', 'ABC-0602', 'ABC-0602', 'Seal', 'Components', 'EA', '1.20', 5, '10000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000007', 3,
    'mem_dana', 'Dana Whitfield', '2026-12-06T09:00:00.000Z', 1);
INSERT INTO itemRow
  (organizationId, item, createdBy, importId, confirm, sourceRow, sourcePart, fields, version, createdAt, revision)
VALUES
  ('org_prairie', 'org_prairie/ABC-0301', 'mem_dana', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 2, 0,
    '{"sku":"ABC-0301","name":"Bracket","description":null,"category":"Components","uom":"EA","unitCost":"1.20","quantityOnHand":5,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}', 'v1', '2026-12-03T09:00:00.000Z', 1),
  ('org_prairie', 'org_prairie/ABC-0302', 'mem_dana', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 3, 0,
    '{"sku":"ABC-0302","name":"Clamp, renamed","description":null,"category":"Components","uom":"EA","unitCost":"1.20","quantityOnHand":5,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}', 'v1', '2026-12-03T09:00:00.000Z', 2),
  ('org_prairie', 'org_prairie/ABC-0401', 'mem_dana', '10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', 2, 0,
    '{"sku":"ABC-0401","name":"Hinge","description":null,"category":"Components","uom":"EA","unitCost":"1.20","quantityOnHand":5,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}', 'v1', '2026-12-04T09:00:00.000Z', 1),
  ('org_prairie', 'org_prairie/ABC-0402', 'mem_dana', '10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', 3, 0,
    '{"sku":"ABC-0402","name":"Latch","description":null,"category":"Components","uom":"EA","unitCost":"1.20","quantityOnHand":5,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}', 'v1', '2026-12-04T09:00:00.000Z', 1),
  ('org_prairie', 'org_prairie/ABC-0501', 'mem_dana', '10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000005', 2, 0,
    '{"sku":"ABC-0501","name":"Washer","description":null,"category":"Components","uom":"EA","unitCost":"1.20","quantityOnHand":5,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}', 'v1', '2026-12-05T09:00:00.000Z', 1),
  ('org_prairie', 'org_prairie/ABC-0502', 'mem_dana', '10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000006', 3, 0,
    '{"sku":"ABC-0502","name":"Spacer","description":null,"category":"Components","uom":"EA","unitCost":"1.20","quantityOnHand":5,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}', 'v1', '2026-12-05T09:00:00.000Z', 1);
-- The values replaced.csv wrote over.
INSERT INTO importReplaced
  (organizationId, importId, batchId, itemId, sourceRow, name, category, uom, unitCost, quantityOnHand, isActive,
    lotTracked, tags, vendors, revision, revisionAfter)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'item-0302', 3, 'Clamp', 'Components', 'EA', '1.10', 5, 1, 0, '[]', '[]', 1, 2);
INSERT INTO itemRowCopy
  (organizationId, item, stream, seq, importId, confirm, replacedById, fields, version, replacedBy)
VALUES ('org_prairie', 'org_prairie/ABC-0302', 'Item/org_prairie/ABC-0302', 1, '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'mem_dana',
  '{"sku":"ABC-0302","name":"Clamp","description":null,"category":"Components","uom":"EA","unitCost":"1.20","quantityOnHand":5,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}', 'v1', 'Dana Whitfield');
INSERT INTO importOutcome (organizationId, importId, rowNumber, part, sku, name, outcome, reason, decidedBy) VALUES
  ('org_prairie', '10000000-0000-4000-8000-000000000001', 2, 0, 'ABC-0101', 'Bolt', 'TakenBack', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000001', 3, 0, 'ABC-0102', 'Nut', 'TakenBack', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000002', 2, 0, 'ABC-0201', 'Rivet', 'TakenBack', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000002', 3, 0, 'ABC-0202', 'Screw', 'TakenBack', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000003', 2, 0, 'ABC-0301', 'Bracket', 'Created', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000003', 3, 0, 'ABC-0302', 'Clamp, renamed', 'Updated', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000004', 2, 0, 'ABC-0401', 'Hinge', 'Created', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000004', 3, 0, 'ABC-0402', 'Latch', 'Created', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000005', 2, 0, 'ABC-0501', 'Washer', 'Already', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000005', 3, 0, 'ABC-0502', 'Spacer', 'Created', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000006', 2, 0, 'ABC-0601', 'Gasket', 'Created', '', NULL),
  ('org_prairie', '10000000-0000-4000-8000-000000000006', 3, 0, 'ABC-0602', 'Seal', 'Created', '', NULL);
INSERT INTO importOutcomeRow (organizationId, importId, rowNumber, part, sku, name, outcome, reason, decidedBy) VALUES
  ('org_prairie', '10000000-0000-4000-8000-000000000001', 2, 0, 'ABC-0101', 'Bolt', 'TakenBack', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000001', 3, 0, 'ABC-0102', 'Nut', 'TakenBack', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000002', 2, 0, 'ABC-0201', 'Rivet', 'TakenBack', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000002', 3, 0, 'ABC-0202', 'Screw', 'TakenBack', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000003', 2, 0, 'ABC-0301', 'Bracket', 'Created', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000003', 3, 0, 'ABC-0302', 'Clamp, renamed', 'Updated', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000004', 2, 0, 'ABC-0401', 'Hinge', 'Created', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000004', 3, 0, 'ABC-0402', 'Latch', 'Created', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000005', 2, 0, 'ABC-0501', 'Washer', 'Already', '', '{"kind":"Nobody"}'),
  ('org_prairie', '10000000-0000-4000-8000-000000000005', 3, 0, 'ABC-0502', 'Spacer', 'Created', '', '{"kind":"Nobody"}');
-- A value the person typed, on each side.
INSERT INTO importChange
  (organizationId, importId, batchId, rowNumber, sku, field, fromValue, toValue, source, decidedBy, decidedByName, how,
    createdAt)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 3, 'ABC-0302', 'name', 'Clamp renamed', 'Clamp, renamed', 'Person', 'Person',
  'Dana Whitfield', 'Typed', '2026-12-03T09:00:00.000Z');
INSERT INTO importChangeRow
  (organizationId, importId, batch, rowNumber, part, sku, field, how, change, decidedByName, at)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 3, 0, 'ABC-0302', 'name', 'Typed',
  '{"how":"Typed","field":"name","from":"Clamp renamed","to":"Clamp, renamed"}', 'Dana Whitfield', '2026-12-03T09:00:00.000Z');
-- A list a cut-off write left behind.
INSERT INTO importWriteList (organizationId, importId, writeId, list, seq, piece)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000004', 'write', 'Items', 0, '[]');
INSERT INTO importFileRow (organizationId, importId, fileName) VALUES
  ('org_prairie', '10000000-0000-4000-8000-000000000001', 'back.csv'),
  ('org_prairie', '10000000-0000-4000-8000-000000000002', 'counts.csv'),
  ('org_prairie', '10000000-0000-4000-8000-000000000003', 'replaced.csv'),
  ('org_prairie', '10000000-0000-4000-8000-000000000004', 'late.csv'),
  ('org_prairie', '10000000-0000-4000-8000-000000000005', 'twice.csv'),
  ('org_prairie', '10000000-0000-4000-8000-000000000007', 'open.csv');
-- The lines Activity reads: the model's, and the trail's with the counts the old side wrote.
INSERT INTO importLineRow (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId) VALUES
  ('org_prairie', '70000000-0000-4000-8000-000000000001', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-01T09:00:04.000Z',
    '{"_tag":"Imported","fileName":"back.csv","created":2,"updated":0}', '20000000-0000-4000-8000-000000000001'),
  ('org_prairie', '70000000-0000-4000-8000-000000000002', 'mem_marcus', 'Marcus Oyelaran', 'TookBack', '', '2026-12-01T10:00:04.000Z',
    '{"_tag":"TookBack","fileName":"back.csv","removed":2,"restored":0,"kept":0}', '30000000-0000-4000-8000-000000000001'),
  ('org_prairie', '70000000-0000-4000-8000-000000000003', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-02T09:00:04.000Z',
    '{"_tag":"Imported","fileName":"counts.csv","created":2,"updated":0}', '20000000-0000-4000-8000-000000000002'),
  ('org_prairie', '70000000-0000-4000-8000-000000000004', 'mem_marcus', 'Marcus Oyelaran', 'TookBack', '', '2026-12-02T10:00:04.000Z',
    '{"_tag":"TookBack","fileName":"counts.csv","removed":2,"restored":0,"kept":0}', '30000000-0000-4000-8000-000000000002'),
  ('org_prairie', '70000000-0000-4000-8000-000000000005', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-03T09:00:04.000Z',
    '{"_tag":"Imported","fileName":"replaced.csv","created":1,"updated":1}', '20000000-0000-4000-8000-000000000003'),
  ('org_prairie', '70000000-0000-4000-8000-000000000006', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-04T09:00:04.000Z',
    '{"_tag":"Imported","fileName":"late.csv","created":2,"updated":0}', '20000000-0000-4000-8000-000000000004'),
  ('org_prairie', '70000000-0000-4000-8000-000000000007', 'mem_dana', 'Dana Whitfield', 'FinishedImport', '', '2026-12-04T09:30:00.000Z',
    '{"_tag":"FinishedImport","fileName":"late.csv","created":2,"updated":0}', '20000000-0000-4000-8000-000000000004'),
  ('org_prairie', '70000000-0000-4000-8000-000000000008', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-05T09:00:04.000Z',
    '{"_tag":"Imported","fileName":"twice.csv","created":1,"updated":0}', '20000000-0000-4000-8000-000000000005'),
  ('org_prairie', '70000000-0000-4000-8000-000000000009', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-05T11:00:04.000Z',
    '{"_tag":"Imported","fileName":"twice.csv","created":1,"updated":0}', '20000000-0000-4000-8000-000000000006');
INSERT INTO activity (organizationId, id, actorId, actorName, action, detail, createdAt, fact, pressId) VALUES
  ('org_prairie', '80000000-0000-4000-8000-000000000001', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-01T09:00:00.000Z',
    '{"_tag":"Imported","fileName":"back.csv","created":2,"updated":0}', '20000000-0000-4000-8000-000000000001'),
  ('org_prairie', '80000000-0000-4000-8000-000000000002', 'mem_marcus', 'Marcus Oyelaran', 'TookBack', '', '2026-12-01T10:00:00.000Z',
    '{"_tag":"TookBack","fileName":"back.csv","removed":2,"restored":0,"kept":0}', '30000000-0000-4000-8000-000000000001'),
  ('org_prairie', '80000000-0000-4000-8000-000000000003', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-02T09:00:00.000Z',
    '{"_tag":"Imported","fileName":"counts.csv","created":2,"updated":0}', '20000000-0000-4000-8000-000000000002'),
  ('org_prairie', '80000000-0000-4000-8000-000000000004', 'mem_marcus', 'Marcus Oyelaran', 'TookBack', '', '2026-12-02T10:00:00.000Z',
    '{"_tag":"TookBack","fileName":"counts.csv","removed":1,"restored":0,"kept":1}', '30000000-0000-4000-8000-000000000002'),
  ('org_prairie', '80000000-0000-4000-8000-000000000005', 'mem_dana', 'Dana Whitfield', 'Imported', '', '2026-12-06T09:00:00.000Z',
    '{"_tag":"Imported","fileName":"old-only.csv","created":2,"updated":0}', '20000000-0000-4000-8000-000000000007'),
  ('org_prairie', '80000000-0000-4000-8000-000000000006', 'mem_dana', 'Dana Whitfield', 'UploadedAFile', 'open.csv: 2 rows staged, nothing imported yet', '2026-12-07T08:00:00.000Z',
    NULL, NULL);
-- What an import holds beside its draft: every table that names importDraft, and those that name it only by id.
INSERT INTO importChunk (organizationId, importId, seq, rowsJson) VALUES
  ('org_prairie', '10000000-0000-4000-8000-000000000001', 0, '[{"rowNumber":2,"cells":[]}]'), ('org_prairie', '10000000-0000-4000-8000-000000000007', 0, '[{"rowNumber":2,"cells":[]}]');
INSERT INTO importDecision
  (organizationId, importId, rowId, decisionJson, decidedById, decidedByName, updatedAt)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000007', 'row-2', '{"accepted":["uom"]}', 'mem_dana', 'Dana Whitfield', '2026-12-07T09:00:00.000Z');
INSERT INTO importSuggestion
  (id, organizationId, importId, kind, rowId, rowNumber, field, fromValue, toValue, madeBy, confidence, basis, askedById,
    createdAt)
VALUES ('suggestion', 'org_prairie', '10000000-0000-4000-8000-000000000007', 'Name', 'row-2', 2, 'name', 'Bracet', 'Bracket', 'Rule', 'Medium', 'spelling',
  'mem_dana', '2026-12-07T09:00:00.000Z');
INSERT INTO importDraftFact (organizationId, importId, kind, stream, seq, position, payload)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000007', 'Fact', 'Import/10000000-0000-4000-8000-000000000007', 1, 0, '{"_tag":"Stood","change":1,"standing":"Open"}');
INSERT INTO importDecisionHistory
  (organizationId, importId, position, memberId, changeNumber, latestChange, payload)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000007', 0, 'mem_dana', 1, 1,
  '{"by":"mem_dana","entry":{"_tag":"Group","step":"group","label":"Accept UOM","change":1,"group":1,"inForce":true,"undone":false,"undoneAt":0,"redo":false},"under":null}');
INSERT INTO importDraftTakenBack (organizationId, importId, payload)
VALUES ('org_prairie', '10000000-0000-4000-8000-000000000007', '{"rowId":"row-2","field":"name","kind":"Accept","matching":1,"group":null}');
INSERT INTO importUpload
  (id, organizationId, actorId, actorName, requestKey, fileName, headJson, rowCount, chunkCount, createdAt)
VALUES ('upload', 'org_prairie', 'mem_dana', 'Dana Whitfield', 'request-key', 'sent.csv', '{"fileName":"sent.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}', 1, 1,
  '2026-12-07T08:00:00.000Z');
INSERT INTO importUploadChunk (organizationId, uploadId, seq, rowCount, rowsJson)
VALUES ('org_prairie', 'upload', 0, 1, '[{"rowNumber":2,"cells":[]}]');
INSERT INTO confirmPlan (organizationId, commandId, importId, stagedAt, seen, shown, planAt, digest)
VALUES ('org_prairie', 'plan', '10000000-0000-4000-8000-000000000007', 1, 1, 'shown', 1, 'digest');
INSERT INTO confirmPlanPiece (organizationId, commandId, kind, position, payload)
VALUES ('org_prairie', 'plan', 'Replacements', 0, '[]');
INSERT INTO projectionMarker (organizationId, projection, stream, seq, importId)
VALUES ('org_prairie', 'DraftRows', 'Import/10000000-0000-4000-8000-000000000007', 4, '10000000-0000-4000-8000-000000000007');
INSERT INTO teamChannel (organizationId, channelId, setBy, setAt)
VALUES ('org_prairie', '123456789012345678', 'mem_dana', '2026-12-07T09:00:00.000Z');
