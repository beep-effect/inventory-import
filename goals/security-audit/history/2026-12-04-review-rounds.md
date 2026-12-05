---
type: History
title: Security audit review rounds
description: Commits reviewed, findings from the reviewer roles, repairs and verification.
---

# Review rounds

## Round 1

Reviewed `f23a2c9db` against `c72e1e9aa`, after the green goal and dependency baseline `ad2027064`. The panel covered quality gates, architecture, schema and domain rules, Effect, error boundaries, tests, observability, documentation and API, reuse, and migration. The first integrated check found two comment-ledger issues and four missing JSDoc categories. Focused checks confirmed the comment fixes. The next check must verify the categories and all remaining repairs.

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
