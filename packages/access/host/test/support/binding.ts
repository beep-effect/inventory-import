/**
 * A D1 binding that never reaches a database, for the stores' fast tests: every statement prepared on it answers the
 * same way, with no rows ({@link emptyClient}) or by failing ({@link failingClient}) as D1 does when it cannot be
 * reached. {@link D1Client.D1Client} over it is what the stores' Drizzle reads run on.
 *
 * @packageDocumentation
 */

import * as D1Client from "@effect/sql-d1/D1Client"
import * as Layer from "effect/Layer"
import type * as SqlClient from "effect/sql/SqlClient"

import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types"
import type { Mock } from "vitest"
import { vi } from "vitest"

/** How the binding answers: a statement's rows (`all`), its rows as arrays (`raw`), and a batch. */
interface Answers {
  readonly all: Mock
  readonly raw: Mock
  readonly batch: Mock
}

/** `D1Client` and `SqlClient` over a binding whose every statement answers as `answers` says. */
const clientOver = (answers: Answers): Layer.Layer<D1Client.D1Client | SqlClient.SqlClient> => {
  const prepared: D1PreparedStatement = {
    bind: vi.fn(() => prepared),
    first: answers.all,
    run: answers.all,
    all: answers.all,
    raw: answers.raw
  }
  // Not annotated: D1Client takes it as a D1Database, and the alpha-only `dump` it still names is never called.
  const db = {
    prepare: vi.fn(() => prepared),
    batch: answers.batch,
    exec: vi.fn(),
    withSession: vi.fn(),
    dump: vi.fn<D1Database["dump"]>()
  }
  return D1Client.layer({ db }).pipe(Layer.orDie)
}

/** A database where every statement answers with no rows. */
export const emptyClient: Layer.Layer<D1Client.D1Client | SqlClient.SqlClient> = clientOver({
  all: vi.fn().mockResolvedValue({ results: [], success: true, meta: {} }),
  raw: vi.fn().mockResolvedValue([]),
  batch: vi.fn().mockResolvedValue([])
})

/** A database where every statement and batch fails with `cause`, as D1 does when it cannot be reached. */
export const failingClient = (cause: unknown): Layer.Layer<D1Client.D1Client | SqlClient.SqlClient> =>
  clientOver({
    all: vi.fn().mockRejectedValue(cause),
    raw: vi.fn().mockRejectedValue(cause),
    batch: vi.fn().mockRejectedValue(cause)
  })
