/**
 * Stores GitHub installation tokens, generated passwords and explicit local inputs in 1Password.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import type * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { PageSecretSource } from "./PageCapture.service.ts"
import { withPrivateClipboard } from "./PrivateClipboard.task.ts"
import { receiptOf, secretFailure } from "./SecretCapture.rules.ts"
import { CloudflareMint, GitHubMint, PageCapture, PasswordDestination, SecretReceipt } from "./SecretCapture.schema.ts"
import {
  CloudflareSecretProvider,
  GitHubSecretProvider,
  SecretVault,
  decodeEnrollmentQr,
  readSecretPaste
} from "./SecretCapture.service.ts"

const ReceiptJson = S.fromJsonString(SecretReceipt).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

/** Prints the four-field JSON receipt of a stored secret, or fails naming the command whose receipt it was. */
const printReceipt =
  (command: string) =>
  (reference: string) =>
  (secret: Redacted.Redacted<string>): Effect.Effect<void, RepoError, Digest.Digest> =>
    Effect.suspend(() => receiptOf(reference)(secret)).pipe(
      Effect.flatMap(ReceiptJson.encodeEffect),
      secretFailure({
        path: command,
        message:
          "The item was written, but its receipt could not be encoded. Inspect the requested vault before retrying."
      }),
      Effect.flatMap((document) => Console.log(document))
    )

/**
 * Mints, stores and verifies one token before printing the four-field JSON receipt.
 *
 * @category programs
 */
export const mintGitHub = Effect.fnUntraced(function* (
  input: Omit<GitHubMint.Encoded, "permissions"> & { readonly permissions?: R.ReadonlyRecord<string, string> }
): Effect.fn.Return<void, RepoError, GitHubSecretProvider | SecretVault | Digest.Digest> {
  const request = yield* GitHubMint.decodeUnknownEffect(input).pipe(
    secretFailure({
      path: "secrets mint-github",
      message:
        "Supply numeric App and installation IDs, one repository name, an op:// key reference, permissions as name=read or name=write, a vault, and an item title."
    })
  )
  const provider = yield* GitHubSecretProvider
  const vault = yield* SecretVault
  const token = yield* Effect.suspend(() => provider.mint(request)).pipe(
    secretFailure({
      path: "github",
      message:
        "GitHub token minting failed. Check the App and installation IDs, repository access, and the 1Password key reference."
    })
  )
  const reference = yield* Effect.suspend(() => vault.store({ destination: request, value: token })).pipe(
    secretFailure({
      path: "op",
      message:
        "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
    }),
    Effect.onError(() =>
      Effect.suspend(() => provider.revoke(token)).pipe(
        secretFailure({
          path: "github",
          message: "GitHub could not confirm revocation. The installation token expires automatically."
        }),
        Effect.catch((failure) => Console.error(failure.message))
      )
    )
  )
  yield* printReceipt("secrets mint-github")(reference)(token)
}, Effect.withTracerEnabled(false))

/**
 * Mints an expiring Cloudflare token, stores and verifies it, then prints the four-field JSON receipt.
 *
 * @category programs
 */
export const mintCloudflare = Effect.fnUntraced(function* (
  input: Omit<CloudflareMint.Encoded, "permissionGroups"> & { readonly permissionGroups: ReadonlyArray<string> }
): Effect.fn.Return<void, RepoError, CloudflareSecretProvider | SecretVault | Digest.Digest> {
  const request = yield* CloudflareMint.decodeUnknownEffect(input).pipe(
    secretFailure({
      path: "secrets mint-cloudflare",
      message:
        "Supply an op:// reference for the minting credential, a 32-character account ID, at least one permission group ID, minutes from 5 to 1440, a vault, and an item title."
    })
  )
  const provider = yield* CloudflareSecretProvider
  const vault = yield* SecretVault
  const minted = yield* Effect.suspend(() => provider.mint(request)).pipe(
    secretFailure({
      path: "cloudflare",
      message:
        "Cloudflare token minting failed. Check the account ID, the permission group IDs and the 1Password reference of the minting credential."
    })
  )
  const reference = yield* Effect.suspend(() => vault.store({ destination: request, value: minted.token })).pipe(
    secretFailure({
      path: "op",
      message:
        "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
    }),
    Effect.onError(() =>
      Effect.suspend(() => provider.revoke({ request, id: minted.id })).pipe(
        secretFailure({
          path: "cloudflare",
          message: "Cloudflare could not confirm revocation. The token still expires at its set time."
        }),
        Effect.catch((failure) => Console.error(failure.message))
      )
    )
  )
  yield* printReceipt("secrets mint-cloudflare")(reference)(minted.token)
}, Effect.withTracerEnabled(false))

/**
 * Generates a password in 1Password and prints its four-field receipt after read-back.
 *
 * @category programs
 */
export const generatePassword = Effect.fnUntraced(function* (
  input: PasswordDestination.Encoded
): Effect.fn.Return<void, RepoError, SecretVault | Digest.Digest> {
  const destination = yield* PasswordDestination.decodeEffect(input).pipe(
    secretFailure({
      path: "secrets generate-password",
      message: "Supply the destination 1Password agent vault and the new item title."
    })
  )
  const vault = yield* SecretVault
  const document = yield* Effect.suspend(() => vault.generate(destination)).pipe(
    Effect.flatMap(ReceiptJson.encodeEffect),
    secretFailure({
      path: "secrets generate-password",
      message: "Could not produce a password receipt. Run op-doctor and inspect the requested vault before retrying."
    })
  )
  yield* Console.log(document)
}, Effect.withTracerEnabled(false))

const destinationFlags = {
  vault: Flag.String("vault").pipe(Flag.withDescription("Destination 1Password agent vault")),
  title: Flag.String("title").pipe(Flag.withDescription("Title of the new 1Password item"))
}

/**
 * Stores an enrollment QR or a submitted paste and prints the receipt after read-back.
 *
 * @category programs
 */
export const importLocalSecret = Effect.fnUntraced(function* (
  input: PasswordDestination.Encoded &
    (
      | { readonly image: string; readonly source?: never }
      | { readonly source: string; readonly reuseAgentProfile?: boolean; readonly image?: never }
    )
): Effect.fn.Return<
  void,
  RepoError,
  SecretVault | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner | Path.Path | FileSystem.FileSystem
> {
  const destination = yield* PasswordDestination.decodeEffect({ vault: input.vault, title: input.title }).pipe(
    secretFailure({
      path: "secrets",
      message: "Supply the destination 1Password agent vault and the new item title."
    })
  )
  const vault = yield* SecretVault
  const value = yield* input.source === undefined
    ? decodeEnrollmentQr(input.image)
    : withPrivateClipboard({ source: input.source, reuseAgentProfile: input.reuseAgentProfile ?? false })(
        readSecretPaste(destination)
      )
  const document = yield* Effect.suspend(() =>
    vault.store({ destination, value, kind: input.image === undefined ? undefined : "Totp" })
  ).pipe(
    Effect.flatMap((reference) => receiptOf(reference)(value)),
    Effect.flatMap(ReceiptJson.encodeEffect),
    secretFailure({
      path: "op",
      message:
        "Could not confirm the vault write and receipt. Run op-doctor and inspect the requested vault before retrying."
    })
  )
  yield* Console.log(document)
}, Effect.withTracerEnabled(false))

/**
 * Reads a value shown once in the agent browser, stores it, conceals the page and prints the receipt.
 *
 * @category programs
 */
export const capturePage = Effect.fnUntraced(function* (
  input: PageCapture.Encoded
): Effect.fn.Return<void, RepoError, PageSecretSource | SecretVault | Digest.Digest> {
  const request = yield* PageCapture.decodeEffect(input).pipe(
    secretFailure({
      path: "secrets capture-page",
      message:
        "Supply the start of the tab's HTTPS address (origin and path, or a localhost fixture), one CSS selector, a vault and an item title."
    })
  )
  const source = yield* PageSecretSource
  const vault = yield* SecretVault
  const value = yield* Effect.suspend(() => source.read(request))
  const document = yield* Effect.suspend(() => vault.store({ destination: request, value })).pipe(
    Effect.flatMap((reference) => receiptOf(reference)(value)),
    Effect.flatMap(ReceiptJson.encodeEffect),
    secretFailure({
      path: "op",
      message:
        "Could not confirm the vault write and receipt. The page still shows the value, blurred. Run op-doctor and inspect the requested vault before retrying."
    })
  )
  yield* Effect.suspend(() => source.conceal({ request, value })).pipe(
    Effect.catch((failure) => Console.error(failure.message))
  )
  yield* Console.log(document)
}, Effect.withTracerEnabled(false))

const capture = Command.make(
  "capture-page",
  {
    ...destinationFlags,
    page: Flag.String("page").pipe(
      Flag.withDescription("Start of the address of the one open agent-browser tab that shows the value")
    ),
    selector: Flag.String("selector").pipe(Flag.withDescription("CSS selector of the one element showing the value"))
  },
  capturePage
).pipe(
  Command.withDescription(
    "Blur and read a value shown once in the hidden agent browser, store it in 1Password, conceal it in the page, then print its receipt."
  ),
  example({
    words:
      '--page https://github.com/settings/tokens --selector "#new-oauth-token" --vault Agent --title "GitHub token"',
    does: "Stores the token the page shows once and replaces it in the page"
  })
)

const importQr = Command.make(
  "import-qr",
  { ...destinationFlags, image: Flag.String("image").pipe(Flag.withDescription("Path to the enrollment QR image")) },
  importLocalSecret
).pipe(
  Command.withDescription("Store a TOTP enrollment QR from a local image, then print its receipt after read-back."),
  example({
    words: '--image "./enrollment.png" --vault Agent --title "Service one-time password"',
    does: "Decodes the supplied image and stores its enrollment URI in a new Login item"
  })
)

const paste = Command.make(
  "paste",
  {
    ...destinationFlags,
    source: Flag.String("source").pipe(Flag.withDescription("HTTPS page to open in a private browser")),
    reuseAgentProfile: Flag.Boolean("reuse-agent-profile").pipe(
      Flag.withDescription("Reuse the idle dedicated agent Chrome profile on a new private display"),
      Flag.withDefault(false)
    )
  },
  importLocalSecret
).pipe(
  Command.withDescription(
    "Accept one copy and paste on a private display in a masked KDE dialog, then print its receipt."
  ),
  example({
    words: '--source https://example.com/ --vault Agent --title "Service token"',
    does: "Opens the source and a masked prompt on a private display for a single paste"
  })
)

const generate = Command.make("generate-password", destinationFlags, generatePassword).pipe(
  Command.withDescription("Generate and store a password in 1Password, then print its receipt after read-back."),
  example({
    words: '--vault Agent --title "Service password"',
    does: "Stores a 32-character password and prints its reference, length, four-character prefix and hash"
  })
)

const mint = Command.make(
  "mint-github",
  {
    appId: Flag.String("app-id").pipe(Flag.withDescription("Numeric GitHub App ID")),
    installationId: Flag.String("installation-id").pipe(Flag.withDescription("Numeric GitHub App installation ID")),
    repository: Flag.String("repository").pipe(Flag.withDescription("One repository name within the installation")),
    keyRef: Flag.String("key-ref").pipe(Flag.withDescription("op:// reference for the App signing key")),
    permissions: Flag.KeyValuePair("permission").pipe(
      Flag.withDescription("A permission the token is narrowed to, as name=read or name=write; repeat for more"),
      Flag.withDefault({ metadata: "read" })
    ),
    ...destinationFlags
  },
  mintGitHub
).pipe(
  Command.withDescription(
    "Mint a one-hour GitHub App installation token for one repository, narrowed to the permissions given (metadata read by default), then store and verify it in 1Password."
  ),
  example({
    words:
      '--app-id 123 --installation-id 456 --repository inventory-import --key-ref "op://Agent/GitHub App/private_key" --permission administration=read --vault Agent --title "GitHub installation token"',
    does: "Stores a one-hour token and prints its reference, length, prefix and hash"
  })
)

const mintCf = Command.make(
  "mint-cloudflare",
  {
    keyRef: Flag.String("key-ref").pipe(
      Flag.withDescription("op:// reference for the Cloudflare token-minting credential")
    ),
    accountId: Flag.String("account-id").pipe(Flag.withDescription("The one Cloudflare account the token reaches")),
    permissionGroups: Flag.String("permission-group").pipe(
      Flag.atLeast(1),
      Flag.withDescription("ID of an account permission group the token holds; repeat for more")
    ),
    minutes: Flag.Int("minutes").pipe(
      Flag.withDescription("Minutes until the token expires, from 5 to 1440"),
      Flag.withDefault(60)
    ),
    ...destinationFlags
  },
  mintCloudflare
).pipe(
  Command.withDescription(
    "Mint an expiring Cloudflare token for one account and the permission groups given, then store and verify it in 1Password."
  ),
  example({
    words:
      '--key-ref "op://Agent/Cloudflare token minter/password" --account-id 0123456789abcdef0123456789abcdef --permission-group 1e13c5124ca64b72b1969a67e8829049 --minutes 30 --vault Agent --title "Cloudflare Access token"',
    does: "Stores a token that edits Access apps and policies for 30 minutes and prints its receipt"
  })
)

/**
 * `beep secrets` writes secrets directly to the agent vault.
 *
 * @category programs
 */
export const secretsCommand = Command.make("secrets").pipe(
  Command.withDescription("Write secrets directly to 1Password and print their receipts."),
  example({ words: "--help", does: "Lists the secret capture commands" }),
  Command.withSubcommands([capture, generate, importQr, mint, mintCf, paste])
)
