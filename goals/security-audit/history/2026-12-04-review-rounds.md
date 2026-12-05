---
type: History
title: Security audit review rounds
description: Commits reviewed, findings from the reviewer roles, repairs and verification.
---

# Review rounds

## Round 1

Reviewed `f23a2c9db` against `c72e1e9aa`, after the green goal and dependency baseline `ad2027064`. The panel covered quality gates, architecture, schema and domain rules, Effect, error boundaries, tests, observability, documentation and API, reuse, and migration. The first integrated check found two comment-ledger issues and four missing JSDoc categories. Focused checks confirmed the comment fixes. The subsequent integrated check passed on the Round 1 repair commit.

| Finding | Evidence and required repair |
| --- | --- |
| A live model read could lose the membership named by its address between two session lookups. | Model.route and Session.layer. Carry the validated membership to the model and compare it to the session used to create the actor. Preserve typed rejection. |
| Live-read request data could enter tracing URLs or span names. | HTTP query redaction and the pinned Domain transport. Redact the read parameter and derive span names from declared operations or a fixed unknown label. |
| The staging export could follow an unintended credential or state record. | DatabaseDump and the child Alchemy client's configuration precedence. Bind the read and both Wrangler operations to the selected account, verify the returned account and refuse overrides. |
| A provider update could remove a Durable Object class without replacing the Worker. | Alchemy's pinned Worker provider checks the resource removal policy. Apply removal protection to the staging model Worker and D1 database, and verify the effective declarations. |
| The staging plan checker could accept partially unreadable output. | PlanCheck silently discarded unknown records. Validate the renderer's complete staging summary and rows, including protected resources, bindings and actions. |
| The generic restore recipe could lose staging records. | The destination seeds fixed account IDs and D1 limits statement size. Point the operator to a staging-specific rehearsal that reconciles duplicate seeds and preserves every open import. |
| Four new public declarations omitted their categories. | The repository CLI documentation check found three extra missing categories in InfraSetup.rules and one in InfraSetupSteps.rules. Add the declaration categories and rerun the ledger check. |

The application reviewers checked the production redirect flow separately. The normalized return-path helper has no production callers. Better Auth supplies its own callback check. No additional redirect repair was identified.

All seven Round 1 items received code, test or documentation repairs. The app's 40 focused tests, the model's 112 fast tests and four slow Worker tests passed. All 11 dependency patch proofs passed, including the check that the new span-name test fails when its patch is removed. The export and setup suites passed 108 tests. The plan and workflow suites passed 28. The pinned formatter provided the resource, binding and task records in the plan fixture. The 196 infra tests included checks that the staging data resources carry provider-level removal protection. Repository-wide checks also found fixture imports, collection usage, annotations and test-body conventions to correct. The individual laws passed on the repaired sources.

## Round 2

Round 1 repairs were committed as `e36c0f966`. Both `bun run check:changed` and `bun run check` passed all 684 tasks. Three independent reviewers covered the ten roles on that commit.

| Finding | Evidence and required repair |
| --- | --- |
| Live-read trace context accepted arbitrary IDs and recorded a caller-supplied key. | Validate trace-parent IDs and sampling before joining an external trace. Remove the unverified key from span attributes. Exercise malformed IDs and refused reads in the patch proof. |
| The D1 exporter did not pin Wrangler's configuration and physical database identity. A state lookup could provision missing state. | Verify the database UUID and account, use an explicit configuration for both Wrangler calls, and prevent the read child from bootstrapping or upgrading state. |
| Wrangler could print a bearer download URL or exit successfully without writing SQL. | Suppress child output and disk logs, use a single availability-aware confirmation, and validate the finished artifact. Distinguish the source from the destination in the prompt, result and filename. |
| The operations guide omitted prerequisites for plans and state inspection. | Document the correct credential path, disabled-stage behavior, account precedence and the difference between setup previews and actual plans. Update the index and the retention check's help and workflow label. |
| The activation variable could inherit a broader definition. | On 2026-12-04 the three paginated GitHub responses showed zero entries named STAGING_DEPLOY_ENABLED in repository variables, accessible organization variables and protected staging environment variables. Check all three scopes before future activation. |
| The goal acceptance described the legacy stage too broadly. | Limit the verified isolation claim to the new destination. Keep legacy data and its access explicit, and require retained Alchemy state for both destination resources before activation. |
| The new Domain patch needs an upstream disposition. | Record ownership of the local patch and the trigger for upstream handoff and removal. This packet covers one inventory-import PR. |

The transport now checks external trace IDs before joining a trace and omits the caller's key from the span. The 11 patch proofs passed, including three telemetry regression cases. A local Workerd socket delivered a result to the matching member and returned the typed refusal to a mismatched member. The export now pins the database UUID and account, confines Wrangler output, prevents state provisioning and checks that the file was written. Its staging filenames and confirmation distinguish legacy and isolated storage. Both application and workflow documentation describe the actual activation and inspection paths.

## Round 3

The panel reviewed `4ba2f356d` after all 684 tasks passed in both the changed and full checks. The runtime, export and release reviewers examined the ten roles again.

| Finding | Evidence and required repair |
| --- | --- |
| The live-read address mismatch lost its refusal span and structured log. | The session lookup had already succeeded when the mismatch occurred. Record the typed refusal before the Domain transport turns it into a WebSocket response. |
| The exporter inherited Wrangler control-plane and custom-header overrides. | Pin Wrangler's Cloudflare endpoint and clear header overrides on every remote export step. |
| A successful child exit and a changed placeholder could pass with invalid or partial SQL. | Validate the expected D1 export format and table names. Require evidence for a preamble-only export and describe the check's limits. |
| An interruption between download and validation could leave an unverified artifact. | Cover the entire lifetime of the exclusively reserved file and retain it only after successful validation. |
| Forcing CI mode made the documented saved profile unavailable to the Alchemy state reader. | Preserve Alchemy profile selection and make state reads refuse bootstrap, repair and upgrade in the export path. |
| The release and operations guides misstated when staging deploys and omitted an activation prerequisite. | Document the protected environment gate, three account identifiers, dedicated token and staging test password. |
| The dependency patch had a removal trigger but no owner or trigger for upstream handoff. | Assign the dependency maintainer the fork and upstream report after this PR lands. |

The repaired model passed 113 fast tests and four slow Worker tests. The refusal regression first failed on the missing span attributes, then verified the typed failure and one structured log. The export suites passed 141 tests. Structural verification handles quoted strings, blobs, multi-line values and UTF-8 characters split between chunks. The cleanup tests cover both interruption during verification and an existing file with the same name. A local Wrangler run supplied populated and empty D1 examples. The synthetic Alchemy provider verified saved-profile reads, refusal of maintenance during inspection, and the existing explicit upgrade path for deployment plans. Live staging data was outside these tests.

## Round 4

The reviewers examined `d0c03e2d8` against the cumulative audit base. Its changed-file check passed 684 tasks, and its twelve dependency regression tests failed as expected when their respective patches were removed. Independent reruns passed the app, model, exporter and state-inspection tests.

| Finding | Evidence and required repair |
| --- | --- |
| The staging workflow reviewed a dry run before applying a newly computed plan. | Alchemy plans again for deployment. Check both protected resources on the actual snapshot under the deployment's stage lease before applying it. |
| An unfinished export occupied the same filename as a verified export. | A forced stop can skip a process finalizer. Keep incomplete output private under a distinct name and publish the final filename atomically after verification, preserving any existing destination. |
| A symlink at the export directory could redirect its permission changes and output. | Refuse a redirected export directory before changing permissions or writing an artifact. |
| The verifier accepted an empty VALUES tuple or trailing text after its closing parenthesis. | Track the contents and close of the outer tuple while preserving valid quoted values and nested D1 expressions. |
| The operations guide omitted a prerequisite for staging logs and the distinction between state maintenance and authentication. | Logs builds the app stack and requires the staging test password. A cold state inspection can use a temporary provider authentication preview and a local credential cache. |
| Five new complexity warnings affected the export verifier and flow, setup, configuration checks and strict plan checks. | Fallow attributed five warnings to this branch. Separate the distinct operations and keep their existing tests. Its other eleven findings were inherited, including all seven unused namespace members and the duplicate block. |

Seven offline tests exercised the normal Alchemy deploy entry point against a synthetic store. The retained update and unchanged Worker were accepted. Creation, cold adoption, missing protection, the wrong name or type, and incompatible drift repair were refused. Each test failed without its patch. All thirteen patch omission proofs passed. The 33 export tests checked publication, interruption, collisions, cleanup failures and symlink preservation. The setup suite passed 81 tests and the plan and workflow suites passed 28. Fallow reported no newly introduced complexity, unused-code or duplication findings after the repairs. The account cutover and production data remained outside these checks.

## Round 5

Round 4 repairs were committed at `ea223d254` after all 684 tasks passed. The audit branch integrated `main` at `0e89bae39`. Reviewers compared the resulting `e13dd9604` with that upstream parent, including the authentication trial and infrastructure changes in the merged tree. The frozen install passed and Bun reported zero advisories for 745 packages.

| Finding | Evidence and required repair |
| --- | --- |
| A staging export could accept a colliding account configuration. | Require distinct named staging, preview and production account IDs for either staging source, and verify the state record against the selected account before reading from it. |
| The generic restore guide used a line filter on SQL statements that can span lines. | Remove the line filter. Require a verified transfer for rows too large for the D1 import path. |
| Wrangler's separate exception-reporting flag could still be inherited. | Disable exception reporting in the export subprocesses alongside the existing log and telemetry controls. |
| A protected plan row could still refer to missing or replaced physical storage. | The pinned D1 and Worker providers could fall back to creating or reconciling a resource with the same name. Verify the physical resource identity and fail before adopting or recreating protected storage. |
| The merged inventory stack repeated staging and preview password selection. | Use one stage-specific source for the configuration name, operator description and missing-setting error. Existing authentication trial stages keep their prior behavior. |

The runtime reviewer found zero schema, domain, error-boundary and observability findings. The focused rerun passed 40 app tests, 24 model tests, 48 export and plan tests and 14 patch tests. A separate local Workerd run passed the 21 authentication and tenancy tests.

The repaired exporter passed 42 local tests. Both staging sources reject duplicate or malformed account IDs and a state record from the wrong account before Wrangler reads D1. The stage password change passed all 198 infrastructure tests. Fallow attributed no new or worsened findings to the integrated stack after the repair.

The guarded deploy verified the saved D1 UUID, Worker script ID and Durable Object namespace IDs against synthetic provider responses for unchanged and updating resources. A guarded Worker update retained its original namespace and added a new one. A same-name replacement detected at the last read stopped the upload. The frozen install, patch type-check, lint and all 75 passing patch tests succeeded, with one existing test skipped. Removing each patch triggered its regression tests in all 14 omission proofs. Direct provider edits must be paused while deploying because the final Worker upload has no identity precondition. The audit left the live staging database and model namespaces in place.

## Round 6

The ten reviewer roles examined `11aef5f1a` against `0e89bae39`. Its changed and full checks both passed all 432 tasks. The dependency audit reported zero advisories across 745 packages.

| Finding | Evidence and required repair |
| --- | --- |
| An interrupted Worker update could add a namespace before Alchemy recorded its ID. | A later guarded apply would see an extra namespace with no saved identity. Reserve namespace topology changes for an authorized migration and refuse an addition before upload. |
| A peer Worker could transfer storage from a retained Worker in the same deployment. | The transfer code can update another script directly. Carry the protected source identity through the apply and refuse the transfer before a write. |
| The synthetic success test counted one PUT but did not exercise the retry policy after failure. | Test an ambiguous retryable response with retry enabled and require exactly one guarded write. |
| The CLI discarded distinct, safe physical-retention failure reasons. | Preserve bounded operator diagnostics for known refusal reasons and keep arbitrary provider response bodies out of the output. Remove the added trailing space in the generated provider patch. |
| The refusal log omitted the authenticated member's IDs and role. | The verdict already identifies the actor at this point. Record only the verified identifiers and role when reporting the mismatch. |
| Reviewers questioned whether ordinary model RPC propagated untrusted envelope trace parents. | The pinned HTTP protocol declares `supportsSpanPropagation: false`, and the RPC server disables propagation for this protocol. The proposed defect was ruled out. Add a focused HTTP regression test for the existing boundary. |
| The addressed-member assertion could also be supplied in ordinary RPC message metadata. | Bind that assertion to the actual HTTP upgrade, while preserving ordinary session and page membership checks. The serialized header could refuse a request but could not confer another identity. |
| The export help implied that the profile chose the staging account. | The selected account ID and token choose the account. The profile names the local Alchemy state authentication cache during staging export. |
| The credential replacement guide omitted the account resource-scope check. | Before replacing either deploy credential, verify every allow policy's resources using account administration metadata. Setup checks activity and preview permission names. |
| The operations and release guides allowed automatic drift repair on staging. | Drift repair can recreate missing resources independently of the guarded deploy. Inspect staging drift and send protected resource discrepancies through the authorized restore procedure. |

The runtime repair passed 24 focused model tests, 40 inventory tests and a local Workerd test of matching and mismatched upgrades. The in-process HTTP test confirmed that serialized message headers do not set the addressed member, and that the HTTP server's trace remains independent of trace metadata in an RPC envelope. The verified actor and organization appear on the single refusal line, with no rejected member ID. The rendered export help, generated commands guide and operations guide now agree about account selection.

An offline two-Worker apply allowed an ordinary transfer and refused transfers from the protected source named by either its logical ID or its physical script name before a provider write. The guarded update also refused a new class before uploading. With the deploy retry policy active, an ambiguous PUT was attempted once. Removing the single-write override made that regression fail. All 14 patch omission proofs passed, with 82 patch tests passing and one pre-existing skip.

## Round 7

The panel reviewed `be861f94f` against `0e89bae39`. Its changed and full repository checks passed all 432 tasks. Reviewers confirmed the previous fixes for recovery, peer transfers, upload retries, credential rotation and upgrade-only membership checks.

| Finding | Evidence and required repair |
| --- | --- |
| The retained namespace comparison omitted binding names. | Preserving a set of destinations can hide two swapped names or a removed alias. Compare the name and normalized target of each binding before upload and verify the retained identity. |
| The provider accepted an absent storage-backend flag for an owned namespace. | The SDK allows an omitted or null flag. Refuse a guarded upload unless the backend can be verified, including when the input omits a backend. |
| The refusal reporter can read the addressed member ID from the URL. | Check the emitted line using an actual member-suffixed route and ensure the diagnostic uses a canonical route. Keep routing and the verified actor fields intact. |
| The patch mutation help described only prover patches. | The registered retry mutation exercises a provider. Describe dependency patch mutations and direct readers to the live inventory. |

The model refusal tests exercised both the public and service-binding paths with a member suffix. Each produced one line containing the canonical route and verified actor, organization and role. The site's HTTP spans redacted both the member parameter and the read query. All 25 focused model tests, 40 inventory tests and the local Workerd upgrade test passed. The mutation command's live inventory included the guarded Worker retry mutation.

The provider fixture verified outgoing SQLite and legacy KV storage declarations and a binding to an external namespace. It refused binding swaps, alias removal, ambiguous IDs and unknown owned storage backends before upload. The same four core refusal cases failed against the Round 6 provider. All 96 passing patch tests, the guarded retry mutation and all 14 patch omission proofs succeeded, with one existing skip. These were synthetic provider calls.

## Round 8

Three independent reviewers covered the ten roles on `b64186b05`. Its changed and full repository checks passed all 432 tasks. The focused reruns covered 40 inventory tests, 25 model tests, 57 export and plan tests and 51 dependency patch tests.

| Finding | Evidence and required repair |
| --- | --- |
| The provider's final acknowledgment collapsed binding names by class. | A response could lose an alias or swap names after a single PUT and still report success. Compare the final per-name topology, physical identities and owned backends against the last verified pre-upload observation. Retry only the reads within a bounded window. |
| Route-local redaction required a successful route match. | Unmatched model paths and undeclared model names could enter application trace fields. Use a bounded telemetry representation before the router can fail and test the early refusals. |
| Cloudflare can record a member-bearing path before the Worker runs. | Benjamin chose to preserve native observability, put the member in the redacted query for new clients, and forward a canonical internal path. The public legacy path remains supported. Cloudflare can still see incoming paths supplied by older clients or arbitrary callers. |

The guarded update now compares the last pre-upload observation with the upload receipt and the live resource after upload, including the final observation before reporting success. When the receipt identifies an immutable version, the provider verifies its bindings as well. Five post-upload regressions failed against the Round 7 provider. The revised provider passed 45 focused tests, the one-PUT retry mutation, and its omission proof. These checks used synthetic provider responses.

A native Chromium WebSocket against local Workerd received a data chunk for each matching member, using the new query form and the legacy path. Both stale-member cases received the typed refusal and no chunk. The ordinary RPC call also passed. The app telemetry tests checked early routing failures, undeclared model names and redaction of both query values, including in the error cause. The local checks passed 56 focused app tests, 31 shared observability tests and 40 infrastructure declaration tests. Wrangler's pinned parser accepted query-string redaction. All 15 dependency patch omission proofs passed. No hosted logs, staged records or production data were read.

## Round 9

Two independent reviewers covered all ten roles on `107946943`. All 432 repository checks passed. The panel found one provider compatibility defect and one public API documentation issue.

| Finding | Repair and evidence |
| --- | --- |
| The Worker upload receipt can name its version with 32 hexadecimal digits while the version lookup uses a hyphenated UUID. | Normalize a valid ID to the same canonical form for lookup and comparison. Reject malformed and genuinely different IDs. The fixture checks both representations and counts the upload calls. |
| The exported member-route helper still instructed callers to append a member ID to the path. | Describe the public query form, legacy suffix, canonical internal route and checked member assertion alongside `memberPathOf`. |

The full two-reviewer Chromium journey passed on the baseline `b64186b05` and the isolated Round 8 snapshot, using separate frozen dependencies and fresh local Workerd runtimes. Both reviewers saw 156 Ready after reloading, the confirmed sample showed 155 items, and Chromium reported no problems. Two earlier runs timed out waiting for the import row count in the shared checkout. Their cause was not established.

All 50 focused provider tests passed. The compact-ID regression failed on an isolated copy of the previous commit. The patch workspace passed 116 tests with one existing skip. All 15 patch omission proofs passed, and the retry mutation still detected an extra upload. The cumulative Fallow review reported zero introduced or worsened findings.

## Round 10

Three reviewers covered all ten roles on `e80489db1`. Both changed and full checks passed all 432 tasks. The panel confirmed the immutable version UUID and member-route documentation fixes. One error-reporting improvement remained. After a successful upload, the verifier discarded bounded diagnoses for an unavailable or changed immutable identity and an observed change in retained storage. The repair preserves the successful-write warning and reports a safe reason when known. Provider error payloads may contain identifiers and require a generic diagnostic.

During publication preparation, the upstream observability audit landed on `main` at `ae686d464`. The integration retains its bounded HTTP methods and route names, OTLP self-suppression, cumulative metrics and hosted collector behavior, alongside this audit's redacted model URL and isolated staging settings. The merged routing and telemetry suites passed 59 tests, the infrastructure declarations passed 42, and the deployment-plan suite passed 16.

On the integrated tree, Chromium also completed the two-reviewer journey with 156 Ready for both reviewers, 155 confirmed sample items and no browser problems. The shared observability suite passed 30 tests and the model session, Worker and logging suites passed 31.

The shared Alchemy patch set retains the upstream metrics patch first and numbers the two security patches in their application order. All 51 focused Cloudflare provider tests passed on the frozen install, including the bounded diagnostics, generic fallback for raw errors and one PUT per refusal.

The integrated Fallow rules also flagged five functions in the audit changes. The D1 verifier now separates quote consumption and statement completion from chunk traversal. Plan inspection separates renderer-summary validation from row decoding and protected-resource classification. The infrastructure setup checks preserve their diagnostics and order. The export suite passed 42 tests, the plan suite passed 16, and the infrastructure setup and workflow suites passed 98. The cumulative Fallow audit then passed with zero introduced or worsened findings.

## Round 11

Three independent reviewers covered all ten roles on `f9a53fdb0` against `ae686d464`. They reported **zero findings and zero actionable enhancements**. No waiver was used. Both the changed and full repository checks passed 387 tasks. All 16 patch omission proofs passed. The frozen lockfile audit found zero known vulnerabilities across 745 packages.

The reviewers independently reran 156 CLI export, plan, setup and workflow tests, 51 synthetic Cloudflare provider tests, and 59 application telemetry and routing tests. A separate reviewer reran 39 telemetry and refusal tests and 139 CLI tests. These suite counts overlap. The advisory scan flagged SQL construction and Effect layer composition. Reviewers compared the candidates to the exact diff and inspected the relevant implementations. The catalog SQL candidates were outside the diff. The affected app and model calls compose trusted Effect services, and the pinned context merge uses service-keyed maps. The panel found no actionable advisory in scope.
