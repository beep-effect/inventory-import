/**
 * Which failures of a model's live read may pass: the transport's, and a read that was behind. Both halves of the
 * model's seam read it, the watch of one key (`Model.atoms.ts`) and the factory (`Model.runtime.ts`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as RpcClientError from "effect/rpc/RpcClientError"

import { ConsistencyTimeout } from "./ConsistencyTimeout.schema.ts"

/**
 * Whether a live read that ended in `error` may be opened again with a different answer: any failure of the RPC
 * client (its last reconnect failed, a socket, an HTTP failure under it, the edge's status), and a read that was
 * behind. The protocol has already reconnected it for about 21 seconds (node_modules/@alchemy.run/domain/src/Api.ts,
 * `protocolWebSocket`: eight tries in a row, 200 ms doubling to 5 s), so this is the longer drop. Session
 * re-confirmation is handled by the watch before this policy sees a failure.
 *
 * @category predicates
 */
export const liveReadMayPass = (error: unknown): boolean =>
  S.is(RpcClientError.RpcClientError)(error) || S.is(ConsistencyTimeout)(error)
