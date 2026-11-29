// The names `infra setup` goes by: the files of `op://` references, the variables and items in them, the repository
// and production's zone, and the variables that would outrank a profile or a reference.
import * as A from "effect/Array"
import type { SetupSize } from "../InfraSetup.task.ts"

/** The file of `op://` references, from the repository's root. */
export const opEnvFile = "packages/infra/env/op.env"

/**
 * The owner's own references, from the repository's root: a file git ignores, so the names of his vault and items
 * stay out of the repository. It may name the second account's token and id.
 */
export const localEnvFile = "packages/infra/env/op.env.local"

/** The variable, in `op.env.local`, of an account-owned API token for the previews' account. */
export const previewTokenName = "PREVIEW_CLOUDFLARE_API_TOKEN"

/** The variable, in `op.env.local`, of the previews' account id. */
export const previewAccountIdName = "PREVIEW_CLOUDFLARE_ACCOUNT_ID"

/**
 * What a token must be allowed in the previews' account for a deploy there: the same list the repository's stack
 * gives the token it makes (`account` in `packages/infra/src/GitHub.stack.ts`, itself unverified until a first
 * apply). Kept in step by hand: nothing in the tooling may import the stack.
 */
export const previewTokenNeeds: ReadonlyArray<string> = [
  "Account Settings Read",
  "Workers Scripts Write",
  "D1 Write",
  "Secrets Store Write",
  "Workers Tail Read"
]

/** The repository's stack, from the repository's root. */
export const repositoryStack = "packages/infra/src/GitHub.stack.ts"

/** The variable every preview's test accounts take their password from. */
export const previewPasswordName = "PREVIEW_TEST_ACCOUNT_PASSWORD"

/** The variable production's model key comes from. */
export const modelKeyName = "OPENROUTER_API_KEY"

/**
 * The variable of the emails that may open a preview, which the repository's stack writes to the `preview`
 * environment (`previewAccessVariable` in `@beep/infra`, kept in step by hand: tooling may not import it).
 */
export const previewAccessName = "PREVIEW_ACCESS"

/**
 * The variable of production's sign-up list, which the repository's stack writes to the `production` environment
 * and production's own stack reads (`signUpVariable` in `@beep/infra`, kept in step by hand).
 */
export const signUpName = "SIGN_UP"

/**
 * The repository on GitHub whose settings the repository's stack writes (`repository` in
 * `packages/infra/src/GitHub.stack.ts`; kept in step by hand, since nothing in the tooling may import the stack).
 * Every question this command puts to GitHub names it, so an answer never comes from a fork or another remote.
 */
export const gitHubRepository = "kriegcloud/inventory-import"

/**
 * Variables that would be used in place of what this command checks and says, were they set outside it. Alchemy
 * takes a provider's credentials from the process's environment and the root `.env` before it looks at any profile
 * (its `resolveProviderConfig`: "CI or not, selected profile or not"), for `plan`, `deploy` and `state bootstrap`
 * alike, and a stack's secret set in the shell wins over the reference 1Password is asked for. A GitHub host set
 * there sends gh's questions and Alchemy's GitHub calls to another server than the one the questions name, with that
 * server's own token. So the command stops before its first tool when one is set: what it tells its owner then is
 * what its children will use, because nothing else is left to use.
 */
export const outranking = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<string> => [
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_API_KEY",
  "CLOUDFLARE_EMAIL",
  "CLOUDFLARE_ACCOUNT_EMAIL",
  ...(A.contains(sizes, "staging") || A.contains(sizes, "production")
    ? [
        modelKeyName,
        previewPasswordName,
        previewAccessName,
        signUpName,
        previewTokenName,
        previewAccountIdName,
        "OP_SERVICE_ACCOUNT_TOKEN",
        "GITHUB_ACCESS_TOKEN",
        "GITHUB_TOKEN",
        "GH_TOKEN",
        "GH_HOST",
        "GITHUB_BASE_URL",
        "GITHUB_API_URL",
        "GH_ENTERPRISE_TOKEN",
        "GITHUB_ENTERPRISE_TOKEN"
      ]
    : [])
]

/** The zone production's address is on: the account that holds it is production's (decision I9). */
export const productionZone = "beep-effect.com"

/** The title of the 1Password item this command makes for the previews' password. */
export const previewPasswordItem = "inventory-import PREVIEW_TEST_ACCOUNT_PASSWORD"
