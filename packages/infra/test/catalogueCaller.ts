/**
 * Local test entry point for exercising the private Git service binding.
 *
 * @packageDocumentation
 */

interface Bindings {
  readonly HISTORY: { readonly catalogue: (call: unknown) => Promise<unknown> }
}

/** Proxy the test fixture through the same RPC transport the model uses. @category constants */
export default {
  async fetch(request: Request, env: Bindings) {
    return Response.json(await env.HISTORY.catalogue(await request.json()))
  }
}
