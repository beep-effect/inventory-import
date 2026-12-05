/**
 * Account-local operator Workflows for the staging rehearsal. The Cloudflare management API is their only caller.
 * Each deployment exports one role and binds its two model namespaces. Workflow results identify encrypted capsules held in each account’s private transfer buffer.
 *
 * @packageDocumentation
 */

import { type WorkflowEvent, WorkflowEntrypoint, type WorkflowStep } from "cloudflare:workers"

import type { D1Database } from "@cloudflare/workers-types"

import { readCapsule, storeCapsule } from "./rehearsalCapsules.ts"
import type { RehearsalCaptureReceipt, RehearsalRestoreReceipt } from "./rehearsalEntrypoints.ts"
import { type RehearsalScope, signRehearsalRequest } from "./rehearsalEnvelope.ts"

type Model = "Catalog" | "Usage"

interface ObjectRequest {
  readonly runId: string
  readonly model: Model
  readonly logicalName: string
}

interface IdentifyRequest {
  readonly operation: "identify"
  readonly runId: string
  readonly model: Model
  readonly names: ReadonlyArray<string>
}

interface CaptureRequest extends ObjectRequest {
  readonly sourceObjectId: string
}

interface RestoreRequest extends ObjectRequest {
  readonly schemaSha256: string
  readonly capsuleSha256: string
}

interface SnapshotObject {
  captureRehearsal(request: { scope: RehearsalScope; token: string }): Promise<RehearsalCaptureReceipt>
  restoreRehearsal(request: {
    scope: RehearsalScope
    token: string
    envelope: string
    schemaSha256: string
  }): Promise<RehearsalRestoreReceipt>
}

interface ModelNamespace {
  idFromName(name: string): { toString(): string }
  getByName(name: string): SnapshotObject
}

interface OperatorBindings {
  readonly REHEARSAL_CAPSULES: D1Database
  readonly Catalog: ModelNamespace
  readonly Usage: ModelNamespace
  readonly REHEARSAL_ROLE: "source" | "destination"
  readonly REHEARSAL_ACCOUNT_ID: string
  readonly REHEARSAL_WORKER_NAME: string
  readonly REHEARSAL_RUN_ID: string
  readonly REHEARSAL_EXPIRES_AT: string
  readonly REHEARSAL_AUTHORIZATION_SECRET: string
}

interface DestinationBindings extends OperatorBindings {
  readonly CATALOG_REVIEWED_SCHEMA_DIGESTS: string
  readonly USAGE_REVIEWED_SCHEMA_DIGESTS: string
}

const refused = (reason: string) => Promise.reject(new Error(reason))

const address = (env: OperatorBindings, role: OperatorBindings["REHEARSAL_ROLE"], request: ObjectRequest) => {
  if (
    env.REHEARSAL_ROLE !== role ||
    env.REHEARSAL_RUN_ID !== request.runId ||
    (request.model !== "Catalog" && request.model !== "Usage") ||
    typeof request.logicalName !== "string" ||
    request.logicalName.length === 0 ||
    new TextEncoder().encode(request.logicalName).length > 1024
  )
    return undefined
  const namespace = request.model === "Catalog" ? env.Catalog : env.Usage
  const scope = { model: request.model, logicalName: request.logicalName, runId: request.runId }
  const run = {
    runId: env.REHEARSAL_RUN_ID,
    expiresAt: Number(env.REHEARSAL_EXPIRES_AT),
    authorizationSecret: env.REHEARSAL_AUTHORIZATION_SECRET
  }
  const binding = {
    accountId: env.REHEARSAL_ACCOUNT_ID,
    workerName: env.REHEARSAL_WORKER_NAME,
    objectId: namespace.idFromName(request.logicalName).toString()
  }
  return { scope, run, binding, namespace }
}

/** Reads one inventoried, named source object. Only its ciphertext and verification metadata leave the object. */
export class CaptureStagingObject extends WorkflowEntrypoint<OperatorBindings, CaptureRequest | IdentifyRequest> {
  override async run(event: Readonly<WorkflowEvent<CaptureRequest | IdentifyRequest>>, step: WorkflowStep) {
    // idFromName derives the provider ID without opening, creating, or waking the object.
    // Resolve candidates privately, then reconcile them against the paginated source inventory.
    if ("operation" in event.payload) {
      const { operation, model, names, runId } = event.payload
      if (operation !== "identify" || !Array.isArray(names) || names.length === 0 || names.length > 128) {
        return refused("Name resolution accepts between one and 128 candidates.")
      }
      const ids: Array<string> = []
      for (const logicalName of names) {
        const candidate = address(this.env, "source", { runId, model, logicalName })
        if (!candidate || !Number.isSafeInteger(candidate.run.expiresAt) || Date.now() >= candidate.run.expiresAt) {
          return refused("Name resolution requires the active source run.")
        }
        ids.push(candidate.binding.objectId)
      }
      return { ids }
    }
    const request = event.payload
    const target = address(this.env, "source", request)
    if (!target || target.binding.objectId !== request.sourceObjectId) {
      return refused("The source name must derive the inventoried physical object ID in this run.")
    }
    return step.do("Capture inventoried object", async () => {
      const token = await signRehearsalRequest(target.run, target.scope, {
        operation: "capture",
        binding: target.binding
      })
      const { envelope, ...receipt } = await target.namespace
        .getByName(request.logicalName)
        .captureRehearsal({ scope: target.scope, token })
      const stored = await storeCapsule(this.env.REHEARSAL_CAPSULES, envelope)
      return { ...receipt, ...stored }
    })
  }
}

/** Restores one authenticated capsule into the isolated namespace, after independent schema approval. */
export class RestoreStagingObject extends WorkflowEntrypoint<DestinationBindings, RestoreRequest> {
  override async run(
    event: Readonly<WorkflowEvent<RestoreRequest>>,
    step: WorkflowStep
  ): Promise<RehearsalRestoreReceipt> {
    const request = event.payload
    const target = address(this.env, "destination", request)
    const approved =
      request.model === "Catalog" ? this.env.CATALOG_REVIEWED_SCHEMA_DIGESTS : this.env.USAGE_REVIEWED_SCHEMA_DIGESTS
    if (
      !target ||
      !/^[a-f0-9]{64}$/.test(request.schemaSha256) ||
      !approved?.split(",").includes(request.schemaSha256)
    ) {
      return refused("The destination requires a reviewed schema digest for this model and run.")
    }
    return step.do("Restore and verify isolated object", async () => {
      const envelope = await readCapsule(this.env.REHEARSAL_CAPSULES, request.capsuleSha256)
      const token = await signRehearsalRequest(target.run, target.scope, {
        operation: "restore",
        binding: target.binding,
        schemaSha256: request.schemaSha256,
        envelope
      })
      return target.namespace.getByName(request.logicalName).restoreRehearsal({
        scope: target.scope,
        token,
        schemaSha256: request.schemaSha256,
        envelope
      })
    })
  }
}
