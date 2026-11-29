/**
 * Types for the scan that keeps test identity out of the production Worker bundle.
 * The one thing a reader must not break: report the markers in list order, regardless of where they occur.
 *
 * @packageDocumentation
 */

/** The strings that must not appear in the Worker's production bundle: each is carried by a test-only Layer. */
export declare const markers: ReadonlyArray<string>

/** The markers `text` holds, in the list's order: none for a bundle file that may be deployed. */
export declare function markersIn(text: string): ReadonlyArray<string>
