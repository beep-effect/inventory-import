INSERT INTO organization (id, name, slug, createdAt)
VALUES ('org', 'Original', 'org', '2026-12-01T00:00:00.000Z');
INSERT INTO member (id, organizationId, name, role, createdAt)
VALUES ('actor', 'org', 'person', 'editor', '2026-12-01T00:00:00.000Z');
INSERT INTO importDraft (
  id, organizationId, actorId, actorName, fileName, headJson, rowCount, status, createdAt,
  choicesJson, takenBackJson, draftUploadJson, draftStanding
) VALUES (
  'draft', 'org', 'actor', 'person', 'old.csv',
  '{"fileName":"old.csv","kind":"csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"name"},{"index":1,"letter":"B","label":"format"},{"index":2,"letter":"C","label":"kind"}],"notes":[{"kind":"blankRows","level":"warning","message":"low","rows":[2]}]}', 1, 'takenBack', '2026-12-01',
  '[{"field":"name","by":"person"}]', '[{"kind":"undo","by":"person"}]',
  '{"kind":"upload","action":"Uploaded a file","detail":"Uploaded a file"}', 'removed'
);
INSERT INTO importUpload (
  id, organizationId, actorId, actorName, requestKey, fileName, headJson, rowCount, chunkCount, createdAt
) VALUES ('upload', 'org', 'actor', 'person', 'request-key', 'archive.xlsx',
  '{"fileName":"archive.xlsx","kind":"xlsx","sheet":"onlyHiddenSheetsHaveData","headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"name"},{"index":1,"letter":"B","label":"format"},{"index":2,"letter":"C","label":"kind"}],"notes":[{"kind":"notesNotKept","level":"info","message":"onlyHiddenSheetsHaveData","rows":[]}]}', 1, 1, '2026-12-01');
INSERT INTO importChunk VALUES ('org', 'draft', 0, '[{"rowNumber":2,"cells":[{"text":"text"},{"text":"warning","shown":"number"},{"text":"components"}]}]');
INSERT INTO importUploadChunk VALUES ('org', 'upload', 0, 1, '[{"rowNumber":2,"cells":[{"text":"mostData"},{"text":"onlyHiddenSheetsHaveData","shown":"date"},{"text":"xlsx"}]}]');
INSERT INTO importDecision (organizationId, importId, rowId, decisionJson, decidedById, decidedByName, updatedAt)
VALUES ('org', 'draft', 'r1', '{"stored":"replace","edits":{"name":"keep"}}', 'actor', 'person', '2026-12-01');
INSERT INTO importSuggestion (
  id, organizationId, importId, kind, rowId, field, fromValue, toValue, madeBy, confidence, basis, askedById, createdAt
) VALUES ('suggestion', 'org', 'draft', 'category', 'r1', 'category', 'supplies', 'components',
  'model', 'medium', 'low', 'actor', '2026-12-01');
INSERT INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName, confirmedAt, created, updated)
VALUES ('batch', 'org', 'draft', 'actor', 'person', '2026-12-01', 1, 1);
INSERT INTO importOutcome (organizationId, importId, rowNumber, sku, name, outcome, reason, decidedBy)
VALUES ('org', 'draft', 1, 'ABC-1234', 'components', 'notImported', 'person', 'nobody');
INSERT INTO importChange (
  organizationId, importId, batchId, rowNumber, sku, field, fromValue, toValue, source, decidedBy, how, confidence, createdAt
) VALUES ('org', 'draft', 'batch', 1, 'ABC-1234', 'name', 'low', 'rule',
  'rule', 'person', 'accepted a proposal', 'medium', '2026-12-01');
INSERT INTO importWriteList VALUES (
  'org', 'draft', 'write', 'sets', 0,
  '[{"rowId":"r1","json":"{\"stored\":\"keep\",\"edits\":{\"category\":\"components\"}}"}]'
);
INSERT INTO importDraftFact VALUES
  ('org', 'draft', 'fact', 'stream', 1, 0, '{"_tag":"Stood","standing":"removed"}'),
  ('org', 'draft', 'fact', 'stream', 2, 0, '{"_tag":"Own","flags":"{\"stored\":\"keep\"}"}'),
  ('org', 'draft', 'fact', 'stream', 3, 0, '{"_tag":"Matched","columns":"{\"name\":{\"kind\":\"column\",\"index\":0}}"}'),
  ('org', 'draft', 'fact', 'stream', 4, 0,
    '{"_tag":"Group","patch":"[{\"kind\":\"stored\",\"choice\":\"replace\"},{\"kind\":\"edit\",\"value\":\"replace\"}]"}'),
  ('org', 'draft', 'act', 'stream', 2, 0, '{"flags":"{\"stored\":\"replace\"}"}');
INSERT INTO importDecisionHistory VALUES
  ('org', 'draft', 0, 'actor', 2, 2, '{"by":"actor","entry":{"_tag":"Row","step":"s2","label":"cut","change":2,"inForce":true,"undone":false,"undoneAt":0,"redo":false,"row":"row-3","flags":"{\"stored\":\"keep\"}"},"under":{"row":"row-3","next":{"change":1,"by":"ana","step":"s1","flags":"{\"stored\":\"keep\"}","madeOn":0,"label":"Keep","bySize":3,"stepSize":2,"flagsSize":17,"labelSize":4},"below":"cut"}}'),
  ('org', 'draft', 1, 'actor', 3, 3, '{"by":"actor","entry":{"_tag":"Row","step":"s2","label":"cut","change":3,"inForce":true,"undone":false,"undoneAt":0,"redo":false,"row":"row-4","flags":"{\"stored\":\"keep\"}"},"under":{"row":"row-4","next":{"change":1,"by":"ana","step":"s1","flags":"{\"stored\":\"keep\"}","madeOn":0,"label":"Keep","bySize":3,"stepSize":2,"flagsSize":17,"labelSize":4},"below":"1:0:3:2:4:2:anas1Keep{}cut"}}');
INSERT INTO importDraftTakenBack VALUES ('org', 'draft', '{"kind":"stored","field":"name"}');
INSERT INTO item (
  rowid, id, organizationId, sku, skuKey, name, category, uom, unitCost, importId, batchId, sourceRow,
  createdById, createdBy, createdAt
) VALUES (41, 'item', 'org', 'ABC-1234', 'ABC-1234', 'Searchable parts', 'components', 'EA', '1.25',
  'draft', 'batch', 1, 'actor', 'person', '2026-12-01');
INSERT INTO importReplaced (
  organizationId, importId, batchId, itemId, sourceRow, sourcePart, name, category, uom, unitCost,
  quantityOnHand, isActive, lotTracked, tags, vendors, revision, revisionAfter
) VALUES ('org', 'draft', 'batch', 'item', 1, 0, 'Old parts', 'raw-materials', 'EA', '1.00',
  2, 1, 0, '[]', '[]', 1, 2);
INSERT INTO confirmPlan (organizationId, commandId, importId, stagedAt, seen, shown, planAt, digest)
VALUES ('org', 'confirm', 'draft', 1, 0, 'shown', 1, 'digest');
INSERT INTO confirmPlanPiece VALUES
  ('org', 'confirm', 'rows', 0,
    '[{"status":"ready","name":"components","item":{"category":"packaging","stocking":{"kind":"inactive"}},"changes":[{"change":{"how":"acceptedProposal","source":"model","confidence":"low","to":"components"}}]},{"status":"notImported","reason":"person","decidedBy":{"kind":"person"}}]'),
  ('org', 'confirm', 'replacements', 0, '[{"row":"r1","itemId":"item","revision":1}]');
INSERT INTO modelCall VALUES ('call', 'org', 'actor', 'suggest', '2026-12-01');
INSERT INTO importOutcomeRow VALUES ('org', 'draft', 1, 0, 'ABC-1234', 'person', 'takenBack', 'open', '{"kind":"nobody"}');
INSERT INTO importChangeRow VALUES ('org', 'draft', 'batch', 1, 0, 'ABC-1234', 'name', 'typed',
  '{"how":"typed","field":"name","from":"rule","to":"person"}', 'person', '2026-12-01');
INSERT INTO importLineRow VALUES ('org', 'line', 'actor', 'person', 'Took back an import', 'keep', '2026-12-01');
INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
VALUES ('activity', 'org', 'actor', 'person', 'Added a person', 'Added a person', '2026-12-01');
INSERT INTO itemRow VALUES ('org', 'org/ABC-1234', 'actor', 'draft', 'confirm', 1, 0,
  '{"name":"components","category":"supplies","stocking":{"kind":"active"}}', 'v1');
INSERT INTO itemRowCopy VALUES ('org', 'org/ABC-1234', 'stream', 1, 'draft', 'confirm', 'actor',
  '{"category":"finished-goods","stocking":{"kind":"discontinued","on":"2026-11-01"}}', 'v1', 'v2', 0);
