---
type: Research
title: Decision records and traces for people and agents
description: What a signed ruling can prove, what a trace can show, and how to replay the decision for T-17.
---

# Decision records and traces for people and agents

## Verdict

Make the signed ruling event the record of the decision. Give it a private, rebuildable read that joins the choice
to the proposal, the exact material offered for review, the person who ruled and the resulting revision. On T-17
the answer should be intelligible even if the proposing agent's entire session has expired. The session can
explain how the proposal was prepared. Authority to publish comes from the ruling.

The most consequential gap is small. Two proposals can have identical content digests, and a passkey challenge
today does not include the proposal ID, the rejection reason or the answers to the probes. An auditor can identify
which proposal the event names, but cannot establish from that challenge alone that the signer approved *that
instance* or *that return reason*. Add one versioned decision-basis value to the three ruling commands, bind its
canonical digest and explicit subject to the challenge, and keep it on the ruling event. Keep reader access and
the five event types as designed.

## What is already recorded

The first rows describe the **proposed** knowledge domain. The decision CLI and agent-record rows describe
existing repository software. The brief counts eight reads after the README's earlier three-read sketch. All paths
below are relative to the repository root.

| Record | What it supplies and where its evidence stops | Source |
| --- | --- | --- |
| Decision inventory | The spine enumerates D01 to D20 and closes D21 to D32. Twenty answers came from Benjamin, twelve from the delegated orchestrator. The December 10 files contain **four answers and a fifth, open question**. A four-kind taxonomy still has no answer. The later peer-comparison records have a separate purpose. | `explorations/federated-knowledge/README.md:54-58`, `explorations/federated-knowledge/design/00-spine.md:23-46` and `:668-676`, `explorations/federated-knowledge/decisions/2026-12-10-which-kinds-of-knowledge-the-design-names.md:5-10` and `:25-29` |
| Four December 10 answers | Spike typed file edits, submit each edit as a separate draft, allow a guarded local read cache, and build claims first. The cache decision partially supersedes D20. The folder removes withdrawn claim content, marks disconnection, and refuses disconnected writes. | `explorations/federated-knowledge/decisions/2026-12-10-the-file-edit-path-gets-a-bounded-spike.md:20-32`, `explorations/federated-knowledge/decisions/2026-12-10-a-claim-edit-is-a-separate-draft-file.md:28-36`, `explorations/federated-knowledge/decisions/2026-12-10-a-synced-folder-is-a-guarded-read-cache.md:14-15` and `:30-37`, `explorations/federated-knowledge/decisions/2026-12-10-the-pilot-builds-claims-and-designs-the-other-kinds.md:29-38` |
| Proposal | Sender's `proposalId`, item, proposed state, structured dependency reason, valid start, correction, reviewed base head, nonempty support and probes. Route sets proposer and labels sources. `Person` has a member ID. `Agent` has member ID and run name, optional model and optional `SessionLabel { harness, session }`. `Recheck` names a result and revision. A source label may be `AuthorUnknown`. | `explorations/federated-knowledge/design/00-spine.md:138-155`, `explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:158-164` and `:203-214` |
| Evidence and reason | Five pointer kinds include pinned Git lines, PR head, check run, plan row and an **optional kind of support**, `SessionSegment { session, span }`. The span states line or code-point units. A digest is optional when fixed bytes are unavailable. A probe has subject, answer and observation time. Probes run at submit and again at accept. `reason` explains the dependency. The optional proposal `note` reaches the private queue only. Neither gives the ruler's account of the tradeoff. | `explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:138-162` and `:166-183`, `explorations/federated-knowledge/design/00-spine.md:146-152` and `:334-347` |
| Authority and opening | Only a person who is an organization admin, with a verified passkey and a matching current actor, may accept, reject or withdraw. `openedAt` means the proposal or step **screen** was opened. `OpenEvidence` returns an excerpt and a digest-match result. The event list has no per-pointer open, page snapshot, reading duration or attestation of comprehension. | `explorations/federated-knowledge/design/00-spine.md:229-246`, `:253-259` and `:345-347`, `explorations/federated-knowledge/design/02-domain-design.md:250-259` |
| Signed material | The challenge covers organization, proposal digest (or item for withdrawal), head, ruling kind and command ID. Proposal digest covers claim fields, support pointers/digests and probe *definitions*. `proposalId`, proposer, note and probe answers fall outside it. D16's reversal text says past decisions keep their assertions. The dictionary instead discards the assertion and says the digest is kept, while its ruling event payloads list `signedWith` and no explicit ruling digest. Verify the persisted representation before promising independent reconstruction. The passkey integration proof belongs to Goal 2. | `explorations/federated-knowledge/design/00-spine.md:138-152` and `:237-242`, `explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:216-235`, `explorations/federated-knowledge/BRIEF.md:113-124`, `explorations/federated-knowledge/decisions/2026-12-09-a-passkey-touch-signs-each-decision.md:24-34` |
| Ruling and outcome | Accept records `proposalId`, `ruledBy`, `signedWith`, `openedAt` and the rechecked probes. The separate publication event in that transaction carries the full version, correction, supporting evidence, proposer, valid time and guarded recorded time. Reject carries a closed `returnReason`, no free text. Withdraw names the new terminal revision, ruler, key and open time. It has no proposal ID, withdrawal reason or distinct supporting evidence set. | `explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:185-201` and `:223-235`, `explorations/federated-knowledge/decisions/2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons.md:24-32` |
| Journal and reads | Envelope has ID, stream, sequence, time, command ID and correlation ID. No global position or explicit parent-event ID. `ProposalRows` and `VersionRows` are projections. The author reads their own proposal status. Benjamin reads the review queue and evidence. Member reads expose structured accepted claims. No general audit read, signed options, distinct recommendation or recommender, confirmation, or reverse claim-dependency relation is specified. | `explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:228-255`, `explorations/federated-knowledge/design/00-spine.md:318-355` |
| Human and delegated decision files | `chose`, `asked`, exact distinct `options`, `recommended` and `answer`. A person may answer outside the options. Open decisions lack a decider and answer. `decides` scopes the target. `supersedes` names a whole decision or part, `confirms` links a new human answer to a whole delegated choice. The body may carry question, reasons, rejected options, costs and reversal. No generally required recommender ID, key assertion, evidence-open receipts, model, trace or pair of clocks. D25 actually names the delegating context in prose. | `.agents/skills/grill-with-docs/ADR-FORMAT.md:16-45`, `:65-79`, `:96-117` and `:123-151`, `explorations/federated-knowledge/decisions/2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons.md:5-32` |
| Decision CLI | `bun run beep decisions list [packet]`, `list --against` and `list --unconfirmed` are reads. The flags are separate. `supersede` writes reciprocal references, including partial replacement. `move` migrates frozen logs. Active confirmations can live in another packet. Agreement is computed. Earlier decisions without the choice fields stay unknown. | `packages/tooling/tool/cli/src/commands/Decisions/Decisions.command.ts:26-80` and `:90-146`, `packages/tooling/tool/cli/src/commands/Decisions/Confirmation.rules.ts:22-68`, `packages/tooling/tool/cli/src/commands/Decisions/Decisions.task.ts:170-225` and `:245-288` |
| Actual trace owner | There is no `explorations/agent-record` folder in this checkout. `explorations/agent-metrics` is the exploration and `goals/agent-record` its capture goal. Native harness bytes are scrubbed on the enrolled machine. Source receipts distinguish idle, absent and unreadable sources. Redaction replaces recognized secrets with typed placeholders and counts hits. Names and ordinary prose can survive. An upload is scoped to enrolled sources. Erasure exists. | `explorations/agent-metrics/BRIEF.md:63-92`, `goals/agent-record/SPEC.md:18-38` and `:48-63`, `goals/agent-record/history/2026-12-04-closed.md:12-19` |
| Trace address and coverage | Capture hashes the **redacted bytes**, writes `<sha256>.seg` and records segment metadata. Replay resolves segment hashes and checks bytes before decoding. The OTLP export rebuilds a session root, turns, model and tool calls from Witness metadata. Point spans carry observation timestamps, model/token counts or tool name and success/failure/unknown. A trace ID or session label alone does not pin the cited bytes. A tool listed in a prompt has no standing as an invocation. | `packages/tooling/tool/agent-record/src/Capture.task.ts:172-197`, `packages/tooling/tool/agent-record/src/ReplayCut.task.ts:135-156`, `packages/tooling/tool/agent-record/src/SessionTrace.rules.ts:25-56` and `:86-114`, `packages/foundation/primitive/redaction/src/Redaction.ts:205-222` |

Benjamin's essay supplies a test for completeness. A missing lease-death event made six recorded grants impossible
on replay. The repaired journal linked 199 of 200 grants to their enqueue by nonce. The essay also describes 70
ratifications bound to exact proposal bytes, with rival readings preserved where they remained live. Those are the
author's reported results. They suggest the following inventory for *this* journal.

[The Agentic Yoyo](https://github.com/beep-effect/beep-effect/blob/main/THE_AGENTIC_YOYO.md#L109-L149)

| Decision-bearing change or boundary | How to find it on replay |
| --- | --- |
| A person or agent proposes, including a correction or a proposal by the eventual ruler | `ProposalSubmitted` with proposal ID, actor, digest and base. A self-accept requires a second, human-signed command. A draft save alone emits nothing. |
| A probe-driven recheck challenges a version | `ProposalSubmitted` with `proposer.Recheck.result` and `against`. A holding dependency can propose Cleared, a failed witness can challenge Cleared, and a changed cited plan can flag a Blocked row. `NotChecked`, no change and a repeated challenge produce no new ruling. Run-coverage evidence would belong to the scheduler if required. `explorations/federated-knowledge/decisions/2026-12-09-only-probes-on-cited-evidence-raise-a-plan-challenge.md:23-27` |
| A reviewer accepts and the state becomes Blocked or Cleared | One command, `ProposalAccepted` and `PublicationVersionPublished`. Link both by command and proposal ID. `Changed` and `Refuted(refutes)` are typed transitions within the published version. The refuted and self-accepted marks are derived. |
| Other pending proposals close as duplicates | D23 emits a `ProposalRejected(AlreadyPublished)` for each matching proposal in the same accept commit. A person can also return that code manually. Use the causing accept and closed proposal IDs to count one human choice and its automatic effects. |
| A reviewer explicitly rejects | `ProposalRejected` under a reject command with the reviewed proposal ID and closed reason. No publication or head advance. A command refusal such as `HeadMoved` has no committed ruling event. Retry under the same successful command ID returns its original receipt. |
| A reviewer withdraws a publication | `PublicationWithdrawn` advances the head, clears pending and masks all public as-of answers. The previously pending set can be derived at the preceding sequence. Those proposals did not receive individual rejection decisions. Trace withdrawal to the version at the reviewed head and through it to the original proposal. |
| A pending proposal ages or becomes Behind, an attempt times out, a user leaves review | Queue age and Behind are derived. There is no expiry rule or decision on timeout in the pilot. A network timeout is an unknown delivery outcome until the same command is retried or its receipt is found. If a future timeout can expire or abandon a proposal, it needs an explicit committed disposition, cause and subject ID. |
| A dreaming pass, review confirmation or policy change | No knowledge event today for a background run or a delegated architecture answer. If a pass submits a claim, its proposal is recorded normally. A pass with no proposal belongs to its own run receipts. A future automatic merge, retirement or promotion must name its actor/rule, inputs and resulting event. Repository confirmations and supersessions already have their own decision files. |

Event definitions and exceptions are in `explorations/federated-knowledge/design/00-spine.md:300-316`,
`explorations/federated-knowledge/design/00-spine.md:383-401` and
`explorations/federated-knowledge/design/02-domain-design.md:265-297`.

## Palantir and the neighbours

| Source | What the source supports | Borrow for this design |
| --- | --- | --- |
| Palantir Foundry Ontology and Actions | Object types, properties and links model the operating world. Applying an Action is a transaction over objects and links. The submitter must meet permissions and submission criteria. Workshop uses Actions for writeback. | A named command, authenticated actor and admission rules at the write boundary. [Ontology](https://www.palantir.com/docs/foundry/ontology/overview/) · [Actions](https://www.palantir.com/docs/foundry/action-types/overview/) · [Permissions](https://www.palantir.com/docs/foundry/action-types/permissions/) |
| Foundry action logs and edit history | When configured, one successful Action creates one queryable log object linked to all edited objects. It carries identifiers, user and time, and can capture submitted parameters and unedited contextual values. Ten alerts closed together can have one log object. Failures, direct backing-data writes and actions before logging was enabled have no such object. Object edit history separately records direct user edits. | This is the documented sense of “decisions as data”. Capture what is needed at submission. Rebuilding an earlier choice from today's object properties can give a different answer. Automatic capture of a person's alternatives, private thoughts or rationale is **not verified**. [Action log](https://www.palantir.com/docs/foundry/action-types/action-log/) · [Edit history](https://www.palantir.com/docs/foundry/object-edits/user-edit-history/) |
| Workshop and lineage | The Workshop flight-alert inbox combines filtering, task detail and action buttons. Its Action Log Timeline can show who changed what and when. Data Lineage shows how data flows. Workflow Lineage relates applications, objects, actions, models and functions, including evaluation results. | Explain the resources a decision depends on separately from the evidence supplied to a particular reviewer. [Workshop example](https://www.palantir.com/docs/foundry/workshop/example-applications/) · [Workshop](https://www.palantir.com/docs/foundry/workshop/overview/) · [Data Lineage](https://www.palantir.com/docs/foundry/data-lineage/overview/) · [Workflow Lineage](https://www.palantir.com/docs/foundry/workflow-lineage/overview/) |
| AIP Logic, agent runs and evaluation | Logic functions take inputs, return outputs and can stage edits for review. Logic Preview can turn a run into an Evals test case with expected output. Run history links executions to logs and traces. Chatbot Studio, formerly Agent Studio, assigns a trace ID per message execution. Its optional export can contain prompts, retrieved context, tool inputs/results and user identifiers. | A typed evaluation against an expected result answers a different question from which tools ran and from who authorized the resulting edit. [Logic](https://www.palantir.com/docs/foundry/logic/overview/) · [Evals](https://www.palantir.com/docs/foundry/aip-evals/getting-started/) · [Tracing](https://www.palantir.com/docs/foundry/aip-observability/overview/) · [Chatbot sessions](https://www.palantir.com/docs/foundry/chatbot-studio/session-logging/) |
| Palantir talks | Palantir's description of DevCon 7's *Own Your Evals* describes taking an Ontology Snapshot at run time to keep evaluations useful as live data changes, and staging hypothetical events separately. The DevCon 2 launch describes ontology-driven agents. The talk descriptions were opened. Verbatim spoken claims and universal snapshot coverage are **not verified**. | Pin a review basis and distinguish live evidence from counterfactuals. [Own Your Evals](https://www.youtube.com/watch?v=Y8noCH9zjLk) · [Ontology-Driven Agents](https://www.youtube.com/watch?v=TySnDdKz-DY) |
| W3C PROV-O | A version or review manifest is an `Entity`, the ruling an `Activity`, and the person or software actor an `Agent`. A version `wasGeneratedBy` a publishing activity. The activity `used` an evidence entity and `wasAssociatedWith` an agent. `wasInformedBy` links it to an earlier activity. A delegate `actedOnBehalfOf` a principal in the relevant context. | Preserve role, direction and identity. A provenance relationship alone gives no permission to act. Export these meanings later. [PROV-O sections 3.1 and 3.3](https://www.w3.org/TR/prov-o/) |
| OMG Decision Model and Notation | A Decision Requirements Diagram specifies dependencies among decisions, inputs and knowledge. A decision table defines rules and outputs. | Version the policy for an automatic duplicate close. The rule version plus a recorded application and input IDs explains one outcome. [DMN 1.5, chapters 6 and 8](https://www.omg.org/spec/DMN/1.5/PDF) |
| Architecture decision records and IBIS | Nygard records context, decision, status and consequences. MADR names considered options, drivers, outcome and reasons. In issue-based argument mapping an issue invites positions, each with arguments for or against. CogNexus calls these questions, ideas, pros and cons. | Store the question, actual options and stated reason. Keep an attributable rival reading with its own evidence if it influenced the review. A decision can stand with an unresolved objection. [Nygard](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) · [MADR template](https://raw.githubusercontent.com/adr/madr/4.0.0/template/adr-template.md) · [IBIS in Dialogue Mapping](https://www.cognexus.org/id41.htm) |
| OpenTelemetry GenAI | The development conventions specify agent invocation and tool execution spans, provider, model and tool attributes. Recording message content is opt-in and can expose sensitive inputs and outputs. A span records an operation observed by the instrumentation. | Correlate a call with a scrubbed retained trace. Retain the native witness and parser version so that changing conventions do not rewrite the original evidence. [Agent spans](https://raw.githubusercontent.com/open-telemetry/semantic-conventions-genai/main/docs/gen-ai/gen-ai-agent-spans.md) · [Model spans](https://raw.githubusercontent.com/open-telemetry/semantic-conventions-genai/main/docs/gen-ai/gen-ai-spans.md) |
| Model cards and system cards | Mitchell et al. describe intended uses, disaggregated performance and limits of a model. OpenAI's GPT-4o system card reports evaluations, risks and mitigations for a release. | Cite the versioned card for capability claims. Evidence about this particular proposal needs its own observed inputs and outcome. [Model Cards](https://arxiv.org/abs/1810.03993) · [GPT-4o system card](https://openai.com/index/gpt-4o-system-card/) |
| EU AI Act | For covered high-risk systems, Art. 12 requires automatic event-recording capability appropriate to purpose. Art. 14 requires effective human oversight, including ability to monitor, interpret, disregard or override. Art. 26(2),(6) assigns oversight to capable natural persons and sets a qualified six-month minimum for deployer-controlled automatically generated logs, subject to other applicable law. | Record who could intervene, their action and the evidence available. Keep statutory scope, actor and retention distinct. Applicability to this pilot is **not verified**. [Art. 12](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-12) · [Art. 14](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-14) · [Art. 26](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-26) |
| NIST AI RMF and SOC 2 | NIST AI RMF 1.0 is voluntary. GOVERN 2 calls for clear roles, responsibilities and lines of communication. The AICPA Trust Services Criteria are used in attestation engagements. CC8 change-management evidence can include a linked change request, authorization, test result and deployment. Specific auditor sufficiency and the full paywalled criterion text are **not verified**. | Evidence should let the reviewer inspect the control actually performed. A SOC 2 engagement or a risk framework supplies no universal transcript mandate. [NIST AI RMF 1.0](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf) · [AICPA criteria](https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022) · [CC8 overview](https://secureframe.com/hub/soc-2/common-criteria) |
| Legal professional supervision | D.C. Rule 5.3 requires reasonable supervisory efforts regarding nonlawyer assistants. In England and Wales, SRA Code 3.5 leaves a supervising solicitor accountable for work through others and requires effective supervision. Application depends on the practitioner and circumstances. | Identify the accountable reviewer and record actual intervention or adoption. These provisions do not define a schema for AI traces. [D.C. Bar](https://www.dcbar.org/for-lawyers/legal-ethics/rules-of-professional-conduct/law-firms-and-associations/responsibilities-regarding-nonlawyer-assistants) · [SRA Code](https://www.sra.org.uk/solicitors/standards-regulations/code-conduct-solicitors/) |
| Event-sourced systems | Axon's default message-correlation provider carries the direct parent in `correlationId` and the root in `traceId`. Other systems call these causation and correlation IDs. Event-sourced projections can be rebuilt from an ordered entity stream. | Define meanings explicitly here. Use `commandId` for the command that emitted the events, an explicit subject/parent for the direct dependency, and `correlationId` to group a workflow. Sharing a correlation ID alone never identifies the proposal accepted. [Axon](https://docs.axoniq.io/axon-framework-reference/4.12/messaging-concepts/message-correlation/) · [Event Sourcing](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing) |

## What can honestly be recorded

| Question | Person | Agent | Evidentiary status |
| --- | --- | --- | --- |
| What was available, opened or supplied? | The signed basis can identify the exact panel and references offered. A successful per-pointer fetch can record an open. The person may separately say they considered it. | A witness can record retrieval, actual tool result and delivery into the model's input. A source merely present in the retriever index proves none of these. | Distinguish offered, fetched, delivered and **claimed as considered**. A timestamp cannot establish attention or comprehension. |
| Which actions occurred? | An authenticated command, passkey verification or successful evidence fetch is observable at its boundary. | Distinguish an advertised tool, proposed call, executed call, returned output and subsequent external effect. Each needs its own evidence. | A trace supports only its instrumented steps and coverage. A receipt of success from a tool is evidence of what the tool reported. |
| What alternatives were weighed? | Preserve the options actually offered and an answer outside them. Attribute any reasons for rejecting the alternatives. | Record the alternatives the agent explicitly offered or reported considering. Keep the recommendation and its author distinct from the agent that executed it. | Options offered are verifiable from the pinned prompt or review form. Options internally weighed are self-report. Missing is unknown. |
| Why this choice? | Preserve the person's own stated reason, including a recorded objection if relevant. Distinguish their account from a clerk's reconstruction. | Ask for a short, user-facing justification as part of the proposal by asking which evidence supports the choice and which alternative remains plausible. Store an attributable pointer and a typed reason. | The fact that someone stated a rationale can be verified. Its causal truth cannot be established by repeating it. |
| What followed? | Join the ruling to the published, rejected or withdrawn subject. Later confirmation, reversal or downstream effect requires its own evidence. | A model recommendation is an output. The decision of a delegated agent, a human countersignature and an observed external result can occur at different times. | The state transition is replayable. A claim about real-world success needs a witness with its own time and provenance. |

Turpin et al. showed that biased cues could change answers while plausible explanations omitted those cues. Lanham
et al. intervened on generated reasoning and found that reliance on it varied across tasks and models. A sentence
such as “the check passed” can be verified against the check. A generated sentence such as “I chose this because
the check passed” is the agent's account, even if the check really did pass.

| Evidence about visible reasoning | What is documented |
| --- | --- |
| Faithfulness studies | These are empirical failure modes. They do not show that every explanation is false. [Turpin et al.](https://arxiv.org/abs/2305.04388) · [Lanham et al.](https://arxiv.org/abs/2307.13702) |
| Anthropic | A thinking block can expose a summary, potentially produced by a different model, or omit readable text. A signature carries opaque encrypted material. A distinct `redacted_thinking` block can carry encrypted data after safety redaction. An omitted display has different provenance from a redacted block. [Thinking](https://platform.claude.com/docs/en/build-with-claude/thinking) |
| OpenAI and Google | OpenAI distinguishes optional reasoning summaries from opaque reasoning items and encrypted content used for continuity. Gemini distinguishes thought summaries from encrypted thought signatures used across calls. A client can observe a summary and an opaque artifact for the same response. [OpenAI reasoning](https://developers.openai.com/api/docs/guides/reasoning) · [Gemini thinking](https://ai.google.dev/gemini-api/docs/thinking) |
| Antidistillation research | Savani et al. demonstrate a sampling method that alters the next-token distribution of reasoning traces to reduce their value as student-training data while maintaining measured teacher utility. *Answer-then-Edit* studies edits to a reasoning skeleton after generating the answer. These are demonstrated research techniques. Their deployment in the named APIs is **not verified**. [Antidistillation Sampling](https://arxiv.org/html/2504.13146) · [Answer-then-Edit](https://arxiv.org/html/2607.20440) |
| Decoy content in a harness | A third-party account of the Claude Code leak reports a flag requesting decoy **tool definitions** in a system prompt. Anthropic acknowledges anti-distillation defenses. Production activation, users affected, and deliberate fabrication of user-visible reasoning summaries are **not verified**. A decoy definition and a fabricated tool execution are different claims. [Third-party report](https://www.modemguides.com/blogs/ai-news/claude-code-leak-architecture-analysis) · [Anthropic on defenses](https://www.anthropic.com/news/detecting-and-preventing-distillation-attacks) |

Label any *already returned* reasoning artifact by producer, representation and source. Use `Raw` only when the
source explicitly documents an untransformed exposed artifact. Preserve `Unknown` when the harness has no such
contract. `Absent` means the named observer received no artifact, with coverage recorded. No one needs to elicit
or retain private chain-of-thought. Build the explanation from witnessed inputs, calls, outputs, a stated proposal
rationale and the ruling.

## One decision record

`Decision` is a **private read shape** over a completed choice. The common shape lets a reader compare a human
ruling, an agent's delegated repository decision and a later human confirmation. Each source keeps its own
authority rules. An open ADR offers options but has no completed decision. An automatic consequence of a signed
choice references that choice as its cause.

The Effect Schema v4 sketch below uses proposed contract names for the existing value shapes and a few references.
`DecisionRef` identifies an organization/stream/event or a repository/commit/path. `ChoiceLabel` preserves the
offered label verbatim. `SubjectRef` names a proposal ID and digest, a claim revision and creating proposal ID, or
an ADR and its frozen bytes. `PinnedRef` includes store, immutable target, digest of the retained bytes, and span
with units where applicable. `EvidenceRef` also allows existing sources without fixed bytes. `ClaimRevisionRef` is
a tenant-scoped work item and revision. `QuestionRef` points to a versioned form or a pinned ADR question. The
sketch omits module wiring and presentation annotations.

~~~ts
import * as S from "effect/Schema"

const Instant = S.DateTimeUtcFromString
const Person = S.TaggedStruct("Person", { memberId: MemberId })
const Agent = S.TaggedStruct("Agent", {
  memberId: MemberId, agent: AgentRunName,
  model: S.OptionFromOptionalKey(S.String),
  session: S.OptionFromOptionalKey(SessionLabel)
})
const Actor = S.Union([Person, Agent]).pipe(S.toTaggedUnion("_tag"))
const Decider = S.TaggedUnion({
  Direct: { actor: Actor },
  Delegated: { actor: Actor, principal: Actor, grant: PinnedRef }
})

const Account = S.TaggedUnion({
  ReasonCode: { code: ClosedRationaleCode },
  Stated: { by: Actor, statement: PinnedRef },
  Unrecorded: {}
})
const Choice = S.TaggedUnion({
  Offered: { label: ChoiceLabel },
  Other: { verbatim: PinnedRef } // Preserve a person's exact answer outside the list.
})
const Recommendation = S.TaggedUnion({
  Offered: { label: ChoiceLabel, by: Actor },
  ByRule: { label: ChoiceLabel, rule: PinnedRef },
  Unattributed: { label: ChoiceLabel }, // Legacy source supplies a label only.
  NoneOffered: {},
  Unknown: {}
})
const ReasoningArtifact = S.TaggedUnion({
  Raw: { producer: ProducerRef, provenance: PinnedRef },
  ProviderSummary: { producer: ProducerRef, provenance: PinnedRef },
  HarnessSummary: { producer: ProducerRef, provenance: PinnedRef },
  Redacted: { producer: ProducerRef, provenance: PinnedRef },
  Encrypted: { producer: ProducerRef, provenance: PinnedRef },
  Absent: { observer: ProducerRef, coverage: Coverage },
  Unknown: { observer: ProducerRef }
})
const Trace = S.TaggedUnion({
  Referenced: {
    recorder: ProducerRef, segment: PinnedRef, coverage: Coverage,
    reasoningArtifacts: S.Array(ReasoningArtifact)
  },
  Unavailable: { observer: ProducerRef, coverage: Coverage },
  NotApplicable: {}
})

export class Decision extends S.Opaque<Decision, { readonly brand: unique symbol }>()(
  S.Struct({
    id: DecisionRef, subject: SubjectRef, question: QuestionRef,
    options: S.NonEmptyArray(ChoiceLabel), recommended: Recommendation, chosen: Choice,
    decider: Decider, signedWith: S.OptionFromOptionalKey(KeyId),
    offeredEvidence: S.Array(EvidenceRef),
    observedOpens: S.OptionFromOptionalKey(S.Array(OpenReceiptRef)),
    consideredAsStated: S.OptionFromOptionalKey(S.Array(EvidenceRef)),
    reliedOnClaims: S.Array(ClaimRevisionRef),
    probeResults: S.Array(ProbeResult), trace: Trace, proposalRationale: S.OptionFromOptionalKey(Account), rulingRationale: Account,
    rivalReading: S.OptionFromOptionalKey(PinnedRef),
    supersedes: S.Array(WholeOrPartDecisionRef), confirms: S.Array(DecisionRef),
    validFrom: S.OptionFromOptionalKey(Instant), recordedAt: Instant,
    basisDigest: Digest
  })
) {}
~~~

`ProducerRef` names provider/harness, version and reported model when known. The observer of absence can be a
collector. Reasoning artifacts describe source representations only. A redacted encrypted block may bear both
descriptors referring to the same artifact. A human ruling can have opening receipts while provider reasoning is
inapplicable. An old ADR with a calendar date supplies only date precision. A historical adapter returns an
incomplete record with missing fields identified until it can pin the record to a timed repository observation. It
must never manufacture a midnight ruling, a grant, a signature or a missing option.

Validate the cross-field rules at admission. Offered labels are distinct, the recommendation and any offered
choice are members, and the authorized actor signed the selected subject. A written-in answer has separate
verbatim evidence and counts as against an explicit recommendation. A missing recommendation yields unknown
agreement. `validFrom` supplies the reviewed claim start only for publication. A rejected proposal's requested
start lives on that proposal. Withdrawal carries an event time and terminal masking semantics. For other
decisions, a valid time exists only when the source states an effective start. `recordedAt` is when the record
became known, at its source precision. It never comes from `openedAt`.

~~~mermaid
flowchart LR
  E["Pinned evidence and probe results"] --> P["Proposal ID and canonical digest"]
  P --> B["Review basis with options and exact references"]
  V["Current published revision"] -->|"withdraw"| B
  A["Authorized decider"] -->|"signs subject, outcome and basis digest"| R["Ruling event"]
  B --> R
  R -->|"same command"| O["Published revision or disposition"]
  R --> D["Private decision read"]
  P --> D
  D -. "authorized lookup by digest and span" .-> T["Retained scrubbed trace"]
~~~

**Smallest command change.** Add `basis` to `AcceptProposal`, `RejectProposal` and `WithdrawPublication`. Let the
host assemble it from a versioned review form and the actual interaction and pass its canonical public-safe fields
and private references into pure `decide`. A question such as “Publish this pending proposal?” has a finite menu.
Derive its wording and offered actions from a frozen template **and the options actually offered**. For
withdrawal, record the actual offer to withdraw or keep the current publication if both appeared. A dismissal
leaves no ruling. Treat a proposal as a recommendation to accept only when the proposer explicitly made that
recommendation. An automatically generated challenge might offer none.

The basis fills the gaps in the event and its joined subject. It carries the form/version and offered option IDs,
recommendation and source (or unknown), an optional evidence-open receipt set, additional referenced evidence and
explicit claim dependencies, stated rationale or closed code, optional trace and objection pointers, and relevant
decision links. A reducer derives actor, chosen outcome, subject IDs, support, probe results and clocks wherever
already available. The proposed private read preserves the proposer’s rationale separately from the ruler’s, even
when the two actors are the same member. It keeps “no receipt collection” distinct from “collection active and
zero observed opens”. For a rejection, D25's closed return reason alone can be the ruler's `ReasonCode`. A private
proposal justification can reuse its queue-only note or a pinned statement in agent-record. The decision basis can
name a digest of that statement if it was part of the review. A withdrawal with no stated reason must display
“reason unrecorded”, until the product adopts a closed reason or explicitly permits a private attestation.

**Exact bytes.** Compute a versioned SHA-256/JCS ruling challenge over tenant, item, subject (including proposal
ID and its digest for accept/reject, reviewed revision and creating proposal for withdraw), reviewed head,
outcome, command ID, and `basisDigest`. Include the closed return code, actual probe observations, evidence
identities, digests, observation labels and time, explicit recommender and any live rival reading in the canonical
basis when used. Sign what was presented. Changing a byte of a pinned object or a meaningful basis field changes
validation. Sort sets by the profile and preserve displayed option order. Resolve and hash the same canonical bytes
on open, signing and replay. If a probe changes after the panel was prepared, present the new basis for signature.
A source without stable bytes is labelled unpinned. Exact-byte ratification then covers the recorded description
of that source only.

Persist the verified challenge digest, profile version and enough structured basis to reconstruct it on the
**primary ruling event**. Carry references to sensitive bytes. Do not repeat the basis on
`PublicationVersionPublished` or claim a second signature for each automatic duplicate closure. Link those events
through the causing command. The existing passkey rule authenticates the host's verification at commit. Under the
dictionary's discard rule, an independent offline verifier would need a separately retained assertion,
authenticator context and key history. Resolve D16's inconsistent retention wording before promising that stronger
property.

## Where it sits among the kinds

A decision is **the event that exercises authority over its subject**. A claim is the statement whose standing can
change. A decision can uphold, reject or withdraw it. A later decision can confirm a previous choice without
creating a new factual claim. The packet already removed a separate Decision entity in
`explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:257-271`.

On the four-kind proposal, a scratchpad edit can be ephemeral, an agent's memory can retain revision and rollback,
and shared notes can keep authorship and history. None needs a review form on every keystroke. When a person or a
dreaming pass promotes a draft into a claim proposal, retain the source revision and submitter. The acceptance or
rejection is a decision. A consequential future automatic promotion similarly needs a named policy, scope, cause
and disposition. This accounts for rejections and withdrawals, which a generic “promotion” field would miss. The
open taxonomy can change without changing the ruling's identity.

## Queries

| Question | Read, joins and limit |
| --- | --- |
| Why is T-17 held Cleared? | Before withdrawal, call `GetWorkItem(goals/t-17#1, validAt=Dec 2 12:00, knownAt=Dec 3 10:00)`. Revision 2 is Cleared from Dec 2 10:00, learned Dec 3 09:00. At the same valid time but known Dec 2 18:00 the answer was Blocked. Under reviewer authority, follow `GetWorkItemVersions` to the version's proposal, support, accept-time probes, ruler and accepted event. The new private decision read adds the basis, recommendation and stated rationale. After the Dec 4 withdrawal, the member read returns Withdrawn **for both cutoffs**. `explorations/federated-knowledge/design/00-spine.md:325-347` and `:472-505` |
| What did the ruler see before ruling? | Existing `openedAt` and submitted support answer “when was the panel opened and what was cited?” `OpenEvidence` now checks the referenced source now. Proposed private `GetDecision` resolves the signed review basis, exact offered evidence and successful open receipts bound to that review session **before** signing. Display fetched pointer/digest, time, mismatch and missing coverage. A self-report may add “I considered X”. Actual perception, reading order without receipts, or complete attention cannot be recovered. |
| Which decisions rested on a claim later withdrawn? | In a private projection invert `reliedOnClaims = (org, item, revision)` and join to that item's subsequent `PublicationWithdrawn`, retain the dependent decision's time and subject and flag it for review. Distinguish a cited source from an explicit dependency. The five existing evidence pointer types do not include claim revisions. An empty historical index has unknown coverage. Restrict results to authorized subjects and expose a withdrawal tombstone wherever withdrawn content must be masked. No cascading automatic reversal. |
| Which choices were made by an agent under delegation and still lack confirmation? | Today use `bun run beep decisions list --unconfirmed explorations/federated-knowledge`. It checks confirmations across folders and separately reports older prose-only cases. Superseded confirmations do not count as active. For the common read, select `decider.Delegated` with an agent actor and anti-join active `confirms` edges. A recorded human grant does not confirm a later choice. Pilot claim rulings have no eligible agent deciders. |
| Show every decision taken against a recommendation. | Today use `bun run beep decisions list --against` for all folders. For ruled claims, compare the selected option ID to the one explicitly recommended on the signed form. Keep a human write-in as against and a missing or unattributed recommendation distinguishable. A known label can be compared even when its author is unknown. Report unknown coverage and unoffered recommendations separately from disagreements. |

The two existing CLI reads implement their own coverage rules in
`packages/tooling/tool/cli/src/commands/Decisions/Decisions.task.ts:170-225` and `:245-299`.
`GetDecision` and the cross-item dependency and recommendation reads above are proposals.

## Pilot scope

**Goal 1 can prove the important part in memory.** Add the versioned basis and digest profile to the planned
contract, four commands and five events staying as counted in the brief. Reuse the existing IDs, signer, support,
clocks, typed reasons and probes. Keep optional observations absent on sources that did not collect them. No new
server, transcript copy, global event order or sixth event is needed. Keep a private decision read as a pure fold
first. Add these assertions to the planned T-17 and command-retry fixtures when Goal 1 runs.

1. At **every committed stream prefix**, a fresh fold from initial state reproduces the recorded head,
   pending/ruled IDs, versions, withdrawal and both-time answers. Independently reconstruct each expected accepted
   version from the submitted proposal, verified command fixture and accept-time observations. Compare to the
   actual `PublicationVersionPublished` bytes under its encoding. Re-reading the same published fields on both
   sides is insufficient.
2. Every explicit accept/reject occurrence joins to exactly one earlier submit on the **same tenant and item by
   proposal ID**, even when two proposals hash alike. Accept's version has that same ID and command ID. Each
   automatic duplicate return joins its own submitted ID and one causing accept. Every withdrawal joins the
   version at its reviewed head, which joins its creating proposal. Missing or ambiguous parents fail the audit.
3. Re-signing is required after swapping identically worded proposals, changing a return reason, changing a
   displayed probe answer, moving a span, replacing a recommendation or changing a rival reading. Replay
   recomputes the profile and digest using recorded bytes. Replaying projections or retrying a committed command
   produces one primary choice. An unavailable trace or currently unreadable source never changes the historical
   outcome. Report the missing evidence as unavailable.
4. Exercise failure cases including an orphan ruling, version without accept, duplicate closure counted as a
   personal
   rejection, expired trace, wrong-tenant reference and a stale review basis. Verify the public projection masks
   even historical answers after withdrawal and excludes free prose. Internal audit may retain structural
   references under access policy.

**Goal 2 can measure what a real reviewer actually opened.** The host verifies a real passkey challenge, issues
scoped fetch receipts and pins the rendered basis. Compare “offered” and “opened” on a single T-17 review before
adding click collection. Record successful reads at the server including the expected and observed digest. A tab
in focus or a span duration supplies no proof of comprehension. Private `GetDecision` should recheck current
viewer permissions when dereferencing each pointer. Goal 3 can give the reviewer an explicit place to state or
attach a rival reading and measure the time it costs. Offering a dated form only when it changes a consequential
choice limits reviewer burden.

**Keep the trace owner responsible for retention and erasure.** Hash scrubbed bytes, cap optional references and
fetch excerpts only on an authorized request. A secret scrubber leaves client names, business facts and sometimes
privileged prose. Store roles and structured reason codes in broadly readable projections. Keep rationales and
rivals in the private review path, render them as inert quoted data, and omit them from model feeds, tool
instructions and synced claim files. Even an authentic, signed passage can contain untrusted instructions. If
evidence expires or is erased, preserve a permitted tombstone with coverage and time. A hash cannot reconstruct
erased bytes. Storing one reference per decision avoids multiplying transcript storage, retention obligations and
access paths.

**Wait for a demonstrated reader or policy.** Build a reverse `ClaimRevisionRef` index when dependent claims are
admitted, a cross-packet decision dashboard when the two existing CLI reads fall short, and a PROV export when a
consumer needs it. Defer delegated claim ruling, universal click logs, analyst search over rationale prose,
model-card ingestion, and dream-pass dispositions until their respective authority and access rules are decided.
The initial pilot builds claims of record. An auditor read of withdrawn content, if ever authorized, needs an
explicit retention and reader policy. Replaying structural evidence can be useful even when nobody may reopen the
underlying content.

## Findings

1. **L26-1.** Foundry's closest precedent is one queryable record per successful governed Action, linked to the
   edited objects. Copy that granularity. Keep a single signed acceptance distinct from its version and automatic
   duplicate closures.
2. **L26-2.** `openedAt` proves the review screen opened. A manifest can prove what was offered, and a fetch
   receipt can prove what the server returned. A person's attention and a model's causal reasoning exceed those
   observations.
3. **L26-3.** Bind proposal ID, decision basis, closed return reason and any recorded rival reading to the ruling
   challenge. Resolve identical content and retries by subject and command identity. Preserve uncertainty about
   any missing bytes or delegated grant.
4. **L26-4.** Treat an agent's explicit rationale as a statement made at proposal time. Label exposed reasoning by
   producer and representation. Provider summaries and encrypted tokens are documented. Deliberate falsification
   of ordinary customer-visible summaries is **not verified**.
5. **L26-5.** A decision is the authority-bearing event. A replayable private projection gives it the same
   questions and fields across human and delegated sources. The common projection grants no new power to agents.
6. **L26-6.** The missing lease event in the essay motivates independently reconstructed state at every
   prefix, typed causal joins for automatic effects and a named event whenever a new policy can silently change
   standing.

## Open questions for Benjamin

**1. How much review evidence should the first hosted ruling capture?**

- **Signed offer plus successful explicit opens (Recommended).** Pin the form and evidence list and record
  successful fetches made from that review. It answers both what was offered and what the server returned, with
  bounded private metadata.
- **Signed offer only.** Keep the signed panel and current `openedAt`. The audit can say what was available.
  Visits to individual sources remain unknown.
- **Explicit consideration statement.** Add a reviewer-attested subset of evidence to the signed offer and opens.
  This records the reviewer's account at the cost of another review step.

**2. How should a signer preserve an unresolved rival reading?**

- **Optional pinned objection (Recommended).** Sign a private reference to the rival interpretation and its source
  when the signer wants to ratify with doubt. Ordinary rulings incur no extra writing.
- **Structured unresolved code only.** Sign a closed mark when a rival remains. The review stays short but the
  auditor cannot reconstruct the alternative from the mark alone.
- **Return until resolved.** Require a new proposal for cases with a material unresolved objection. This trades
  slower resolution for a narrower acceptance rule.

**3. What proof should survive if the verifying host is later in dispute?**

- **Retain a restricted signature receipt (Recommended).** Keep the
  assertion and the verification material with versioned key history under a restricted retention policy.
  The knowledge journal can cite its digest. This makes the exact signed basis independently checkable.
- **Retain the host attestation only.** Store the verified key ID, digest and profile. Auditors can replay
  the decision and inspect what the host attested, and must trust that host for the passkey verification.
