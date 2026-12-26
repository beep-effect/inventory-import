import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { D1BindingShape } from "@beep/d1/D1"

/** Synthetic records in the format the existing site and model Workers read. */
export const seedLegacyCatalog = (source: D1BindingShape) =>
  Effect.promise(() =>
    source.batch([
      source.prepare("UPDATE member SET role='admin' WHERE id='mem_marcus'"),
      source.prepare(
        "INSERT INTO member(id,organizationId,name,role,createdAt) VALUES ('mem_directory','org_prairie','Prairie directory','admin','2026-11-01T00:00:00.000Z')"
      ),
      source.prepare(`INSERT INTO member(id,organizationId,name,role,createdAt,removedAt)
        VALUES ('mem_retired','org_prairie','Retired reviewer','editor','2026-11-01T00:00:00.000Z','2026-11-02T00:00:00.000Z')`),
      source.prepare(`INSERT INTO activity(id,organizationId,actorId,actorName,action,detail,createdAt)
        VALUES ('00000000-0000-4000-8000-000000000123','org_prairie','mem_retired','Retired reviewer','ImportedItems','Previous import','2026-11-01T00:00:00.000Z')`),
      source.prepare(`INSERT INTO importDraft(id,organizationId,actorId,actorName,fileName,headJson,rowCount,draftStanding,createdAt)
        VALUES ('0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60','org_prairie','mem_retired','Retired reviewer','old.csv','{"fileName":"old.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',1,'Imported','2026-11-01T00:00:00.000Z')`),
      source.prepare(`INSERT INTO importBatchRow(id,organizationId,importId,confirmedById,confirmedByName,confirmedAt)
        VALUES ('0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61','org_prairie','0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60','mem_retired','Retired reviewer','2026-11-01T00:00:00.000Z')`),
      source.prepare(`INSERT INTO itemRow(organizationId,item,createdBy,importId,confirm,sourceRow,sourcePart,fields,version,createdAt)
        VALUES ('org_prairie','org_prairie/BRK-0010','mem_retired','0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60','0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61',2,0,
        '{"sku":"BRK-0010","name":"Bracket","description":null,"category":"Components","uom":"EA","unitCost":"1.5","quantityOnHand":0,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}',
        'v1','2026-11-01T00:00:00.000Z')`),
      source.prepare(`INSERT INTO importDraft(id,organizationId,actorId,actorName,fileName,headJson,rowCount,draftStanding,draftChange,createdAt,draftUploadJson)
        VALUES ('0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63','org_prairie','mem_dana','Dana Whitfield','upgrade.csv','{"fileName":"upgrade.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',1,'Open',3,'2026-11-01T00:00:00.000Z','{"kind":"Upload","by":"mem_dana","action":"UploadedAFile","detail":"upgrade.csv"}')`),
      source.prepare(`INSERT INTO importChunk(organizationId,importId,seq,rowsJson) VALUES
        ('org_prairie','0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63',1,'[{"rowNumber":2,"cells":[{"text":"BRK-0010"}]}]')`),
      source.prepare(`INSERT INTO importDecision(organizationId,importId,rowId,decisionJson,decidedById,decidedByName,updatedAt)
        VALUES ('org_prairie','0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63','2','{"kept":true}','mem_dana','Dana Whitfield','2026-11-01T00:00:00.000Z')`),
      source.prepare(`INSERT INTO importDecisionHistory(organizationId,importId,position,memberId,changeNumber,latestChange,payload)
        VALUES ('org_prairie','0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63',1,'mem_dana',3,3,
        '{"by":"mem_dana","entry":{"_tag":"Group","step":"review","label":"Keep brackets","change":3,"group":3,"inForce":true,"undone":false,"undoneAt":0,"redo":false},"under":null}')`)
    ])
  )
/** Compare the original rows and their actor references across the account copy. */
export const productRows = (source: D1BindingShape) =>
  Effect.promise(() =>
    source.batch([
      source.prepare("SELECT * FROM member ORDER BY organizationId, id"),
      source.prepare("SELECT * FROM importDraft ORDER BY organizationId, id"),
      source.prepare("SELECT * FROM importBatchRow ORDER BY organizationId, id"),
      source.prepare("SELECT * FROM importChunk ORDER BY organizationId, importId, seq"),
      source.prepare("SELECT * FROM importDecision ORDER BY organizationId, importId, rowId"),
      source.prepare("SELECT * FROM importDecisionHistory ORDER BY organizationId, importId, position"),
      source.prepare("SELECT * FROM activity ORDER BY organizationId, id"),
      source.prepare("SELECT * FROM itemRow ORDER BY organizationId, item")
    ])
  ).pipe(Effect.map(A.map((read) => read.results)))
