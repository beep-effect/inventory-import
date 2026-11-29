/**
 * The runtime used to read files and restore saved progress in the browser.
 * The one thing a reader must not break: use the API runtime here so Cancel can interrupt the fiber it started.
 *
 * @packageDocumentation
 */
import { appRuntime } from "./Api.runtime.ts"

/**
 * The browser's runtime for work that is not an API call: reading a chosen file, restoring saved progress. It is the
 * same runtime as the API client's (`appRuntime`), so a fiber started here can be interrupted from anywhere (Cancel)
 * and Effect DevTools, when switched on in development, has one connection for the tab.
 */
export const browserRuntime = appRuntime
