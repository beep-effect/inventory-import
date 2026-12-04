---
type: Research
title: "Local, staging and production counts before adding table checks"
description: "Counts for each proposed check on two local databases at migration 0016, and on staging's and production's exports at migration 0017: no rule has a row against it."
---

# Local, staging and production counts before adding table checks

On December 3, 2026, both local SQLite databases passed all 436 predicates. The command reads a single transaction and returns a count and the smallest failing SQLite rowid per rule. A dash means there was no example. Rowids identify records only within the audited snapshot.

| Local database | Provenance | Items | Drafts | Users |
| --- | --- | ---: | ---: | ---: |
| Fresh import | Fresh local D1 migrated through 0016, seeded by the app. Confirming `items_messy.csv` showed 155 imported, 45 skipped and 0 already there. | 155 | 1 | 5 |
| Previous local data | SQLite backup of the local development D1 at migration 0008. The app's migrations ran through 0016 on the copy. | 168 | 3 | 5 |

**Production: 444 rules, 0 rows against any of them** (December 4, 2026, step 11). No rule needs a question for
Benjamin before step 12.

| Production | Provenance | Items | Drafts | Users | Organizations | Members | Batches |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `inventory-Database-prod-w6g3njbst3xfqj7u` | One read-only `wrangler d1 export --remote` of the 35 ordinary tables, approved by Benjamin for that export alone, on the production account through the local Alchemy profile `inventory-production`; loaded into a local SQLite file. Its ledger reads 8 migrations, the last `0008_item_checks.sql`. The migrations 0009 to 0017 then ran on the local copy, as they ran on the previous local data below, so the command reads the schema it audits. The export and both copies were deleted after the count. | 155 | 1 | 1 | 1 | 1 | 1 |

- Production holds one organization's first confirm of the messy sample: 155 items, one draft, one batch, one
  member.
- Migration 0016 drops and re-creates the search triggers. So the local copy was first given an empty `itemSearch`
  table and the three triggers, as 0001 and 0016 write them. The command does not audit the search table.
- The projections that 0010, 0011 and 0014 make (`itemRow`, `importOutcomeRow`, `importBatchRow`,
  `importDraftFact`) are empty on production's copy. The migrations create them and the app fills them as it writes,
  so their rules counted 0 over no rows. What the app writes into them after step 12 ships is held by the checks.
- This counts production's rows as the migrations would carry them to 0017. It does not count them at 0008: the
  command reads only the current schema.

**Staging: 444 rules, 0 rows against any of them** (December 4, 2026). The local counts alone do not clear a rule
for migration.

| Staging | Provenance | Items | Drafts | Users | Organizations | Members | Batches |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `inventory-Database-staging-zamiw7ybyjroneae` | `wrangler d1 export --remote` (read-only) of every table but the FTS ones, on the account the previews and staging deploy to, loaded into a local SQLite file; its ledger reads 17 migrations, the last `0017_locale_records`. The export and the copy were deleted after the count. | 317 | 9 | 7 | 4 | 8 | 6 |

- D1 refuses to export a database that holds a virtual table (`cannot export databases with virtual tables (like
  FTS5)`), so the export names each of the 35 ordinary tables with `--table` and leaves out `itemSearch` and its
  five shadow tables, which the command does not audit. `_cf_KV` is D1's own.
- Staging is at migration 0017, one past the local copies, so it carries eight rules the local column below does not:
  `activity_fact_encoded`, `importBatch_catalogHash_encoded`, `importBatch_locale_encoded`,
  `importChange_basisFormat_encoded`, `importLineRow_fact_encoded`, `importOutcome_reasonFormat_encoded`,
  `importOutcomeRow_reasonFormat_encoded` and `importSuggestion_basisFormat_encoded`. Each counted 0. Every rule of
  the table below also counted 0 on staging.
- `modelCall` (no rows on staging) has no declaration the command reads, and is not audited.

Run `bun run beep app db violations --database /path/to/inventory.sqlite` on an existing SQLite copy with the audited schema. A missing table or unsupported declaration fails the command before it prints a report. Each encoded rule combines the column's storage type and its finite schema constraints. Declared checks and Better Auth's additional structural predicates have individual rows.

| Rule | Fresh count | Fresh example rowid | Previous count | Previous example rowid |
| --- | ---: | --- | ---: | --- |
| `account_id_encoded` | 0 | - | 0 | - |
| `account_accountId_encoded` | 0 | - | 0 | - |
| `account_providerId_encoded` | 0 | - | 0 | - |
| `account_userId_encoded` | 0 | - | 0 | - |
| `account_accessToken_encoded` | 0 | - | 0 | - |
| `account_refreshToken_encoded` | 0 | - | 0 | - |
| `account_idToken_encoded` | 0 | - | 0 | - |
| `account_accessTokenExpiresAt_encoded` | 0 | - | 0 | - |
| `account_refreshTokenExpiresAt_encoded` | 0 | - | 0 | - |
| `account_scope_encoded` | 0 | - | 0 | - |
| `account_password_encoded` | 0 | - | 0 | - |
| `account_createdAt_encoded` | 0 | - | 0 | - |
| `account_updatedAt_encoded` | 0 | - | 0 | - |
| `activity_id_encoded` | 0 | - | 0 | - |
| `activity_organizationId_encoded` | 0 | - | 0 | - |
| `activity_actorId_encoded` | 0 | - | 0 | - |
| `activity_actorName_encoded` | 0 | - | 0 | - |
| `activity_action_encoded` | 0 | - | 0 | - |
| `activity_detail_encoded` | 0 | - | 0 | - |
| `activity_agent_encoded` | 0 | - | 0 | - |
| `activity_createdAt_encoded` | 0 | - | 0 | - |
| `activity_reference_encoded` | 0 | - | 0 | - |
| `activity_reference_trace` | 0 | - | 0 | - |
| `invitation_id_encoded` | 0 | - | 0 | - |
| `invitation_organizationId_encoded` | 0 | - | 0 | - |
| `invitation_email_encoded` | 0 | - | 0 | - |
| `invitation_role_encoded` | 0 | - | 0 | - |
| `invitation_status_encoded` | 0 | - | 0 | - |
| `invitation_expiresAt_encoded` | 0 | - | 0 | - |
| `invitation_createdAt_encoded` | 0 | - | 0 | - |
| `invitation_inviterId_encoded` | 0 | - | 0 | - |
| `member_id_encoded` | 0 | - | 0 | - |
| `member_organizationId_encoded` | 0 | - | 0 | - |
| `member_userId_encoded` | 0 | - | 0 | - |
| `member_name_encoded` | 0 | - | 0 | - |
| `member_role_encoded` | 0 | - | 0 | - |
| `member_createdAt_encoded` | 0 | - | 0 | - |
| `member_removedAt_encoded` | 0 | - | 0 | - |
| `member_role_known` | 0 | - | 0 | - |
| `organization_id_encoded` | 0 | - | 0 | - |
| `organization_name_encoded` | 0 | - | 0 | - |
| `organization_slug_encoded` | 0 | - | 0 | - |
| `organization_logo_encoded` | 0 | - | 0 | - |
| `organization_createdAt_encoded` | 0 | - | 0 | - |
| `organization_metadata_encoded` | 0 | - | 0 | - |
| `organization_defaultLanguage_encoded` | 0 | - | 0 | - |
| `rateLimit_id_encoded` | 0 | - | 0 | - |
| `rateLimit_key_encoded` | 0 | - | 0 | - |
| `rateLimit_count_encoded` | 0 | - | 0 | - |
| `rateLimit_lastRequest_encoded` | 0 | - | 0 | - |
| `session_id_encoded` | 0 | - | 0 | - |
| `session_expiresAt_encoded` | 0 | - | 0 | - |
| `session_token_encoded` | 0 | - | 0 | - |
| `session_createdAt_encoded` | 0 | - | 0 | - |
| `session_updatedAt_encoded` | 0 | - | 0 | - |
| `session_ipAddress_encoded` | 0 | - | 0 | - |
| `session_userAgent_encoded` | 0 | - | 0 | - |
| `session_userId_encoded` | 0 | - | 0 | - |
| `session_activeOrganizationId_encoded` | 0 | - | 0 | - |
| `user_id_encoded` | 0 | - | 0 | - |
| `user_name_encoded` | 0 | - | 0 | - |
| `user_email_encoded` | 0 | - | 0 | - |
| `user_emailVerified_encoded` | 0 | - | 0 | - |
| `user_image_encoded` | 0 | - | 0 | - |
| `user_createdAt_encoded` | 0 | - | 0 | - |
| `user_updatedAt_encoded` | 0 | - | 0 | - |
| `user_language_encoded` | 0 | - | 0 | - |
| `user_timeZone_encoded` | 0 | - | 0 | - |
| `verification_id_encoded` | 0 | - | 0 | - |
| `verification_identifier_encoded` | 0 | - | 0 | - |
| `verification_value_encoded` | 0 | - | 0 | - |
| `verification_expiresAt_encoded` | 0 | - | 0 | - |
| `verification_createdAt_encoded` | 0 | - | 0 | - |
| `verification_updatedAt_encoded` | 0 | - | 0 | - |
| `user_id_shape` | 0 | - | 0 | - |
| `user_createdAt_instant` | 0 | - | 0 | - |
| `user_updatedAt_instant` | 0 | - | 0 | - |
| `session_id_shape` | 0 | - | 0 | - |
| `session_expiresAt_instant` | 0 | - | 0 | - |
| `session_createdAt_instant` | 0 | - | 0 | - |
| `session_updatedAt_instant` | 0 | - | 0 | - |
| `session_userId_shape` | 0 | - | 0 | - |
| `session_activeOrganizationId_shape` | 0 | - | 0 | - |
| `account_id_shape` | 0 | - | 0 | - |
| `account_userId_shape` | 0 | - | 0 | - |
| `account_accessTokenExpiresAt_instant` | 0 | - | 0 | - |
| `account_refreshTokenExpiresAt_instant` | 0 | - | 0 | - |
| `account_createdAt_instant` | 0 | - | 0 | - |
| `account_updatedAt_instant` | 0 | - | 0 | - |
| `verification_id_shape` | 0 | - | 0 | - |
| `verification_expiresAt_instant` | 0 | - | 0 | - |
| `verification_createdAt_instant` | 0 | - | 0 | - |
| `verification_updatedAt_instant` | 0 | - | 0 | - |
| `organization_id_shape` | 0 | - | 0 | - |
| `organization_createdAt_instant` | 0 | - | 0 | - |
| `member_id_shape` | 0 | - | 0 | - |
| `member_organizationId_shape` | 0 | - | 0 | - |
| `member_userId_shape` | 0 | - | 0 | - |
| `member_createdAt_instant` | 0 | - | 0 | - |
| `member_removedAt_instant` | 0 | - | 0 | - |
| `invitation_id_shape` | 0 | - | 0 | - |
| `invitation_organizationId_shape` | 0 | - | 0 | - |
| `invitation_expiresAt_instant` | 0 | - | 0 | - |
| `invitation_createdAt_instant` | 0 | - | 0 | - |
| `invitation_inviterId_shape` | 0 | - | 0 | - |
| `rateLimit_id_shape` | 0 | - | 0 | - |
| `session_expiresAt_afterCreation` | 0 | - | 0 | - |
| `verification_expiresAt_afterCreation` | 0 | - | 0 | - |
| `invitation_expiresAt_afterCreation` | 0 | - | 0 | - |
| `user_email_lower` | 0 | - | 0 | - |
| `invitation_email_lower` | 0 | - | 0 | - |
| `invitation_status_known` | 0 | - | 0 | - |
| `importUpload_id_encoded` | 0 | - | 0 | - |
| `importUpload_organizationId_encoded` | 0 | - | 0 | - |
| `importUpload_actorId_encoded` | 0 | - | 0 | - |
| `importUpload_actorName_encoded` | 0 | - | 0 | - |
| `importUpload_requestKey_encoded` | 0 | - | 0 | - |
| `importUpload_fileName_encoded` | 0 | - | 0 | - |
| `importUpload_headJson_encoded` | 0 | - | 0 | - |
| `importUpload_rowCount_encoded` | 0 | - | 0 | - |
| `importUpload_chunkCount_encoded` | 0 | - | 0 | - |
| `importUpload_createdAt_encoded` | 0 | - | 0 | - |
| `importDraft_id_encoded` | 0 | - | 0 | - |
| `importDraft_organizationId_encoded` | 0 | - | 0 | - |
| `importDraft_actorId_encoded` | 0 | - | 0 | - |
| `importDraft_actorName_encoded` | 0 | - | 0 | - |
| `importDraft_fileName_encoded` | 0 | - | 0 | - |
| `importDraft_headJson_encoded` | 0 | - | 0 | - |
| `importDraft_rowCount_encoded` | 0 | - | 0 | - |
| `importDraft_status_encoded` | 0 | - | 0 | - |
| `importDraft_importedBy_encoded` | 0 | - | 0 | - |
| `importDraft_importedAt_encoded` | 0 | - | 0 | - |
| `importDraft_revision_encoded` | 0 | - | 0 | - |
| `importDraft_needsAtStart_encoded` | 0 | - | 0 | - |
| `importDraft_choicesJson_encoded` | 0 | - | 0 | - |
| `importDraft_createdAt_encoded` | 0 | - | 0 | - |
| `importDraft_movesJson_encoded` | 0 | - | 0 | - |
| `importDraft_takenBackJson_encoded` | 0 | - | 0 | - |
| `importDraft_takenBackFrom_encoded` | 0 | - | 0 | - |
| `importDraft_saves_encoded` | 0 | - | 0 | - |
| `importDraft_draftUploadJson_encoded` | 0 | - | 0 | - |
| `importDraft_draftChange_encoded` | 0 | - | 0 | - |
| `importDraft_draftStanding_encoded` | 0 | - | 0 | - |
| `importDraft_status_known` | 0 | - | 0 | - |
| `importDraft_draftStanding_known` | 0 | - | 0 | - |
| `confirmPlan_organizationId_encoded` | 0 | - | 0 | - |
| `confirmPlan_commandId_encoded` | 0 | - | 0 | - |
| `confirmPlan_importId_encoded` | 0 | - | 0 | - |
| `confirmPlan_stagedAt_encoded` | 0 | - | 0 | - |
| `confirmPlan_seen_encoded` | 0 | - | 0 | - |
| `confirmPlan_shown_encoded` | 0 | - | 0 | - |
| `confirmPlan_planAt_encoded` | 0 | - | 0 | - |
| `confirmPlan_digest_encoded` | 0 | - | 0 | - |
| `confirmPlan_generation_encoded` | 0 | - | 0 | - |
| `confirmPlan_kept_encoded` | 0 | - | 0 | - |
| `confirmPlan_stagedAt_count` | 0 | - | 0 | - |
| `confirmPlan_kept_bit` | 0 | - | 0 | - |
| `importDraftFact_organizationId_encoded` | 0 | - | 0 | - |
| `importDraftFact_importId_encoded` | 0 | - | 0 | - |
| `importDraftFact_kind_encoded` | 0 | - | 0 | - |
| `importDraftFact_stream_encoded` | 0 | - | 0 | - |
| `importDraftFact_seq_encoded` | 0 | - | 0 | - |
| `importDraftFact_position_encoded` | 0 | - | 0 | - |
| `importDraftFact_payload_encoded` | 0 | - | 0 | - |
| `importDraftFact_kind_known` | 0 | - | 0 | - |
| `itemRow_organizationId_encoded` | 0 | - | 0 | - |
| `itemRow_item_encoded` | 0 | - | 0 | - |
| `itemRow_createdBy_encoded` | 0 | - | 0 | - |
| `itemRow_importId_encoded` | 0 | - | 0 | - |
| `itemRow_confirm_encoded` | 0 | - | 0 | - |
| `itemRow_sourceRow_encoded` | 0 | - | 0 | - |
| `itemRow_sourcePart_encoded` | 0 | - | 0 | - |
| `itemRow_fields_encoded` | 0 | - | 0 | - |
| `itemRow_version_encoded` | 0 | - | 0 | - |
| `itemRow_sourceRow_count` | 0 | - | 0 | - |
| `itemRow_sourcePart_count` | 0 | - | 0 | - |
| `itemRowCopy_organizationId_encoded` | 0 | - | 0 | - |
| `itemRowCopy_item_encoded` | 0 | - | 0 | - |
| `itemRowCopy_stream_encoded` | 0 | - | 0 | - |
| `itemRowCopy_seq_encoded` | 0 | - | 0 | - |
| `itemRowCopy_importId_encoded` | 0 | - | 0 | - |
| `itemRowCopy_confirm_encoded` | 0 | - | 0 | - |
| `itemRowCopy_replacedById_encoded` | 0 | - | 0 | - |
| `itemRowCopy_fields_encoded` | 0 | - | 0 | - |
| `itemRowCopy_version_encoded` | 0 | - | 0 | - |
| `itemRowCopy_replacedBy_encoded` | 0 | - | 0 | - |
| `itemRowCopy_restored_encoded` | 0 | - | 0 | - |
| `itemRowCopy_restored_bit` | 0 | - | 0 | - |
| `importOutcome_organizationId_encoded` | 0 | - | 0 | - |
| `importOutcome_importId_encoded` | 0 | - | 0 | - |
| `importOutcome_rowNumber_encoded` | 0 | - | 0 | - |
| `importOutcome_part_encoded` | 0 | - | 0 | - |
| `importOutcome_sku_encoded` | 0 | - | 0 | - |
| `importOutcome_name_encoded` | 0 | - | 0 | - |
| `importOutcome_outcome_encoded` | 0 | - | 0 | - |
| `importOutcome_reason_encoded` | 0 | - | 0 | - |
| `importOutcome_decidedBy_encoded` | 0 | - | 0 | - |
| `importOutcome_decidedByName_encoded` | 0 | - | 0 | - |
| `importOutcome_outcome_known` | 0 | - | 0 | - |
| `importOutcome_decidedBy_known` | 0 | - | 0 | - |
| `importOutcomeRow_organizationId_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_importId_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_rowNumber_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_part_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_sku_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_name_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_outcome_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_reason_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_decidedBy_encoded` | 0 | - | 0 | - |
| `importOutcomeRow_rowNumber_count` | 0 | - | 0 | - |
| `importOutcomeRow_part_count` | 0 | - | 0 | - |
| `importOutcomeRow_outcome_known` | 0 | - | 0 | - |
| `importSuggestion_id_encoded` | 0 | - | 0 | - |
| `importSuggestion_organizationId_encoded` | 0 | - | 0 | - |
| `importSuggestion_importId_encoded` | 0 | - | 0 | - |
| `importSuggestion_kind_encoded` | 0 | - | 0 | - |
| `importSuggestion_rowId_encoded` | 0 | - | 0 | - |
| `importSuggestion_rowNumber_encoded` | 0 | - | 0 | - |
| `importSuggestion_field_encoded` | 0 | - | 0 | - |
| `importSuggestion_fromValue_encoded` | 0 | - | 0 | - |
| `importSuggestion_toValue_encoded` | 0 | - | 0 | - |
| `importSuggestion_columnIndex_encoded` | 0 | - | 0 | - |
| `importSuggestion_madeBy_encoded` | 0 | - | 0 | - |
| `importSuggestion_model_encoded` | 0 | - | 0 | - |
| `importSuggestion_confidence_encoded` | 0 | - | 0 | - |
| `importSuggestion_basis_encoded` | 0 | - | 0 | - |
| `importSuggestion_askedById_encoded` | 0 | - | 0 | - |
| `importSuggestion_createdAt_encoded` | 0 | - | 0 | - |
| `importSuggestion_kind_known` | 0 | - | 0 | - |
| `importSuggestion_madeBy_known` | 0 | - | 0 | - |
| `importSuggestion_confidence_known` | 0 | - | 0 | - |
| `item_id_encoded` | 0 | - | 0 | - |
| `item_organizationId_encoded` | 0 | - | 0 | - |
| `item_sku_encoded` | 0 | - | 0 | - |
| `item_skuKey_encoded` | 0 | - | 0 | - |
| `item_name_encoded` | 0 | - | 0 | - |
| `item_description_encoded` | 0 | - | 0 | - |
| `item_category_encoded` | 0 | - | 0 | - |
| `item_uom_encoded` | 0 | - | 0 | - |
| `item_unitCost_encoded` | 0 | - | 0 | - |
| `item_quantityOnHand_encoded` | 0 | - | 0 | - |
| `item_reorderPoint_encoded` | 0 | - | 0 | - |
| `item_isActive_encoded` | 0 | - | 0 | - |
| `item_lotTracked_encoded` | 0 | - | 0 | - |
| `item_tags_encoded` | 0 | - | 0 | - |
| `item_firstReceivedOn_encoded` | 0 | - | 0 | - |
| `item_discontinuedOn_encoded` | 0 | - | 0 | - |
| `item_dimensions_encoded` | 0 | - | 0 | - |
| `item_vendors_encoded` | 0 | - | 0 | - |
| `item_importId_encoded` | 0 | - | 0 | - |
| `item_batchId_encoded` | 0 | - | 0 | - |
| `item_sourceRow_encoded` | 0 | - | 0 | - |
| `item_sourcePart_encoded` | 0 | - | 0 | - |
| `item_createdById_encoded` | 0 | - | 0 | - |
| `item_createdBy_encoded` | 0 | - | 0 | - |
| `item_createdAt_encoded` | 0 | - | 0 | - |
| `item_revision_encoded` | 0 | - | 0 | - |
| `item_updatedById_encoded` | 0 | - | 0 | - |
| `item_updatedBy_encoded` | 0 | - | 0 | - |
| `item_updatedAt_encoded` | 0 | - | 0 | - |
| `item_sku_format` | 0 | - | 0 | - |
| `item_skuKey_matches` | 0 | - | 0 | - |
| `item_category_known` | 0 | - | 0 | - |
| `item_uom_known` | 0 | - | 0 | - |
| `item_unitCost_decimal` | 0 | - | 0 | - |
| `item_quantityOnHand_count` | 0 | - | 0 | - |
| `item_reorderPoint_count` | 0 | - | 0 | - |
| `item_isActive_bit` | 0 | - | 0 | - |
| `item_lotTracked_bit` | 0 | - | 0 | - |
| `item_revision_count` | 0 | - | 0 | - |
| `item_discontinuedOn_inactive` | 0 | - | 0 | - |
| `importBatch_id_encoded` | 0 | - | 0 | - |
| `importBatch_organizationId_encoded` | 0 | - | 0 | - |
| `importBatch_importId_encoded` | 0 | - | 0 | - |
| `importBatch_confirmedById_encoded` | 0 | - | 0 | - |
| `importBatch_confirmedByName_encoded` | 0 | - | 0 | - |
| `importBatch_confirmedAt_encoded` | 0 | - | 0 | - |
| `importBatch_created_encoded` | 0 | - | 0 | - |
| `importBatch_updated_encoded` | 0 | - | 0 | - |
| `importBatch_already_encoded` | 0 | - | 0 | - |
| `importBatch_notImported_encoded` | 0 | - | 0 | - |
| `importBatch_takeBackId_encoded` | 0 | - | 0 | - |
| `importBatch_takenBackById_encoded` | 0 | - | 0 | - |
| `importBatch_takenBackByName_encoded` | 0 | - | 0 | - |
| `importBatch_takenBackAt_encoded` | 0 | - | 0 | - |
| `importBatch_removed_encoded` | 0 | - | 0 | - |
| `importBatch_restored_encoded` | 0 | - | 0 | - |
| `importBatch_kept_encoded` | 0 | - | 0 | - |
| `importBatch_takeBackId_together` | 0 | - | 0 | - |
| `importDecision_organizationId_encoded` | 0 | - | 0 | - |
| `importDecision_importId_encoded` | 0 | - | 0 | - |
| `importDecision_rowId_encoded` | 0 | - | 0 | - |
| `importDecision_decisionJson_encoded` | 0 | - | 0 | - |
| `importDecision_decidedById_encoded` | 0 | - | 0 | - |
| `importDecision_decidedByName_encoded` | 0 | - | 0 | - |
| `importDecision_updatedAt_encoded` | 0 | - | 0 | - |
| `importDecision_savedRevision_encoded` | 0 | - | 0 | - |
| `importDecision_lastSavedById_encoded` | 0 | - | 0 | - |
| `importDecision_lastSavedRevision_encoded` | 0 | - | 0 | - |
| `importDecision_draftHolds_encoded` | 0 | - | 0 | - |
| `importUploadChunk_organizationId_encoded` | 0 | - | 0 | - |
| `importUploadChunk_uploadId_encoded` | 0 | - | 0 | - |
| `importUploadChunk_seq_encoded` | 0 | - | 0 | - |
| `importUploadChunk_rowCount_encoded` | 0 | - | 0 | - |
| `importUploadChunk_rowsJson_encoded` | 0 | - | 0 | - |
| `importChunk_organizationId_encoded` | 0 | - | 0 | - |
| `importChunk_importId_encoded` | 0 | - | 0 | - |
| `importChunk_seq_encoded` | 0 | - | 0 | - |
| `importChunk_rowsJson_encoded` | 0 | - | 0 | - |
| `importChange_organizationId_encoded` | 0 | - | 0 | - |
| `importChange_importId_encoded` | 0 | - | 0 | - |
| `importChange_batchId_encoded` | 0 | - | 0 | - |
| `importChange_rowNumber_encoded` | 0 | - | 0 | - |
| `importChange_part_encoded` | 0 | - | 0 | - |
| `importChange_sku_encoded` | 0 | - | 0 | - |
| `importChange_field_encoded` | 0 | - | 0 | - |
| `importChange_fromValue_encoded` | 0 | - | 0 | - |
| `importChange_toValue_encoded` | 0 | - | 0 | - |
| `importChange_source_encoded` | 0 | - | 0 | - |
| `importChange_decidedBy_encoded` | 0 | - | 0 | - |
| `importChange_decidedByName_encoded` | 0 | - | 0 | - |
| `importChange_how_encoded` | 0 | - | 0 | - |
| `importChange_basis_encoded` | 0 | - | 0 | - |
| `importChange_confidence_encoded` | 0 | - | 0 | - |
| `importChange_createdAt_encoded` | 0 | - | 0 | - |
| `importChange_source_known` | 0 | - | 0 | - |
| `importChange_decidedBy_known` | 0 | - | 0 | - |
| `importChange_confidence_known` | 0 | - | 0 | - |
| `importWriteList_organizationId_encoded` | 0 | - | 0 | - |
| `importWriteList_importId_encoded` | 0 | - | 0 | - |
| `importWriteList_writeId_encoded` | 0 | - | 0 | - |
| `importWriteList_list_encoded` | 0 | - | 0 | - |
| `importWriteList_seq_encoded` | 0 | - | 0 | - |
| `importWriteList_piece_encoded` | 0 | - | 0 | - |
| `importWriteList_list_known` | 0 | - | 0 | - |
| `importReplaced_organizationId_encoded` | 0 | - | 0 | - |
| `importReplaced_importId_encoded` | 0 | - | 0 | - |
| `importReplaced_batchId_encoded` | 0 | - | 0 | - |
| `importReplaced_itemId_encoded` | 0 | - | 0 | - |
| `importReplaced_sourceRow_encoded` | 0 | - | 0 | - |
| `importReplaced_sourcePart_encoded` | 0 | - | 0 | - |
| `importReplaced_name_encoded` | 0 | - | 0 | - |
| `importReplaced_description_encoded` | 0 | - | 0 | - |
| `importReplaced_category_encoded` | 0 | - | 0 | - |
| `importReplaced_uom_encoded` | 0 | - | 0 | - |
| `importReplaced_unitCost_encoded` | 0 | - | 0 | - |
| `importReplaced_quantityOnHand_encoded` | 0 | - | 0 | - |
| `importReplaced_reorderPoint_encoded` | 0 | - | 0 | - |
| `importReplaced_isActive_encoded` | 0 | - | 0 | - |
| `importReplaced_lotTracked_encoded` | 0 | - | 0 | - |
| `importReplaced_tags_encoded` | 0 | - | 0 | - |
| `importReplaced_firstReceivedOn_encoded` | 0 | - | 0 | - |
| `importReplaced_discontinuedOn_encoded` | 0 | - | 0 | - |
| `importReplaced_dimensions_encoded` | 0 | - | 0 | - |
| `importReplaced_vendors_encoded` | 0 | - | 0 | - |
| `importReplaced_revision_encoded` | 0 | - | 0 | - |
| `importReplaced_updatedById_encoded` | 0 | - | 0 | - |
| `importReplaced_updatedBy_encoded` | 0 | - | 0 | - |
| `importReplaced_updatedAt_encoded` | 0 | - | 0 | - |
| `importReplaced_revisionAfter_encoded` | 0 | - | 0 | - |
| `importReplaced_restored_encoded` | 0 | - | 0 | - |
| `importReplaced_unitCost_decimal` | 0 | - | 0 | - |
| `importReplaced_restored_bit` | 0 | - | 0 | - |
| `projectionMarker_organizationId_encoded` | 0 | - | 0 | - |
| `projectionMarker_projection_encoded` | 0 | - | 0 | - |
| `projectionMarker_stream_encoded` | 0 | - | 0 | - |
| `projectionMarker_seq_encoded` | 0 | - | 0 | - |
| `projectionMarker_importId_encoded` | 0 | - | 0 | - |
| `importDecisionHistory_organizationId_encoded` | 0 | - | 0 | - |
| `importDecisionHistory_importId_encoded` | 0 | - | 0 | - |
| `importDecisionHistory_position_encoded` | 0 | - | 0 | - |
| `importDecisionHistory_memberId_encoded` | 0 | - | 0 | - |
| `importDecisionHistory_changeNumber_encoded` | 0 | - | 0 | - |
| `importDecisionHistory_latestChange_encoded` | 0 | - | 0 | - |
| `importDecisionHistory_payload_encoded` | 0 | - | 0 | - |
| `importDraftTakenBack_organizationId_encoded` | 0 | - | 0 | - |
| `importDraftTakenBack_importId_encoded` | 0 | - | 0 | - |
| `importDraftTakenBack_payload_encoded` | 0 | - | 0 | - |
| `confirmPlanPiece_organizationId_encoded` | 0 | - | 0 | - |
| `confirmPlanPiece_commandId_encoded` | 0 | - | 0 | - |
| `confirmPlanPiece_kind_encoded` | 0 | - | 0 | - |
| `confirmPlanPiece_position_encoded` | 0 | - | 0 | - |
| `confirmPlanPiece_payload_encoded` | 0 | - | 0 | - |
| `confirmPlanPiece_kind_known` | 0 | - | 0 | - |
| `confirmPlanPiece_position_count` | 0 | - | 0 | - |
| `importFileRow_organizationId_encoded` | 0 | - | 0 | - |
| `importFileRow_importId_encoded` | 0 | - | 0 | - |
| `importFileRow_fileName_encoded` | 0 | - | 0 | - |
| `importBatchRow_organizationId_encoded` | 0 | - | 0 | - |
| `importBatchRow_id_encoded` | 0 | - | 0 | - |
| `importBatchRow_importId_encoded` | 0 | - | 0 | - |
| `importBatchRow_confirmedById_encoded` | 0 | - | 0 | - |
| `importBatchRow_confirmedByName_encoded` | 0 | - | 0 | - |
| `importBatchRow_confirmedAt_encoded` | 0 | - | 0 | - |
| `importBatchRow_created_encoded` | 0 | - | 0 | - |
| `importBatchRow_updated_encoded` | 0 | - | 0 | - |
| `importBatchRow_already_encoded` | 0 | - | 0 | - |
| `importBatchRow_notImported_encoded` | 0 | - | 0 | - |
| `importBatchRow_takeBackId_encoded` | 0 | - | 0 | - |
| `importBatchRow_takeBackChange_encoded` | 0 | - | 0 | - |
| `importBatchRow_takenBackById_encoded` | 0 | - | 0 | - |
| `importBatchRow_takenBackByName_encoded` | 0 | - | 0 | - |
| `importBatchRow_takenBackAt_encoded` | 0 | - | 0 | - |
| `importBatchRow_removed_encoded` | 0 | - | 0 | - |
| `importBatchRow_restored_encoded` | 0 | - | 0 | - |
| `importBatchRow_kept_encoded` | 0 | - | 0 | - |
| `importBatchRow_created_count` | 0 | - | 0 | - |
| `importBatchRow_updated_count` | 0 | - | 0 | - |
| `importBatchRow_already_count` | 0 | - | 0 | - |
| `importBatchRow_notImported_count` | 0 | - | 0 | - |
| `importBatchRow_removed_count` | 0 | - | 0 | - |
| `importBatchRow_restored_count` | 0 | - | 0 | - |
| `importBatchRow_kept_count` | 0 | - | 0 | - |
| `importBatchRow_created_together` | 0 | - | 0 | - |
| `importBatchRow_takeBackId_together` | 0 | - | 0 | - |
| `importBatchRow_removed_together` | 0 | - | 0 | - |
| `importChangeRow_organizationId_encoded` | 0 | - | 0 | - |
| `importChangeRow_importId_encoded` | 0 | - | 0 | - |
| `importChangeRow_batch_encoded` | 0 | - | 0 | - |
| `importChangeRow_rowNumber_encoded` | 0 | - | 0 | - |
| `importChangeRow_part_encoded` | 0 | - | 0 | - |
| `importChangeRow_sku_encoded` | 0 | - | 0 | - |
| `importChangeRow_field_encoded` | 0 | - | 0 | - |
| `importChangeRow_how_encoded` | 0 | - | 0 | - |
| `importChangeRow_change_encoded` | 0 | - | 0 | - |
| `importChangeRow_decidedByName_encoded` | 0 | - | 0 | - |
| `importChangeRow_at_encoded` | 0 | - | 0 | - |
| `importChangeRow_rowNumber_count` | 0 | - | 0 | - |
| `importChangeRow_part_count` | 0 | - | 0 | - |
| `importLineRow_organizationId_encoded` | 0 | - | 0 | - |
| `importLineRow_id_encoded` | 0 | - | 0 | - |
| `importLineRow_actorId_encoded` | 0 | - | 0 | - |
| `importLineRow_actorName_encoded` | 0 | - | 0 | - |
| `importLineRow_action_encoded` | 0 | - | 0 | - |
| `importLineRow_detail_encoded` | 0 | - | 0 | - |
| `importLineRow_createdAt_encoded` | 0 | - | 0 | - |
