/**
 * Where a page reaches the models on the site's own origin, written once for the server that forwards
 * (src/server/Models.service.ts, src/server/Model.route.ts) and the page that sends (src/web/Runtime/Models.runtime.ts).
 * Like the browser's telemetry, it lives beside `v1`, not in it: the models are not this API's to version.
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
