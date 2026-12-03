---
type: Reference
title: "Reference-grade, step 6: the census of defects"
description: Every place in code that is not a test where a failure is made a defect (Effect.orDie, Effect.die), on 2026-12-01, by package, kind of file, kind of failure and who would see it.
about: goals/reference-grade
---

# The census of defects

Every `Effect.orDie` and `Effect.die` in code under `apps/` and `packages/` that is not a test, at `main` e11164a9
(2026-12-01): 222 matches, of which 16 only name the words in a comment or a string, so 206 places. Each was read
where it stands and sorted by the kind of failure it turns into a defect, and by who would see it: `yes` a person using
the app (a request answered with a 500, or a screen's error), `no` only a developer or CI (a command, a check, a
stack, a test layer), `background` a saga, a sweep or a projection. [PLAN.md](PLAN.md), "Step 6", has the counts.

The kinds: `storage` a database error reading or writing; `stored-decode` a stored row that no longer decodes;
`own-decode` decoding a value our own code just made; `input-decode` data from outside (a request, a file, an
answer); `encode` encoding our own value; `external` an outside system (the model's Worker, a platform call, the
file system); `config` a setting missing or wrong at start; `invariant` a case right code rules out, said with
`Invariant` or a tagged error; `rejection` a refusal the domain declares; `timeout`; `never` an error that cannot
happen, so the call changes nothing.

| Place | Package | File | Failure | Seen by a person | What |
| --- | --- | --- | --- | --- | --- |
| `apps/inventory/cli/src/App.service.ts:83` | @inventory/app (cli) | service | external | no | Path.fromFileUrl BadArgument on the module's own URL |
| `apps/inventory/cli/src/App.service.ts:190` | @inventory/app (cli) | service | external | no | stderr stream write PlatformError |
| `apps/inventory/cli/src/bin.main.ts:48` | @inventory/app (cli) | main | external | no | read package.json PlatformError, decode of own manifest |
| `apps/inventory/cli/src/commands/Journey/Journey.service.ts:85` | @inventory/app (cli) | service | never | no | decode S.Trim of a string, total |
| `apps/inventory/src/server/AddressLimit.service.ts:103` | @inventory/app | service | encode | yes | schemaJson encoding the 429 TooManyRequests body |
| `apps/inventory/src/server/Model.route.ts:52` | @inventory/app | route | encode | yes | schemaJson encoding the 403 CrossSiteRequest body |
| `apps/inventory/src/server/Model.route.ts:94` | @inventory/app | route | input-decode | yes | route params decode; comment says cannot fail |
| `apps/inventory/src/server/Models.service.ts:221` | @inventory/app | service | external | yes | HttpServerRequest.toWeb error converting incoming request |
| `apps/inventory/src/server/Models.service.ts:396` | @inventory/app | service | external | yes | model Worker TakeCall RPC: transport fault or unexpected refusal |
| `apps/inventory/src/server/Models.service.ts:448` | @inventory/app | service | encode | yes | encode ColumnsText of field columns |
| `apps/inventory/src/server/Models.service.ts:462` | @inventory/app | service | external | yes | model Worker RPC fault or refusal other than NotFound/NotPermitted |
| `apps/inventory/src/server/Models.service.ts:588` | @inventory/app | service | external | yes | model Worker ImportStatus RPC fault or unexpected refusal |
| `apps/inventory/src/server/Models.service.ts:677` | @inventory/app | service | invariant | yes | Invariant from prepareConfirm re-raised as defect |
| `apps/inventory/src/server/Models.service.ts:681` | @inventory/app | service | external | yes | model Worker ConfirmImport RPC fault or unexpected refusal |
| `apps/inventory/src/server/Models.service.ts:720` | @inventory/app | service | external | yes | model Worker TakeBackImport RPC fault or unexpected refusal |
| `apps/inventory/src/server/Models.service.ts:746` | @inventory/app | service | external | yes | model Worker ReopenImport RPC fault or unexpected refusal |
| `apps/inventory/src/server/Models.service.ts:759` | @inventory/app | service | external | yes | model Worker RemoveImport RPC fault or unexpected refusal |
| `apps/inventory/src/server/Security.rules.ts:136` | @inventory/app | rules | invariant | no | regex match without capture group; DEV-only docs page |
| `apps/inventory/src/server/Telemetry.layer.ts:154` | @inventory/app | layer | never | yes | OTLP exporter layer build; constructors' error channel is never |
| `apps/inventory/src/server/Telemetry.layer.ts:350` | @inventory/app | layer | encode | yes | schemaJson encoding OtlpStatus response |
| `apps/inventory/src/server/worker.main.ts:48` | @inventory/app | main | config | yes | site Worker has no MODEL binding (Invariant die) |
| `apps/model/src/Bindings.rules.ts:113` | @inventory/model-app | rules | config | yes | model Worker has no D1 binding (Invariant die) |
| `apps/model/src/ConfirmPlanSweep.host.ts:44` | @inventory/model-app | other:host | encode | background | encode ExpiryCutoff for workflow step |
| `apps/model/src/ConfirmPlanSweep.host.ts:46` | @inventory/model-app | other:host | stored-decode | background | decode workflow step result ExpiryCutoff |
| `apps/model/src/ConfirmPlanSweep.host.ts:52` | @inventory/model-app | other:host | encode | background | encode ExpiryCandidates for workflow step |
| `apps/model/src/ConfirmPlanSweep.host.ts:53` | @inventory/model-app | other:host | stored-decode | background | decode workflow step result ExpiryCandidates |
| `apps/model/src/SignIn.layer.ts:64` | @inventory/model-app | layer | config | yes | sign-in secret not configured, ephemeral would be used (Invariant die) |
| `apps/model/src/SignIn.layer.ts:68` | @inventory/model-app | layer | config | yes | ConfigError reading auth secret, plus the die above |
| `packages/access/domain/src/Access.memory.ts:63` | @inventory/access-domain | other:memory | own-decode | no | memory seed fails its schema (SchemaError to Invariant) |
| `packages/access/host/src/AuditTrailStore.adapter.ts:59` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError reading activity rows |
| `packages/access/host/src/AuditTrailStore.adapter.ts:65` | @inventory/access-host | adapter | invariant | yes | COUNT(*) returned no row |
| `packages/access/host/src/AuditTrailStore.adapter.ts:69` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError counting activity |
| `packages/access/host/src/MemberDirectory.adapter.ts:132` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError finding member by id |
| `packages/access/host/src/MemberDirectory.adapter.ts:140` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError checking member still in |
| `packages/access/host/src/MemberDirectory.adapter.ts:147` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError finding membership |
| `packages/access/host/src/MemberDirectory.adapter.ts:152` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError listing members |
| `packages/access/host/src/MemberDirectory.adapter.ts:157` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError listing organizations of user |
| `packages/access/host/src/MemberDirectory.adapter.ts:163` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError reading test accounts |
| `packages/access/host/src/PeopleStore.adapter.ts:170` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError finding a person |
| `packages/access/host/src/PeopleStore.adapter.ts:177` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError listing people |
| `packages/access/host/src/PeopleStore.adapter.ts:182` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError finding account by email |
| `packages/access/host/src/PeopleStore.adapter.ts:196` | @inventory/access-host | adapter | storage | yes | D1 batch error adding a member |
| `packages/access/host/src/PeopleStore.adapter.ts:198` | @inventory/access-host | adapter | storage | yes | SqlError or SchemaError reading existing membership |
| `packages/access/host/src/PeopleStore.adapter.ts:214` | @inventory/access-host | adapter | storage | yes | D1 batch error setting role |
| `packages/access/host/src/PeopleStore.adapter.ts:231` | @inventory/access-host | adapter | storage | yes | D1 batch error unlinking member |
| `packages/access/host/src/SessionIdentity.adapter.ts:119` | @inventory/access-host | adapter | external | yes | Better Auth session lookup failure |
| `packages/access/host/src/SessionLookup.adapter.ts:50` | @inventory/access-host | adapter | external | yes | Better Auth session lookup failure |
| `packages/access/host/src/SignIn.route.ts:95` | @inventory/access-host | route | encode | yes | schemaJson encoding the 403 CrossSiteRequest body |
| `packages/access/host/src/SignIn.route.ts:114` | @inventory/access-host | route | input-decode | yes | decode RequestSource from request headers |
| `packages/access/web/src/internal/organizationSlug.ts:51` | @inventory/access-web | other | never | yes | slug stem decode of typed name; transform is total |
| `packages/catalog/domain/src/Assistant/Assistant.handler.ts:122` | @inventory/catalog-domain | handler | encode | yes | JSON encode of PromptCatalog |
| `packages/catalog/domain/src/Draft/ImportBatchStore.memory.ts:398` | @inventory/catalog-domain | other:memory | invariant | no | confirm's plan not staged under its key (memory store) |
| `packages/catalog/domain/src/Draft/ImportBatches.projection.ts:139` | @inventory/catalog-domain | other:projection | invariant | background | import event came before its staging |
| `packages/catalog/domain/src/Import/Imports.handler.ts:548` | @inventory/catalog-domain | handler | stored-decode | yes | decode StagedHeadJson from stored draft |
| `packages/catalog/domain/src/Import/Imports.handler.ts:1137` | @inventory/catalog-domain | handler | stored-decode | yes | decode StagedHeadJson from stored upload |
| `packages/catalog/domain/src/Import/Imports.handler.ts:1554` | @inventory/catalog-domain | handler | invariant | yes | import moved on while being reopened |
| `packages/catalog/domain/src/Item/CreateItems.saga.ts:100` | @inventory/catalog-domain | saga | invariant | background | confirmed import has no matching staged plan |
| `packages/catalog/domain/src/Item/CreateItems.saga.ts:155` | @inventory/catalog-domain | saga | rejection | background | item aggregate send rejection other than ChangedSince/ItemNotFound |
| `packages/catalog/domain/src/Item/CreateItems.saga.ts:181` | @inventory/catalog-domain | saga | timeout | background | item-rows projection caughtUp wait timeout |
| `packages/catalog/domain/src/Item/CreateItems.saga.ts:208` | @inventory/catalog-domain | saga | rejection | background | import aggregate MarkItemsWritten rejection |
| `packages/catalog/domain/src/Item/CreateItems.saga.ts:212` | @inventory/catalog-domain | saga | invariant | background | import did not record ItemsWritten event |
| `packages/catalog/domain/src/Item/TakeBackItems.saga.ts:186` | @inventory/catalog-domain | saga | invariant | background | replacement has no row in confirm's plan |
| `packages/catalog/domain/src/Item/TakeBackItems.saga.ts:264` | @inventory/catalog-domain | saga | rejection | background | item aggregate RemoveItem/restore rejection |
| `packages/catalog/domain/src/Item/TakeBackItems.saga.ts:291` | @inventory/catalog-domain | saga | timeout | background | item-rows projection caughtUp wait timeout |
| `packages/catalog/domain/src/Item/TakeBackItems.saga.ts:340` | @inventory/catalog-domain | saga | rejection | background | import aggregate MarkItemsTakenBack rejection |
| `packages/catalog/domain/src/Reading/SheetLayout.rules.ts:224` | @inventory/catalog-domain | rules | invariant | yes | header row has no named cell |
| `packages/catalog/domain/src/Reading/SheetLayout.rules.ts:330` | @inventory/catalog-domain | rules | invariant | yes | header row is not in the grid |
| `packages/catalog/domain/src/Reading/SheetLayout.rules.ts:751` | @inventory/catalog-domain | rules | invariant | yes | sheet index out of range |
| `packages/catalog/domain/src/Suggestion/Suggestions.handler.ts:128` | @inventory/catalog-domain | handler | encode | yes | JSON encode of suggestion request |
| `packages/catalog/domain/src/internal/memoryConfirms.ts:432` | @inventory/catalog-domain | other:memory-internal | encode | no | encode FlagsText in memory confirm store |
| `packages/catalog/domain/src/internal/memoryDrafts.ts:161` | @inventory/catalog-domain | other:memory-internal | encode | no | encode FlagsText in memory draft store |
| `packages/catalog/domain/src/internal/memoryDrafts.ts:269` | @inventory/catalog-domain | other:memory-internal | stored-decode | no | decode/encode draft JSON columns in memory store |
| `packages/catalog/domain/src/internal/memoryDrafts.ts:427` | @inventory/catalog-domain | other:memory-internal | stored-decode | no | decode ChoicesJson in memory store |
| `packages/catalog/domain/src/internal/memoryDrafts.ts:432` | @inventory/catalog-domain | other:memory-internal | stored-decode | no | decode MovesJson in memory store |
| `packages/catalog/domain/src/internal/memoryDrafts.ts:437` | @inventory/catalog-domain | other:memory-internal | stored-decode | no | decode TakenBackJson in memory store |
| `packages/catalog/domain/src/internal/memoryDrafts.ts:475` | @inventory/catalog-domain | other:memory-internal | stored-decode | no | decode StagedHeadJson in memory store |
| `packages/catalog/domain/src/internal/memoryUploads.ts:122` | @inventory/catalog-domain | other:memory-internal | encode | no | encode StagedHeadJson in memory upload store |
| `packages/catalog/host/src/Answerer.adapter.ts:89` | @inventory/catalog-host | adapter | own-decode | yes | decode ModelPrompt from own prompt options |
| `packages/catalog/host/src/Answerer.adapter.ts:109` | @inventory/catalog-host | adapter | own-decode | yes | ModelPrompt.makeEffect check of own question |
| `packages/catalog/host/src/AssistantLog.adapter.ts:31` | @inventory/catalog-host | adapter | storage | yes | D1Error writing assistant activity line |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts:186` | @inventory/catalog-host | adapter | storage | yes | D1 or SchemaError reading confirm plan |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts:203` | @inventory/catalog-host | adapter | invariant | yes | staged confirm plan has no header |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts:206` | @inventory/catalog-host | adapter | storage | yes | D1Error staging confirm plan |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts:213` | @inventory/catalog-host | adapter | storage | background | D1Error listing expired plans (sweep) |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts:218` | @inventory/catalog-host | adapter | storage | background | D1Error keeping accepted plan (sweep) |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts:223` | @inventory/catalog-host | adapter | storage | background | D1Error removing expired plan (sweep) |
| `packages/catalog/host/src/DraftStore.adapter.ts:206` | @inventory/catalog-host | adapter | storage | yes | D1Error or ScopeError finding draft organization |
| `packages/catalog/host/src/DraftStore.adapter.ts:215` | @inventory/catalog-host | adapter | storage | yes | ScopeError or D1 reading draft facts |
| `packages/catalog/host/src/DraftStore.adapter.ts:230` | @inventory/catalog-host | adapter | storage | yes | D1Error reading draft rows |
| `packages/catalog/host/src/DraftStore.adapter.ts:297` | @inventory/catalog-host | adapter | storage | yes | D1 or SchemaError reading draft context |
| `packages/catalog/host/src/DraftStore.adapter.ts:321` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError reading decision history |
| `packages/catalog/host/src/DraftStore.adapter.ts:342` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError reading decision history step |
| `packages/catalog/host/src/DraftStore.adapter.ts:353` | @inventory/catalog-host | adapter | invariant | yes | DraftRows cannot resolve organization of import |
| `packages/catalog/host/src/DraftStore.adapter.ts:500` | @inventory/catalog-host | adapter | storage | yes | D1Error or ScopeError writing draft rows |
| `packages/catalog/host/src/HeldItems.adapter.ts:111` | @inventory/catalog-host | adapter | storage | yes | D1 or SchemaError reading held items |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts:223` | @inventory/catalog-host | adapter | invariant | yes | ImportBatches cannot resolve organization (zero or two owners) |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts:360` | @inventory/catalog-host | adapter | storage | yes | D1Error writing import file row |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts:383` | @inventory/catalog-host | adapter | storage | yes | D1Error writing confirm row |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts:405` | @inventory/catalog-host | adapter | invariant | yes | confirm's plan not staged under its key |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts:454` | @inventory/catalog-host | adapter | storage | yes | D1Error writing confirm counts |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts:485` | @inventory/catalog-host | adapter | storage | yes | D1Error writing take-back stamp |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts:538` | @inventory/catalog-host | adapter | storage | yes | D1Error writing take-back counts |
| `packages/catalog/host/src/ImportResultStore.adapter.ts:122` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError reading import result |
| `packages/catalog/host/src/ImportResultStore.adapter.ts:133` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError paging outcomes |
| `packages/catalog/host/src/ImportStore.adapter.ts:372` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError finding upload |
| `packages/catalog/host/src/ImportStore.adapter.ts:389` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError reading fixed counts |
| `packages/catalog/host/src/ImportStore.adapter.ts:413` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError listing changes |
| `packages/catalog/host/src/ImportStore.adapter.ts:422` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError finding draft |
| `packages/catalog/host/src/ImportStore.adapter.ts:433` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError reading outcomes |
| `packages/catalog/host/src/ImportStore.adapter.ts:440` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError listing stored items |
| `packages/catalog/host/src/ItemRowStore.adapter.ts:124` | @inventory/catalog-host | adapter | invariant | yes | ItemRows cannot resolve organization of item |
| `packages/catalog/host/src/ItemRowStore.adapter.ts:206` | @inventory/catalog-host | adapter | storage | yes | D1Error writing item rows |
| `packages/catalog/host/src/ItemRowStore.adapter.ts:221` | @inventory/catalog-host | adapter | storage | yes | SqlError or SchemaError reading item versions |
| `packages/catalog/host/src/ItemStore.adapter.ts:350` | @inventory/catalog-host | adapter | encode | yes | encode StringList of search patterns |
| `packages/catalog/host/src/ItemStore.adapter.ts:493` | @inventory/catalog-host | adapter | encode | yes | encode StringList of filter operand |
| `packages/catalog/host/src/ItemStore.adapter.ts:634` | @inventory/catalog-host | adapter | storage | yes | any error of an item page query (span helper) |
| `packages/catalog/host/src/ItemStore.adapter.ts:683` | @inventory/catalog-host | adapter | invariant | yes | item count returned no row |
| `packages/catalog/host/src/ItemStore.adapter.ts:705` | @inventory/catalog-host | adapter | invariant | yes | totals aggregate returned no row |
| `packages/catalog/host/src/ItemStore.adapter.ts:716` | @inventory/catalog-host | adapter | storage | yes | D1Error reading item summaries |
| `packages/catalog/host/src/ItemStore.adapter.ts:771` | @inventory/catalog-host | adapter | storage | yes | D1 or SchemaError editing item |
| `packages/catalog/host/src/SuggestionStore.adapter.ts:139` | @inventory/catalog-host | adapter | storage | yes | SchemaError or SqlError listing suggestions |
| `packages/catalog/host/src/SuggestionStore.adapter.ts:164` | @inventory/catalog-host | adapter | storage | yes | D1Error writing suggestions |
| `packages/catalog/host/src/internal/importColumns.ts:95` | @inventory/catalog-host | other:adapter-internal | stored-decode | yes | decode stored ChoicesJson |
| `packages/catalog/host/src/internal/importColumns.ts:101` | @inventory/catalog-host | other:adapter-internal | stored-decode | yes | decode stored MovesJson |
| `packages/catalog/host/src/internal/importColumns.ts:107` | @inventory/catalog-host | other:adapter-internal | stored-decode | yes | decode stored TakenBackJson |
| `packages/catalog/host/src/internal/importColumns.ts:236` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error saving column match |
| `packages/catalog/host/src/internal/importColumns.ts:249` | @inventory/catalog-host | other:adapter-internal | storage | yes | SchemaError or SqlError reading created rows |
| `packages/catalog/host/src/internal/importColumns.ts:264` | @inventory/catalog-host | other:adapter-internal | storage | yes | SchemaError or SqlError reading stored items |
| `packages/catalog/host/src/internal/importConfirm.ts:294` | @inventory/catalog-host | other:adapter-internal | storage | yes | any error of confirm write (span helper) |
| `packages/catalog/host/src/internal/importFailed.ts:76` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error writing failed-confirm line |
| `packages/catalog/host/src/internal/importFailed.ts:92` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error reading failed-confirm line |
| `packages/catalog/host/src/internal/importLists.ts:448` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error saving decisions |
| `packages/catalog/host/src/internal/importLists.ts:484` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error reopening draft |
| `packages/catalog/host/src/internal/importLists.ts:497` | @inventory/catalog-host | other:adapter-internal | storage | yes | SqlError, SchemaError or NoSuchElement listing open drafts |
| `packages/catalog/host/src/internal/importLists.ts:530` | @inventory/catalog-host | other:adapter-internal | storage | yes | SqlError, SchemaError or NoSuchElement listing past imports |
| `packages/catalog/host/src/internal/importRemoving.ts:105` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error removing import |
| `packages/catalog/host/src/internal/importStaged.ts:42` | @inventory/catalog-host | other:adapter-internal | storage | yes | SqlError or SchemaError reading staged table |
| `packages/catalog/host/src/internal/importStaged.ts:68` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1 or SchemaError reading stored decisions |
| `packages/catalog/host/src/internal/importTakeBack.ts:181` | @inventory/catalog-host | other:adapter-internal | storage | yes | any error of take-back write (span helper) |
| `packages/catalog/host/src/internal/importTakeBack.ts:275` | @inventory/catalog-host | other:adapter-internal | storage | yes | SchemaError or SqlError reading import events |
| `packages/catalog/host/src/internal/importTakeBack.ts:376` | @inventory/catalog-host | other:adapter-internal | invariant | yes | removable count returned no row |
| `packages/catalog/host/src/internal/importTakeBack.ts:380` | @inventory/catalog-host | other:adapter-internal | invariant | yes | restorable count returned no row |
| `packages/catalog/host/src/internal/importTakeBack.ts:405` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error reading take-back state |
| `packages/catalog/host/src/internal/importTakeBack.ts:417` | @inventory/catalog-host | other:adapter-internal | invariant | yes | take-back counts returned no row |
| `packages/catalog/host/src/internal/importTakeBack.ts:420` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error reading take-back counts |
| `packages/catalog/host/src/internal/importTakeBack.ts:442` | @inventory/catalog-host | other:adapter-internal | invariant | yes | take-back counts returned no row |
| `packages/catalog/host/src/internal/importTakeBack.ts:455` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1Error reading take-back preview |
| `packages/catalog/host/src/internal/importUploads.ts:148` | @inventory/catalog-host | other:adapter-internal | storage | yes | any error of chunk put (span helper) |
| `packages/catalog/host/src/internal/importUploads.ts:175` | @inventory/catalog-host | other:adapter-internal | input-decode | yes | decode UploadKey from request key |
| `packages/catalog/host/src/internal/importUploads.ts:178` | @inventory/catalog-host | other:adapter-internal | encode | yes | encode StagedHeadJson for storage |
| `packages/catalog/host/src/internal/importUploads.ts:196` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1 batch error beginning upload |
| `packages/catalog/host/src/internal/importUploads.ts:198` | @inventory/catalog-host | other:adapter-internal | storage | yes | SqlError or SchemaError finding upload by key |
| `packages/catalog/host/src/internal/importUploads.ts:258` | @inventory/catalog-host | other:adapter-internal | storage | yes | SchemaError or SqlError reading upload chunks |
| `packages/catalog/host/src/internal/importUploads.ts:327` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1 batch error finishing upload |
| `packages/catalog/host/src/internal/importUploads.ts:337` | @inventory/catalog-host | other:adapter-internal | storage | yes | D1 batch error discarding upload |
| `packages/catalog/web/src/Catalog.runtime.ts:87` | @inventory/catalog-web | runtime | invariant | yes | configureCatalog not called before a screen ran |
| `packages/catalog/web/src/Catalog.runtime.ts:136` | @inventory/catalog-web | runtime | invariant | yes | configureCatalog got no live-read client |
| `packages/catalog/web/src/Upload.atoms.ts:248` | @inventory/catalog-web | atoms | encode | yes | encode ReadRequest sent to reader worker |
| `packages/catalog/web/src/Upload.atoms.ts:307` | @inventory/catalog-web | atoms | own-decode | yes | decode ReaderProgress from own worker message |
| `packages/catalog/web/src/Upload.atoms.ts:315` | @inventory/catalog-web | atoms | own-decode | yes | decode StagedHead from own worker message |
| `packages/catalog/web/src/Upload.atoms.ts:316` | @inventory/catalog-web | atoms | own-decode | yes | decode ReaderWorkbook from own worker message |
| `packages/catalog/web/src/Upload.atoms.ts:347` | @inventory/catalog-web | atoms | own-decode | yes | decode StagedRows from own worker message |
| `packages/catalog/web/src/Upload.atoms.ts:375` | @inventory/catalog-web | atoms | own-decode | yes | decode FileMoved error from own worker message |
| `packages/catalog/web/src/Upload.atoms.ts:378` | @inventory/catalog-web | atoms | own-decode | yes | decode ChunkNotLoaded error from own worker message |
| `packages/catalog/web/src/internal/reader.worker.ts:98` | @inventory/catalog-web | other:worker | encode | yes | reader worker could not encode staged value (Invariant die) |
| `packages/catalog/web/src/internal/spreadsheet/read.ts:247` | @inventory/catalog-web | other | input-decode | yes | browser File metadata fails FileMetadata, non-empty file |
| `packages/catalog/web/src/internal/spreadsheet/xlsx.ts:173` | @inventory/catalog-web | other | invariant | yes | sheet index out of range |
| `packages/client/src/Api.atoms.ts:52` | @inventory/client | atoms | invariant | yes | app did not provide the API layer (provideApi) |
| `packages/client/src/Http.runtime.ts:81` | @inventory/client | runtime | invariant | yes | fetch client response without native body |
| `packages/drivers/better-auth/src/BetterAuth.hook.ts:67` | @beep/better-auth | other:hook | rejection | yes | HookRefused turned into Better Auth APIError FORBIDDEN |
| `packages/drivers/better-auth/src/BetterAuth.service.ts:185` | @beep/better-auth | service | own-decode | yes | decode AuthDriverOptions from Better Auth options we set |
| `packages/drivers/better-auth/src/BetterAuth.service.ts:275` | @beep/better-auth | service | external | yes | HttpServerRequest.toWeb error converting auth request |
| `packages/drivers/better-auth/src/BetterAuth.service.ts:276` | @beep/better-auth | service | external | yes | Better Auth handler failure |
| `packages/drivers/d1/src/D1.test-layer.ts:129` | @beep/d1 | other:test-layer | external | no | D1 test proxy dispose failure (test layer) |
| `packages/drivers/openrouter/src/OpenRouter.test-layer.ts:128` | @beep/openrouter | other:test-layer | invariant | no | scripted OpenRouter test layer ran out of replies |
| `packages/drivers/openrouter/src/internal/plan.ts:178` | @beep/openrouter | other | input-decode | yes | decode OpenRouter response token totals |
| `packages/foundation/modeling/utils/src/FileSystem.ts:338` | @beep/utils | other | external | no | node fs unavailable or existsSync PlatformError |
| `packages/infra/src/InfraStage.service.ts:104` | @beep/infra | service | config | no | stage name not a deployed stage (StageNotDeployed die) |
| `packages/infra/src/InfraStage.service.ts:116` | @beep/infra | service | config | no | personal stage outside alchemy dev (NotOnThisMachine die) |
| `packages/infra/src/InventoryLocal.stack.ts:126` | @beep/infra | stack | config | no | reading .dev.vars file and parsing it as config |
| `packages/infra/src/InventoryLocal.stack.ts:133` | @beep/infra | stack | config | no | ConfigError parsing BETTER_AUTH_SECRET from .dev.vars |
| `packages/infra/src/InventoryLocal.stack.ts:145` | @beep/infra | stack | config | no | ConfigError parsing local setting names |
| `packages/infra/src/OpReferences.stack.ts:86` | @beep/infra | stack | config | no | ConfigError reading CI flag from environment |
| `packages/infra/src/OpReferences.stack.ts:93` | @beep/infra | stack | config | no | ConfigError reading secret variables from environment |
| `packages/infra/src/internal/Deployment.config.ts:30` | @beep/infra | config | encode | no | encode boolean deploy flag to text, total |
| `packages/infra/src/internal/Deployment.config.ts:66` | @beep/infra | config | rejection | no | a deploy plan rule's refusal made a stack defect |
| `packages/ontology/src/ReasonMachine.service.ts:52` | @inventory/ontology | service | config | no | XDG_CACHE_HOME and HOME both unset |
| `packages/ontology/src/ReasonMachine.service.ts:104` | @inventory/ontology | service | input-decode | no | decode JavaFound from java -version output |
| `packages/ontology/src/ReasonMachine.service.ts:108` | @inventory/ontology | service | config | no | ConfigError reading JAVA_HOME |
| `packages/ontology/src/ReasonMachine.service.ts:156` | @inventory/ontology | service | external | no | filesystem error making temp directory |
| `packages/ontology/src/ReasonMachine.service.ts:159` | @inventory/ontology | service | external | no | filesystem error writing temp file |
| `packages/ontology/src/ReasonMachine.service.ts:182` | @inventory/ontology | service | own-decode | no | machine layer build: robot lock pin decode |
| `packages/tooling/tool/cli/src/commands/Infra/Infra.command.ts:125` | @beep/repo-cli | command | config | no | ConfigError in infra setup command |
| `packages/tooling/tool/cli/src/commands/Infra/Infra.command.ts:184` | @beep/repo-cli | command | config | no | ConfigError reading HOME in database dump |
| `packages/tooling/tool/cli/src/commands/Laws/DeprecatedApis.check.ts:282` | @beep/repo-cli | check | encode | no | JSON encode of oxlint owners request |
| `packages/tooling/tool/cli/src/commands/Pr/Pr.task.ts:195` | @beep/repo-cli | task | encode | no | stamp encodes the provenance footer (SchemaError) |
| `packages/tooling/tool/cli/src/commands/Pr/Pr.task.ts:375` | @beep/repo-cli | task | encode | no | renderFooter encodes the provenance footer |
| `packages/tooling/tool/cli/src/commands/Quality/Strict.check.ts:360` | @beep/repo-cli | check | encode | no | JSON encode of tsconfig plugin options |
| `packages/tooling/tool/cli/src/commands/Quality/Strict.check.ts:361` | @beep/repo-cli | check | encode | no | JSON encode of root tsconfig plugin options |
| `packages/tooling/tool/cli/src/commands/Quality/Strict.check.ts:375` | @beep/repo-cli | check | encode | no | JSON encode of lsp config |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorCheck.check.ts:382` | @beep/repo-cli | check | encode | no | JSON encode of package exports |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorCheck.check.ts:383` | @beep/repo-cli | check | encode | no | JSON encode of recorded manifest exports |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorSync.task.ts:454` | @beep/repo-cli | task | encode | no | JSON pretty-print of vendored package.json |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorSync.task.ts:459` | @beep/repo-cli | task | encode | no | JSON pretty-print of tsconfig |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorSync.task.ts:637` | @beep/repo-cli | task | encode | no | JSON pretty-print of vendor.json manifest |
| `packages/usage/domain/src/Allowance/AllowanceToday.view.ts:107` | @inventory/usage-domain | other:view | own-decode | yes | session actor IDs fail MemberId/OrganizationId (Invariant die) |
