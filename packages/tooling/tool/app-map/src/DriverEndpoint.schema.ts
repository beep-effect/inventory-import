/**
 * The loopback debugging address of the recording browser, published so one driver can act inside the guarded
 * browser instead of opening its own.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The port and path Chrome wrote to its profile
 *
 * **Details**
 *
 * They are the two lines Chrome writes to `DevToolsActivePort` in its profile once its debugging port is open. The
 * first line is the port Chrome chose for `--remote-debugging-port=0`, the second the path of the browser's
 * WebSocket. Nothing else is read from the profile.
 *
 * @see {@link DevToolsActivePort.Encoded} for the `port` and `path` fields
 * @category models
 */
export class DevToolsActivePort extends S.Opaque<DevToolsActivePort, { readonly brand: unique symbol }>()(
  S.Struct({
    port: S.FiniteFromString.pipe(
      S.decodeTo(S.Int.check(S.isBetween({ minimum: 1, maximum: 65535 }, { expected: "a port Chrome opened" }))),
      S.annotateKey({ description: "The port Chrome chose" })
    ),
    path: S.String.check(
      S.isPattern(/^\/devtools\/browser\/[0-9a-f-]+$/, { expected: "the browser's DevTools WebSocket path" })
    ).pipe(S.annotateKey({ description: "The path of the browser's DevTools WebSocket" }))
  }).pipe($I.annotate("DevToolsActivePort", { description: "The port and path Chrome wrote to its profile" }))
) {}

export declare namespace DevToolsActivePort {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link DevToolsActivePort} for the schema that checks input fields such as `port` and `path`
   * @category models
   */
  export interface Encoded {
    readonly port: string
    readonly path: string
  }
}

/**
 * Where a driver attaches to the recording browser
 *
 * **Details**
 *
 * Both addresses are on 127.0.0.1 and live only as long as the recording browser: the port closes with it.
 *
 * @see {@link DriverEndpoint.Encoded} for the `cdpUrl` and `webSocketUrl` fields
 * @category models
 */
export class DriverEndpoint extends S.Opaque<DriverEndpoint, { readonly brand: unique symbol }>()(
  S.Struct({
    cdpUrl: S.URLFromString.pipe(
      S.annotateKey({ description: "The loopback address a CDP client attaches to, such as attach --cdp=<cdpUrl>" })
    ),
    webSocketUrl: S.URLFromString.pipe(S.annotateKey({ description: "The browser's own DevTools WebSocket" }))
  }).pipe($I.annotate("DriverEndpoint", { description: "Where a driver attaches to the recording browser" }))
) {}

export declare namespace DriverEndpoint {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link DriverEndpoint} for the schema that checks the `cdpUrl` and `webSocketUrl` fields
   * @category models
   */
  export interface Encoded {
    readonly cdpUrl: string
    readonly webSocketUrl: string
  }
}

/**
 * The published driver endpoint, as one JSON line
 *
 * **Details**
 *
 * It is the line `map capture --driver-endpoint` prints on standard output once recording starts.
 *
 * @see {@link DriverEndpointReceipt.Encoded} for the driver endpoint receipt supplied as a string
 * @category models
 */
export const DriverEndpointReceipt = S.fromJsonString(
  S.Struct({
    driverEndpoint: DriverEndpoint.pipe(S.annotateKey({ description: "Where a driver attaches" }))
  })
).pipe($I.annotate("DriverEndpointReceipt", { description: "The published driver endpoint, as one JSON line" }))
export type DriverEndpointReceipt = typeof DriverEndpointReceipt.Type

export declare namespace DriverEndpointReceipt {
  /**
   * The receipt's JSON text.
   *
   * @see {@link DriverEndpointReceipt} for the schema that checks the driver endpoint receipt supplied as a string
   * @category models
   */
  export type Encoded = string
}
