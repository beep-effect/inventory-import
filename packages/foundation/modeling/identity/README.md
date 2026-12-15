# @beep/identity

A package creates its composer with `Identity.make` in `src/internal/identity.ts`.
The composer supplies `id` for a declaration key, `annotate` for a schema, and
`named` for an annotation record. Use `$I.requestContext("Actor", "CurrentActor")` for the persisted
segment and class name of a request context. Each key starts with the package name.

See the [identity standard](../../../../docs/standards/identity.md) for the four verbs and their uses.
