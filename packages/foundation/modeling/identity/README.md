# @beep/identity

A package creates its composer with `Identity.make` in `src/internal/identity.ts`.
The composer supplies `id` for a declaration key, `annotate` for a schema, and
`named` for an annotation record. Each name is qualified by the package name.

See the [identity standard](../../../../docs/standards/identity.md) for the three verbs and their uses.
