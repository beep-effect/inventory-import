/**
 * The filtered loopback address of the recording driver, published so one driver can act inside the guarded
 * browser instead of opening its own.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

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
    webSocketUrl: S.URLFromString.pipe(S.annotateKey({ description: "The filtered relay's WebSocket" }))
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
