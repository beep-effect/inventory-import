/**
 * Defines the same-origin prefix the browser uses for model calls and live reads. The forwarding route and the
 * browser share it so their addresses agree. Each model owns the path beneath that prefix and its versioning.
 *
 * @packageDocumentation
 */

/**
 * The forwarding route's prefix: `/api/model/<model>/member` (`/api/model/usage/member`), and a live read's address
 * under it. Past this prefix, a path is the model Worker's own (`HostedModel.memberPath`).
 *
 * @category constants
 */
export const modelRoutePrefix = "/api/model"

/**
 * Query parameter carrying the member whose page opened a live read.
 *
 * @category constants
 */
export const modelLiveMemberParam = "member"
