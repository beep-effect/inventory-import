/**
 * The deployed model Worker accepts calls through the site's service binding. It has no public hostname or route.
 * During local development it listens on port 1338 so the site can use Alchemy’s default port.
 *
 * @packageDocumentation
 */

/**
 * Disables the public Worker address and reserves its local development port.
 *
 * @category constants
 */
export const address = { workersDev: false, dev: { port: 1338 } } as const
