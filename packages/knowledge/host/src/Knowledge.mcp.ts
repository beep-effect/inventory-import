/**
 * The read-only knowledge MCP route on the site Worker. Not built yet: it mounts nothing.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"

/**
 * Where the knowledge MCP route answers.
 *
 * @category constants
 */
export const knowledgeMcpPath = "/knowledge/mcp"

/**
 * The knowledge MCP route, mounting nothing yet.
 *
 * @category layers
 */
export const KnowledgeMcp = HttpRouter.use(() => Effect.void)
