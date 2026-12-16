---
type: Reference
title: Private staging model restore rehearsal
description: Source and destination deployment composition, object inventory, ciphertext transfer and acceptance evidence for the staging operator.
---

# Private staging model restore rehearsal

SECURITY_AUDIT (2) owns this operation. The [D1 rehearsal receipt](2026-12-05-staging-restore-rehearsal.md) covers the isolated database. The model rehearsal uses two account-local management Workflows and an inert destination Worker. Record the hosted review, exact reviewed commit and synthetic workerd results before scheduling a source Worker rollout. Inventory the active source version again immediately before that rollout.

## Source and destination artifacts

Select [the capture overlay](../../../apps/model/src/internal/rehearsalSource.ts) as the maintenance build's Wrangler main module. Bind the Wrangler alias `./rehearsalSourceArtifact.ts` to the absolute main-module path of the exact native artifact currently serving on the legacy Worker. Keep its sibling modules adjacent. Without the alias, the checked-in placeholder refuses to initialize the Worker. The overlay re-exports the original default and named exports, overriding only `Catalog.Domain` and `Usage.Domain` with their capture subclasses. Preserve the original modules, bindings, compatibility flags, migrations, triggers, class names, namespaces and routing settings. Check the physical namespace IDs and Worker version before and after. Keep the previous version available. A change to a namespace, bound database or existing export stops rollout.

In the isolated account, use [the inert destination module](../../../apps/model/src/internal/rehearsalDestination.ts) on a dedicated Worker. Declare its two SQLite classes, `CatalogRehearsalTarget` and `UsageRehearsalTarget`. Give this Worker only its rehearsal bindings. Leave it disconnected from the app, D1, routes, Workflows that process business events and schedules. The target records bytes and checks readback. The encrypted capsule preserves the source native alarm time while the target alarm stays disarmed.

Use the [capture Workflow entry](../../../apps/model/src/internal/rehearsalCaptureWorkflow.ts) for the source operator Worker and the [restore Workflow entry](../../../apps/model/src/internal/rehearsalRestoreWorkflow.ts) for the isolated operator Worker. Each exports only its own Workflow class. Its default export is empty. Disable workers.dev and preview URLs and configure no routes or schedules on either operator. Bind `Catalog` and `Usage` to that side's two model classes. Invoke the Workflow through the Cloudflare management API with the corresponding account's operator credential. Record the two distinct account identities and the binding identities in the operator's private inventory.

## Bindings for one run

The protected operator and its corresponding model Worker share the same role (`REHEARSAL_ROLE`, either `source` or `destination`), run ID, expiry in epoch milliseconds, model Worker's account ID and script name. Their binding names are `REHEARSAL_RUN_ID`, `REHEARSAL_EXPIRES_AT`, `REHEARSAL_ACCOUNT_ID` and `REHEARSAL_WORKER_NAME`. Both sides of one run, source and destination, carry the same `REHEARSAL_RUN_ID` and `REHEARSAL_EXPIRES_AT`: the expiry is part of the capsule's associated data, so a capsule sealed under one expiry fails authentication when opened under another. A permit binds the operation, run, logical name, class, physical object, account and script. Each role gets an independently generated 32-byte authorization secret in `REHEARSAL_AUTHORIZATION_SECRET`. Only the two model Workers receive `REHEARSAL_ENCRYPTION_SECRET`, a third independent 32-byte value. Encode each secret as unpadded base64url. Deliver secrets through the approved vault and provider secret bindings.

Give each operator its own private D1 transfer buffer as `REHEARSAL_CAPSULES`. Confirm both buffer IDs differ from the live and restored application databases. Each buffer has this single table.

```sql
CREATE TABLE rehearsal_capsule (
  digest TEXT NOT NULL,
  part INTEGER NOT NULL CHECK (part >= 0),
  payload TEXT NOT NULL CHECK (length(payload) BETWEEN 1 AND 65536),
  PRIMARY KEY (digest, part)
);
```

Independently review the native SQLite schema of the deployed Alchemy version. Compute its fingerprints with the [storage module](../../../apps/model/src/internal/rehearsalStorage.ts) on trusted schema fixtures. Set the destination operator's comma-separated `CATALOG_REVIEWED_SCHEMA_DIGESTS` and `USAGE_REVIEWED_SCHEMA_DIGESTS` to the approved digests for each model. A capture receipt supplies evidence for comparison only. A missing schema variant requires review before adding it.

## One transfer per object

1. Page both legacy namespaces to exhaustion. Keep a private manifest of model, stable logical name, physical source ID and whether Cloudflare reports stored data. Resolve names using the model directory, consumer histories and deployment inventory. Run the source Workflow with `operation: "identify"`, `runId`, `model` and up to 128 candidate `names`. It returns the corresponding physical IDs in order using `idFromName` without accessing the objects. Join those IDs to the paginated source list before requesting any capture. Physical IDs are specific to the namespace. A missing name or duplicate mapping blocks the model receipt.
2. Create one source Workflow instance with `operation: "capture"`, `runId`, `model`, `logicalName` and `sourceObjectId`. Use a deterministic instance ID for each run, role and manifest entry, and resume the same instance after a disconnect. Keep names and provider IDs out of public logs. A capture compares the source bookmark and native alarm on both sides of the read. It writes encrypted parts to the source buffer. The Workflow returns its bookmark, alarm time, row counts, schema hash, capsule SHA-256 and part count.
3. At the operator, read `part,payload` from the source buffer for the receipted digest, in ascending part order, using a bound parameter. Require exactly the contiguous range from zero through the receipted count minus one. Compute SHA-256 over the concatenated ASCII ciphertext and compare it with the receipt. Copy those same encrypted rows to the isolated buffer using parameterized inserts, preserving digest and ordinal. A retry may retain an identical part. A conflicting part requires investigation. Each Cloudflare request uses the credential scoped to the receiving account. The Workflows transfer only ciphertext and neither holds the peer's API credential.
4. Create the destination Workflow instance with `operation: "restore"`, `runId`, `model`, `logicalName`, `schemaSha256` and `capsuleSha256`. It independently checks the approved schema list and buffer digest. The permit binds the exact destination object, encrypted capsule and schema. The object writes to fresh storage in one transaction, compares the full readback and syncs. A matching retry can report `already-restored`. A different nonempty destination is a failed rehearsal.
5. Join every source receipt to one verified destination by model and logical name. Reconcile stored-object coverage, KV entries, SQL rows and schemas, pending callbacks, held native alarms, and a second paginated inventory. Retain per-object evidence privately and publish only aggregate counts and discrepancies. Account for source changes during the rehearsal. An object that exceeds the bounded capture or has an unsupported value, schema or missing name remains an explicit failure. No skipped object counts as a pass.

The two model receipts and D1 receipt establish rehearsal evidence. A final cutover still requires quiescing writes, draining pending work, a new common checkpoint, restore and state adoption, application checks, and a separately identified deployment job and checked commit under the [staging cutover plan](../PLAN.md#staging-cutover).
