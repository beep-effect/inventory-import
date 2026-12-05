/** Ciphertext transport for private staging rehearsal Workflows. @packageDocumentation */
import type { D1Database } from "@cloudflare/workers-types"

const refused = (message: string) => Promise.reject(new Error(message))

// Ciphertext is ASCII. Keeping it outside Workflow input/output also covers objects larger
// than the provider's 1 MiB event limit. These two buffers have no application bindings.
const partSize = 64 * 1024
const maxCapsuleBytes = 16 * 1024 * 1024
const hash = async (value: string): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("")

/** Store encrypted parts under their content digest in the source transfer buffer. */
export const storeCapsule = async (db: D1Database, envelope: string) => {
  if (envelope.length === 0 || envelope.length > maxCapsuleBytes) return refused("Capsule exceeds the transfer budget.")
  const capsuleSha256 = await hash(envelope)
  const parts = Math.ceil(envelope.length / partSize)
  const insert = db.prepare(
    "INSERT INTO rehearsal_capsule (digest, part, payload) VALUES (?, ?, ?) ON CONFLICT(digest, part) DO NOTHING"
  )
  for (let start = 0; start < parts; start += 8) {
    const count = Math.min(8, parts - start)
    await db.batch(
      Array.from({ length: count }, (_, offset) => {
        const part = start + offset
        return insert.bind(capsuleSha256, part, envelope.slice(part * partSize, (part + 1) * partSize))
      })
    )
  }
  // An earlier partial transfer may already own a part. Publish the receipt only after readback.
  await readCapsule(db, capsuleSha256)
  return { capsuleSha256, parts }
}

const partCount = async (db: D1Database, digest: string) => {
  const stats = await db
    .prepare("SELECT COUNT(*) AS parts, SUM(length(payload)) AS bytes FROM rehearsal_capsule WHERE digest = ?")
    .bind(digest)
    .first<{ parts: number; bytes: number | null }>()
  if (!stats?.bytes || stats.bytes > maxCapsuleBytes || stats.parts !== Math.ceil(stats.bytes / partSize)) {
    return refused("Incomplete capsule in the isolated transfer buffer.")
  }
  return stats.parts
}

const orderedParts = async (db: D1Database, digest: string, parts: number) => {
  const payload: Array<string> = []
  for (let start = 0; start < parts; start += 8) {
    const page = await db
      .prepare("SELECT part, payload FROM rehearsal_capsule WHERE digest = ? AND part >= ? AND part < ? ORDER BY part")
      .bind(digest, start, start + 8)
      .all<{ part: number; payload: string }>()
    for (const row of page.results) {
      if (row.part !== payload.length || row.payload.length > partSize)
        return refused("Capsule parts are out of order.")
      payload.push(row.payload)
    }
  }
  return payload
}

/** Check completeness and content integrity when loading an isolated transfer. */
export const readCapsule = async (db: D1Database, digest: string) => {
  if (!/^[a-f0-9]{64}$/.test(digest)) return refused("Invalid capsule digest.")
  const parts = await partCount(db, digest)
  const payload = await orderedParts(db, digest, parts)
  const value = payload.join("")
  if (payload.length !== parts || (await hash(value)) !== digest)
    return refused("Capsule content differs from its receipt.")
  return value
}
