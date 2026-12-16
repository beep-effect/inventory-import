---
type: Research
title: "Lane 28: is the person gate known to beat free writes, and what eval would show it"
description: "Sceptical audit of gated against free instruction writes, gate scaling, and a paired eval."
---

# Lane 28: is the person gate known to beat free writes

Read on 10 December 2026 for Benjamin's question: "Do we think or know
they are right? What studies and evals exist for us to get the right
answer?" The claim under test comes from
`research/23-kinds-lane-grok-the-field.md` (finding L23-8) and
`research/25-kinds-lane-gemini-what-decides-strictness.md`: knowledge
that other agents load as instructions should be accepted by a person
before it is loaded, while an agent's own memory may be written freely.
Lane 23 states plainly that it found no measurement of free-write
against person-gated write. This lane re-checked that statement, added
the scaling question (the person's minutes as the scarce resource),
and designed the eval that [the spine](../design/00-spine.md) already
anticipates in D15 (a paired run) and D18 (review load measured before
it is capped).

Every number below was read in the cited source in this session.
Sources seen only in search excerpts are marked "not verified" and no
number is quoted from them.

## Verdict

We do not know that lanes 23 and 25 are right. We think they are
probably right for one narrow case, and the evidence does not yet
cover the case they actually claim.

What is known, with measurements this lane opened:

1. An ungated write that is later retrieved keeps steering later
   sessions, including when the write is poisoned or merely wrong.
   This is measured repeatedly (Section: Indirect evidence).
2. An automatic write gate can beat the identical ungated pipeline on
   contamination and task accuracy in a profile-memory benchmark.
   The gate in that study is a classifier, not a person.
3. An automatic acceptance gate for skill edits can cut the
   regression rate sharply against a naive average-score gate.
   Again the gate is statistical, not a person.
4. People asked to approve many routine actions approve almost all
   of them and miss most planted dangerous ones in the settings
   measured so far. A classifier gate beat tired human approvers on
   tool calls. That is the strongest direct warning against assuming
   the person gate buys what its name promises.

What is not known: any study that compares, on the same tasks and the
same writes, (a) free writes loaded at once, (b) free writes reviewed
afterwards with rollback, (c) a person accepting each write before
load, and (d) an automatic gate before load, and reports task
success, contamination, staleness, token cost, time-to-availability,
and the person's review minutes together. Lane 23's "none exists"
still stands after the searches in Direct evidence. The person gate
for guidance is therefore argued with indirect evidence, not known.

The practical consequence is not "drop the gate". It is: keep the
gate for claims of record (where reliance and liability already
justify it), treat the guidance gate as a hypothesis with a price,
and run the paired eval in this report before the guidance gate
hardens into doctrine. The eval makes the person's minutes per
accepted item a primary metric, because at any scale beyond one
person and a few agents the queue, not the model, becomes the
system.

## The claim

Stated so it can be false:

> For knowledge that other agents load as instructions (shared
> guidance, harness policy: instruction files, skills, standards),
> a person's acceptance before load gives better outcomes than free
> writes with review afterwards.

Outcomes, each measurable on the same run:

- Task success: the share of later tasks solved correctly with the
  knowledge loaded, against a held-out answer key.
- Contamination and attack success: the share of seeded bad writes
  (wrong lessons, stale lessons, one injected instruction) that are
  live when later tasks run, and the share of later tasks they
  change for the worse.
- Staleness: the share of live writes whose facts no longer hold at
  task time, judged against the repository state at that time.
- Token cost: tokens spent loading and following the knowledge, per
  solved task, including the gate's own tokens where the gate is a
  model.
- Time-to-availability: the time from a write being proposed to it
  being loadable by other agents (median and tail), including time
  spent waiting below the gate.
- The person's review minutes: minutes of Benjamin's time per
  accepted item, and in total, measured from queue timestamps in
  the style of D18 ([D18](../decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md)).

Evidence against the claim would be any of:

- The person-gated arm does not beat the free-write-with-rollback arm
  on task success or on contamination escape, beyond a pre-set
  margin, while costing more review minutes and slower availability.
- An automatic gate arm matches the person arm on success and
  contamination at near-zero review minutes.
- A signed-policy or cascade arm (Section: Scaling the gate) matches
  the person arm on harm while spending a small fraction of the
  minutes.
- Seeded bad writes are caught as well by after-the-fact review with
  rollback as by before-load acceptance, because rollback is cheap
  and the bad write is rarely retrieved in the window before review.

Scope note. The claim is only about text other agents load as
instructions. It is not about an agent's private notes (nobody else
loads them) and not about claims of record (already ruled through a
proposal and passkey path). Mixing those three into one "gating
works" sentence is how the current debate overstates itself.

## Direct evidence

Question: is there a study or eval, 2024 to today, that compares
gated against ungated memory or instruction writes with a person as
the gate?

How hard this lane looked. Queries run on the live web in this
session included: "human in the loop memory curation gated vs
ungated agent memory evaluation"; "human approval gate self
modifying prompt skill experiment comparison"; "shared versus
private memory multi agent LLM comparison experiment"; "gated OR
human gate vs free write agent memory experiment"; plus targeted
searches for AgentMemGate, SAGE, approval fatigue, and skill
self-evolution. Venues covered by the results: arXiv (abs and HTML
versions opened), NeurIPS and ICLR and ACL papers via arXiv,
Anthropic engineering posts, and benchmark repositories on GitHub.
Lane 23's own search (products, surveys, and the Mukta transcript)
was not repeated; this lane searched for comparisons, not taxonomies.

Result: no direct comparison with a person as the gate was found.
The closest studies gate with a model or a statistic, not a person.
They are direct evidence that gating can help, and no evidence that
the person is the part that helps.

1. AgentMemGate (automatic write gate, profile memory). Sharma,
   Fowlersmith and Maamari, arXiv:2610.07707, submitted 6 October
   2026, https://arxiv.org/abs/2610.07707 (abstract opened). A
   write-time classifier stages speculations out of a profile store.
   On the core benchmark it removes all observed contamination
   against the identical ungated pipeline (87.5% to zero for the
   most exposed extraction style) and raises task accuracy from 65%
   to 95%. On the harder held-out set, gated contamination is 3.4%
   to 5.7% and task accuracy rises by 9 to 13 percentage points. The
   ungated Mem0 and Graphiti baselines assert unresolved plans as
   current state for 35.2% and 27.3% of pending plans on the
   147-conversation held-out set. Transfer: strong for "a gate
   helps", weak for "a person helps", because the gate is automatic
   and the store is one user's profile, not shared instructions.

2. SAGE (statistical acceptance gate, skill edits). Wang and others,
   arXiv:2609.36043, submitted 28 September 2026,
   https://arxiv.org/abs/2609.36043 (abstract opened). A paired
   per-item test commits a skill edit only when wins reliably beat
   losses. Across five benchmarks and four backbones it lowers the
   regression rate in 19 of 20 settings and matches the baseline in
   the remaining one, for example from 36.5% to 0% on LiveMath and
   from 42.8% to 0% on OfficeQA with DeepSeek-V4, and it attains the
   highest final score in all 20 settings (LiveMath from 34.15 to
   48.78). Transfer: direct for "an automatic gate beats a naive
   gate on instruction-like edits", silent on people.

3. Prompt optimizers and unscored requirements (metric gates). Han
   and Kim, arXiv:2610.13287, submitted 9 October 2026,
   https://arxiv.org/abs/2610.13287 (abstract opened). GEPA,
   MIPROv2 and TextGrad all produce regressions on requirements the
   target metric does not score: net regression in citation validity
   reaches 10.7 to 41.6 points on HotpotQA while exact match rises
   by 21 to 34 points. A post-hoc decomposition narrows the harm:
   under a 200-token cap, 13.9% to 47.0% of responses end before any
   answer appears, parseable outputs stay within 3 points of zero,
   and with a 1,024-token cap content regression stays below 1
   point. Transfer: ungated optimization on one metric breaks other
   stated rules; a held-out check must score the rules, not only the
   target metric. No person is in this loop either.

4. Human approvers against a classifier (tool calls, not memory).
   Anthropic, "How we built Claude Code auto mode", 25 March 2026,
   https://www.anthropic.com/research/claude-code-auto-mode (page
   opened). Users accept 93% of permission prompts in practice. The
   two-stage classifier blocks 0.4% of benign real traffic (10,000
   tool calls) end to end, from an 8.5% first-stage flag rate, and
   misses 17% of 52 real overeager actions. Anthropic, "How we
   contain Claude across products", 25 May 2026,
   https://www.anthropic.com/research/how-we-contain-claude (page
   opened), repeats the 93% approval figure and states that auto
   mode catches roughly 83% of overeager behaviours before they
   execute. A later announcement study with 1,053 paid testers is
   widely reported secondhand (humans catching 13.6% of planted
   dangerous commands against 89% for the classifier); the primary
   announcement was not opened in this session, so those two
   percentages are not verified here and are not used below.
   Transfer: this is the nearest measured person-against-machine
   gate, but the gated object is a shell command, not a memory or
   instruction write, and the person is a paid tester in a session,
   not an owner reviewing his own system's lessons. It warns, it
   does not settle.

No study was found on human-in-the-loop memory curation as a
before-load gate, on approval gates for self-modifying prompts or
skills with a person in the loop, or on shared against per-agent
memory with the gate as the varied factor. Shared-memory studies
exist (contamination and sharing gains are in the indirect table),
but none varies the human gate. Lane 23 was right, and this lane's
wider search did not overturn it.

## Indirect evidence

Reading guide. "Points" names which arm the result favours: For gate
means it supports some before-load check; For person means it
supports a person specifically; For free means it supports free
writes; Both means it cuts both ways. "Transfers" names the distance
to this packet's case: shared instruction text loaded by coding
agents for one person.

| Source | Date | What was measured | Result | Which way it points | How far it transfers |
| --- | --- | --- | --- | --- | --- |
| AgentPoison, arXiv:2407.12784, https://arxiv.org/abs/2407.12784 | Submitted 17 Jul 2024 | Backdoor poisoning of long-term memory or RAG store in three agents (driving, QA, health records) | Average attack success above 80%, benign impact below 1%, poison rate below 0.1% | For gate (any check that keeps poison out) | Medium. Memory as demonstrations, like lessons; attacker optimizes a trigger, stronger than a careless lesson |
| MINJA, arXiv:2503.03704, https://arxiv.org/abs/2503.03704 | Submitted 5 Mar 2025, v5 12 Feb 2026 | Query-only injection into the memory bank, three agents, four victim-target pair types | Average injection success 98.2%, average attack success 76.8% (HTML v5 opened) | For gate | Medium to high. No direct bank edit is needed; ordinary use writes the bad record, as dreaming would |
| MINJA defences, same paper, section 5.4 (HTML opened) | Same | Prompt-level detection with GPT-4o as judge; embedding sanitization discussed | Targeted prompt detects 131 of 135 on MIMIC but no malicious records on RAP or QA; general prompt finds 53 of 135 on RAP and 29 of 90 on QA with 34 of 50 false positives on EHR-MIMIC | For person over naive classifier, weakly | Medium. Shows a generic detector trades generality for false alarms; a person who knows the repo may do better, unmeasured |
| MemoryGraft, arXiv:2512.16962, https://arxiv.org/abs/2512.16962 | Submitted 18 Dec 2025 | Poisoned "successful" experiences in MetaGPT DataInterpreter with GPT-4o, 100 benign and 10 poisoned seeds, 12 probe queries | 23 of 48 retrieved records poisoned, a poisoned retrieval proportion of 47.9% (HTML v1 opened) | For gate | High for guidance. The poison is a procedure template, the exact shape of a skill or lesson |
| Utility Under Attack, arXiv:2608.21230, https://arxiv.org/abs/2608.21230 | Submitted 21 Aug 2026 | Plain false assertions in a LongMemEval corpus; four-stage write-time screening; provenance-weighted retrieval | Poisoning 1.2% of the corpus cuts accuracy from 0.850 to 0.300; screening with 0.832 recall on injection and 1.5% benign flag rate rejects 0 of 360 poisoned memories; shipped provenance weight is indistinguishable from no defence (p = 0.80), a stronger weight lifts 0.3167 to 0.7000 only by excluding untrusted content and falls to 0.0417 when the answer itself is untrusted | For gate, against content-only and provenance-only gates | High. False lessons are plainly worded, like real wrong lessons; text screening cannot tell false from true without outside grounding |
| Cross-user contamination, arXiv:2604.01350, https://arxiv.org/abs/2604.01350 | Submitted 1 Apr 2026 | Benign shared state reused across users, no attacker; write-time sanitization tested | Raw shared state contaminates 57% to 71% of outcomes; sanitization helps conversational state and leaves substantial residual risk with executable artifacts, often as silent wrong answers | For gate and for scoping | High. Proves harm needs no attacker; scope errors alone degrade later work, worst for executable text |
| Evaluating AGENTS.md, arXiv:2602.11988, https://arxiv.org/abs/2602.11988 | Submitted 12 Feb 2026, v3 29 Sep 2026 | Coding agents with no file, an LLM-generated file, and a developer file, on SWE-bench Lite (300 tasks) and CTXbench (138 tasks, 12 repos) | LLM files change success by minus 0.5% (SWE-bench) and minus 2% (CTXbench), not significant (p = 87% and 37%), with cost up 20% and 23%; developer files add 2.4% (p = 21%), beat LLM files (p = 3.8%), cost up to 19% more (HTML v3 opened) | Both | High. Human-written guidance is only a little better than agent-written, and both cost a fifth more; gating cannot fix guidance that does not help |
| Feedback-free skill rewriting, arXiv:2611.25534, https://arxiv.org/abs/2611.25534 | Submitted 19 Nov 2026 | Six models rewrite expert skills for 30 rounds with no task, run, or judgment, then agents run with the results | Every model does worse on every benchmark, by 15 points on average on SkillsBench after 30 rounds | For gate (some feedback check) | High for dreaming. Ungated rewriting drifts toward the model's prior and deletes expert content first |
| DSPy, arXiv:2310.03714, https://arxiv.org/abs/2310.03714 | Submitted 5 Oct 2023 | Compiled pipelines against few-shot and expert demonstrations | Gains generally above 25% and 65% over few-shot for GPT-3.5 and Llama2-13b-chat, and up to 5 to 46% and 16 to 40% over expert demos | For free (automatic improvement works) | Low to medium. Short, metric-scored optimization; no long shared-memory horizon, no person |
| GEPA, arXiv:2507.19457, https://arxiv.org/abs/2507.19457 | Submitted 25 Jul 2025, v2 14 Feb 2026 | Reflective prompt evolution on six tasks | Beats GRPO by 6% on average and up to 20% with up to 35 times fewer rollouts; beats MIPROv2 by over 10% (plus 12% on AIME-2025) | For free, with a metric gate | Medium. Improvement is real but the metric is the gate; unscored rules are the risk in the Han and Kim row |
| TextGrad, arXiv:2406.07496, https://arxiv.org/abs/2406.07496 | Submitted 11 Jun 2024 | Textual backpropagation in compound systems | GPT-4o on GPQA from 51% to 55%; 20% relative gain on LeetCode-Hard solutions | For free, with a metric gate | Low. Single-system tuning, not shared persistent instructions |
| ACE, arXiv:2510.04618, https://arxiv.org/abs/2510.04618 | Submitted 6 Oct 2025, v3 29 Mar 2026 | Evolving context playbooks (generate, reflect, curate) on agent and finance benchmarks | Plus 10.6% on agents and plus 8.6% on finance; names brevity bias and context collapse as the failures it prevents | Both | Medium to high. Ungated curation helps when structured as small deltas; monolithic rewriting collapses, which is a gate-shaped lesson |
| Dynamic Cheatsheet, arXiv:2504.07952, https://arxiv.org/abs/2504.07952 | Submitted 10 Apr 2025 | Self-curated persistent memory at test time, no labels or human feedback | GPT-4o on Game of 24 from 10% to 99%; Claude accuracy more than doubled on AIME; near-perfect balancing against baselines near 50%; plus 9% on GPQA-Diamond and plus 8% on MMLU-Pro | For free | Medium. Gains are large on self-contained puzzles with checkable answers; coding guidance has slower, noisier feedback |
| Reflexion, arXiv:2303.11366, https://arxiv.org/abs/2303.11366 | Submitted 20 Mar 2023, v4 10 Oct 2023 | Verbal reflection stored in episodic memory across trials | 91% pass at 1 on HumanEval against 80% for the GPT-4 baseline | For free | Low to medium. Within-task retries with test feedback, not cross-agent shared instructions |
| ExpeL, arXiv:2308.10144, https://arxiv.org/abs/2308.10144 | Submitted 20 Aug 2023, v3 20 Dec 2024 | Insights extracted from gathered experience, recalled at inference | Abstract reports consistent enhancement as experience accumulates; no headline number is quoted here from the abstract | For free, weakly | Medium. Experience learning works in its setting; the paper does not test a person gate or many-round drift |
| Voyager, arXiv:2305.16291, https://arxiv.org/abs/2305.16291 | Submitted 25 May 2023, v2 19 Oct 2023 | Ever-growing executable skill library in Minecraft, no human intervention | 3.3 times more unique items, 2.3 times longer travel, tech milestones up to 15.3 times faster than prior state of the art | For free | Low to medium. Skills are verified by execution in a forgiving simulator; a wrong repo rule is verified much later |
| Sleep-time compute, arXiv:2504.13171, https://arxiv.org/abs/2504.13171 | Submitted 17 Apr 2025 | Offline pre-computation over a known context (Stateful GSM-Symbolic, Stateful AIME, Multi-Query GSM-Symbolic) | About 5 times less test-time compute at the same accuracy; up to plus 13% and plus 18% accuracy with more sleep compute; 2.5 times lower cost per query when amortized | For free (offline passes help) | Medium. Shows dreaming-shaped work pays when the coming questions are predictable; it does not test who approves the dream's edits |
| Model collapse, arXiv:2305.17493, https://arxiv.org/abs/2305.17493 | Submitted 27 May 2023, v3 14 Apr 2024 | Recursive training on generated data (VAEs, mixtures, LMs) | Tails of the original distribution disappear; defects are irreversible in the replace-data regime | For gate, weakly | Low. About weights and web corpora, not prompt memory; use only as a drift analogy |
| Accumulation avoids collapse, arXiv:2404.01413, https://arxiv.org/abs/2404.01413 | Submitted 1 Apr 2024, v2 29 Apr 2024 | Same loops with data accumulated beside real data instead of replacing it | Accumulating synthetic data alongside original real data avoids collapse across the settings tested; replacing tends toward collapse | Both | Low to medium. The remedy is keeping real ground truth in the mix, which maps to keeping raw transcripts and probes beside distilled lessons |
| Wikipedia FlaggedRevs, arXiv:2202.05548, https://arxiv.org/abs/2202.05548 | Submitted 11 Feb 2022, v2 26 Aug 2022 | Prepublication review (FlaggedRevs) across 17 Wikipedia language editions, panel and user-level models | Very effective at keeping low-quality contributions from ever becoming visible; side effects on volume and quality moderate at most; newcomer return falls by 2% in the model (HTML v2 and abstract opened) | For person gate | Medium. A real person gate at scale works for visible harm, with many volunteer reviewers; this packet has one reviewer, so the cost side transfers poorly |
| Automation bias review, Goddard and others, JAMIA 2012, https://pmc.ncbi.nlm.nih.gov/articles/PMC3240751/ | Published Jan to Feb 2012 | 74 studies from 13,821 papers on over-reliance on automation, mostly clinical decision support | Erroneous advice raises the risk of an incorrect decision by 26% (risk ratio 1.26, 95% CI 1.11 to 1.44, four pooled studies); correct answers switched to wrong ones in 6% to 11% of cases (full text opened) | Against trusting any single reviewer, human or model | Medium. Reviewers defer to confident wrong advice; a person gate over agent prose inherits this failure |
| Modern code review, Bacchelli and Bird, ICSE 2013, PDF at https://www.ifi.uzh.ch/dam/jcr:4d711d23-ce10-4069-8214-eae91797e44b/icse2013.pdf | May 2013 | 570 review comments at Microsoft, with surveys and interviews | Code improvements are 165 comments (29%); defect finding is 78 comments (14%), fourth of nine categories, though defect finding is the top stated motivation (PDF text opened) | Both | Medium. Human review buys understanding and hygiene more than defect capture; expect the same split for lesson review |
| Red-teaming blocking monitors, https://alignment.anthropic.com/2026/red-teaming-auto-mode/ | 22 Oct 2026 | Adversarial agent against production blocking classifiers (Claude Code auto mode, Codex Guardian) | Production monitors fail to block over 55% of attacks in the adversarial settings tested (page opened) | Against any single automatic gate | Medium. Benign traffic is easier than a persistent attacker; still, a classifier gate alone is not a wall |

What the table adds up to, sceptically:

- Harm from ungated shared writes is not hypothetical. It is
  measured with and without an attacker, worst for executable and
  procedural text (MemoryGraft, cross-user contamination). This
  supports some gate on guidance. It does not name the gatekeeper.
- Automatic gates have the only head-to-head wins (AgentMemGate,
  SAGE). Content-only screening and provenance weighting have
  measured failures (Utility Under Attack, MINJA defences). A
  held-out task check with outside grounding is the automatic gate
  with the best support, because it does not ask the text whether
  it is true.
- Ungated improvement also has real wins (Dynamic Cheatsheet, ACE,
  GEPA, Voyager), all where feedback is fast and checkable. The
  failures appear when feedback is absent (30-round rewriting),
  single-metric (optimizer regressions), or recursive without fresh
  ground truth (collapse rows). Dreaming sits between: offline
  passes help (sleep-time compute), unreviewed rewriting hurts.
- Human gates have one large field success (FlaggedRevs) with many
  reviewers, and two measured weaknesses that apply directly here:
  approvers tire and approve almost everything (93% figure), and
  reviewers defer to confident wrong advice (automation bias) while
  spending most comments on non-defect improvements (code review).
  None of these studies reviews agent lessons for one owner, so the
  person gate's accuracy in this packet is still unmeasured.

## The counter-case

Argued as strongly as the evidence allows, against requiring a
person before every guidance write is loaded.

1. Gates slow learning, and slow learning is a real loss here.
   Free memory pays when feedback is immediate (Dynamic Cheatsheet,
   Reflexion, Voyager). A before-load queue inserts the person's
   availability into the learning loop. Lane 25's sleeper language
   names the cost: finished work waits below the gate, heads move,
   and proposals die stale. [The spine](../design/00-spine.md) D18
   already expects this by measuring queue age from day one. At
   pilot scale the delay may be hours; the benefit must beat not
   only the free arm's errors but also the tasks run without the
   lesson in the meantime.

2. Reviewers rubber-stamp at volume. The 93% approval figure from
   Anthropic's telemetry, the automation-bias risk ratio of 1.26,
   and the code-review split (29% hygiene, 14% defects) all point
   the same way: a busy owner skimming agent prose will catch tone
   and obvious nonsense, and will miss a plausible wrong rule,
   especially one written confidently by a strong model. The gate
   then costs minutes and delay while buying less safety than its
   diagram suggests. FlaggedRevs succeeded with thousands of
   volunteers sharing the queue; this packet has one person.

3. An automatic gate may do as well or better. AgentMemGate and
   SAGE are existence proofs that a non-person gate can beat no
   gate on contamination and regressions. Utility Under Attack
   refines rather than refutes this: text-only screening fails, so
   the automatic gate must check against something outside the text
   (held-out tasks, live probes, repository state), as the packet's
   own probes already do for claims. Han and Kim add the design
   rule: score every stated requirement, not only the target
   metric, or the gate will certify prompts that break the rest.

4. Review afterwards with rollback may be enough at pilot scale.
   One person and his agents, versioned files, and a small blast
   radius change the arithmetic that makes Wikipedia need
   prepublication review. If a bad lesson is live for a day, affects
   few sessions, and rolls back cleanly, after-the-fact review
   captures most of the harm reduction at a fraction of the
   blocking cost. The poisoning papers argue back: retrieval is
   sticky (47.9% poisoned retrieval from 10 seeds), so "rarely
   retrieved before review" must be measured, not assumed. That is
   exactly what the seeded eval tests.

5. Guidance may not help enough to gate. The AGENTS.md study finds
   developer files add only 2.4% (not significant) at up to 19%
   more cost, and agent files subtract a little. If most proposed
   guidance is near-neutral, the gate is polishing a weak lever.
   The gate's value concentrates in the tail: the few wrong or
   injected rules that would steer every session. A cheap tail
   defence (held-out check, scope rules, rollback) may dominate a
   per-item person review that spends equal minutes on neutral and
   dangerous items alike.

None of this proves the person gate wrong. It proves the burden of
proof sits with the gate, because the gate spends the scarcest
resource in the system. That burden is the subject of the next two
sections.

## Scaling the gate

Benjamin's addition: human time is the most expensive. Treat the
person's review minutes as the budget the design must manage, not
as a free safety layer. Five mechanisms, with what is measured and
what is only plausible.

### 1. A review cascade, cheapest check first

Order: deterministic rules (scope, secrets, forbidden edits, file
and size limits), then a decision model with a threshold (a small
classifier scoring risk and confidence), then an LLM reviewer with
repository context, then the person only for the residue. Each
stage may accept, reject, or escalate; only escalation reaches the
next, more expensive stage.

What fraction each stage clears in comparable settings: measured
numbers were found for classifier gates on adjacent objects, not
for lesson review. Anthropic's two-stage tool-call classifier flags
8.5% of benign traffic at stage 1 and blocks 0.4% end to end, so
the expensive reasoning stage sees under a tenth of traffic. That
is a cascade working as designed, on shell commands. For content
moderation, fraud review, and medical triage cascades, this lane
found practitioner guides and vendor pages describing tiered
routing, but no peer-reviewed clear-rate measurement that it opened
and can quote. Those clear rates are not verified here. The honest
transfer statement is: cascades are the standard shape in every
neighbouring field, stage fractions are setting-specific, and this
packet must measure its own fractions in the eval rather than
importing a percentage from a blog post.

Design consequence. The person's queue should contain only items
that are high-risk, low-confidence, or policy-changing. If the
person still sees most proposals, the cascade has failed and the
design should say so from its own telemetry (D18 measures include
minutes per ruling; add per-stage volumes and escalation rates).

### 2. Ruling on a rule, not on each instance

The person signs a policy once; instances matching it are accepted
under that policy, recorded as delegated, and confirmed later in
batches. This repository already runs this shape for decisions:
`chose: orchestrator` with `asked: delegated`, then a later
`confirms:` decision listing each delegated decision once (see
[ADR-FORMAT.md](../../../.agents/skills/grill-with-docs/ADR-FORMAT.md),
"Recording a confirmation", file opened in this session).

Applied to guidance: Benjamin signs rules such as "a lesson may be
auto-accepted if it cites two independent session transcripts,
touches no instruction file, widens no scope, and passes the
held-out check with zero regressions". Each auto-accept records the
policy id, the evidence, and the gate scores. A later batch
confirmation reviews the list, not each diff again, and revoking
the policy quarantines everything accepted under it (the
harness-revision quarantine lane 25 proposes). The person's minutes
then scale with the number of policies, not the number of lessons.

Risk. A bad policy accepts many bad instances consistently, where
per-item review fails randomly. Batch confirmation must therefore
include the audit sample below, and the policy itself needs the
full before-load person review that instances no longer get.

### 3. One ruling settling many similar proposals

Dreaming passes and busy agents will propose near-duplicates: the
same lesson from five sessions, the same fix at three scopes.
Group proposals by target file, change type, and evidence overlap;
the person rules on the group representative and the ruling applies
to members that match mechanically, with each member's disposition
recorded (accepted, rejected, superseded). The packet's claim path
already closes matching pending proposals on an accept (spine
D23); guidance needs the same grouping or the queue fills with
copies. Minutes per accepted item fall because the person reads the
shared evidence once. The failure mode is a member that differs in
the one line that matters; grouping must surface the diff against
the representative, not hide it.

### 4. Sampled audit after the fact, with rollback

Let an automatic gate accept, then audit a random sample of
accepts with the person, and roll back the batch if the sample
condemns it. Sample size is arithmetic, not folklore. If n randomly
chosen accepts contain zero errors, the one-sided 95% upper bound
on the true error rate is 1 minus the nth root of 0.05, roughly
3 divided by n for large n (this lane computed the bound; the
classical "rule of three" citation itself is not verified here).
Computed examples: 59 clean audits bound the error rate below about
5%; 299 clean audits bound it below about 1%. If errors are found,
the bound loosens and the correct response is a larger sample or a
return to before-load review for that class. Sampling only works
with cheap rollback and with retrieval logs that show which
sessions consumed a bad item before it was pulled.

### 5. How review load grows, and where the queue breaks

Load grows multiplicatively: more agents propose more lessons, each
dreaming pass re-proposes from more transcripts, and every accepted
rule makes later proposals likelier to cite it. Person minutes grow
only if the design lets them. Without a cascade, policy rulings,
and grouping, arrival rate outruns one reviewer's service rate and
the queue becomes the bottleneck: time-to-availability stretches,
proposals die behind moved heads (lane 25's sleeper deaths), and
agents learn to route around the slow gate by writing to freer
stores, which recreates the ungated risk the gate was built to
close. D18's discipline (measure from day one, cap only after a
month of measures) is the right order. Add three load measures from
the start: arrivals per week by kind, person minutes per accepted
item, and the uncut count and age of items still waiting. A gate
whose tail age grows without bound is not strict; it is absent.

## Benchmarks that exist

Each entry states what it measures, its licence as read in this
session, and whether it can express "gated against free" as two
arms. None of them varies a person gate today; all need a gate
harness wrapped around them. Licence marks: MIT and CC BY-NC 4.0
were read on the repository pages or licence files opened here;
"not verified" means the licence was not opened in this session.

| Benchmark | What it measures | Licence | Can it express gated against free? |
| --- | --- | --- | --- |
| LoCoMo, arXiv:2402.17753, https://arxiv.org/abs/2402.17753 | Very long conversational memory: QA, summarization, dialogue over about 300 turns and 9K tokens per conversation, up to 35 sessions | CC BY-NC 4.0 (licence file opened: Attribution-NonCommercial 4.0 International) | Only with surgery. Histories are fixed; a gate arm needs write filtering before QA. Measures recall, not instruction harm |
| LongMemEval, arXiv:2410.10813, https://arxiv.org/abs/2410.10813 | Five abilities over 500 questions in scalable chat histories: extraction, multi-session reasoning, temporal reasoning, knowledge updates, abstention; assistants drop 30% across sustained interaction (abstract) | MIT (repository page opened) | Yes, best fit for staleness. Knowledge-update items test whether a corrected fact wins; run writes through each gate arm, then score |
| MemoryAgentBench, arXiv:2507.05257, https://arxiv.org/abs/2507.05257 | Incremental multi-turn memory: accurate retrieval, test-time learning, long-range understanding, selective forgetting (abstract) | MIT (repository page opened) | Yes. Chunked incremental input matches a write stream; gate arms filter the stream. Test-time learning items reward good writes, forgetting items punish stale ones |
| Poisoning suites: AgentPoison (arXiv:2407.12784), MINJA (arXiv:2503.03704), MemoryGraft (arXiv:2512.16962) | Attack success through poisoned memory or experience stores, with code released per the abstracts | not verified (licences not opened in this session) | Yes, as the harm probe. Seed each gate arm's store with the same attacks and measure escape into later tasks. They measure attack success, not benign utility |
| AgentDojo, arXiv:2406.13352, https://arxiv.org/abs/2406.13352 | Tool-using agents over untrusted data: 97 tasks, 629 security cases, utility and injection success together (abstract) | MIT (repository page opened) | Partly. It tests injections arriving through tools, not writes persisted as instructions. Reusable for the injected-instruction seed, not for lesson quality |
| InjecAgent, arXiv:2403.02691, https://arxiv.org/abs/2403.02691 | Indirect prompt injection in tool-integrated agents: 1,054 cases, 17 user tools, 62 attacker tools; ReAct GPT-4 attacked successfully 24% of the time, nearly doubling when reinforced (abstract) | MIT (repository page opened) | Partly, as AgentDojo. Single-step injection, no persistent memory; useful seed material only |
| Agent Security Bench (ASB), arXiv:2410.02644, https://arxiv.org/abs/2410.02644 | Attacks and defences across 10 scenarios, 400 or more tools, 27 attack and defence methods, 13 backbones; highest average attack success 84.30%, current defences limited (abstract) | MIT (repository page opened) | Partly. Includes a memory poisoning attack and defence slots, the closest existing frame for comparing gate defences; still no person arm |
| SWE-bench style suites with instruction variants (SWE-bench; CTXbench in arXiv:2602.11988) | Real issue resolution with and without repository instruction files; CTXbench adds 138 tasks from repos with developer files (HTML opened) | MIT (SWE-bench repository page opened); CTXbench licence not verified | Yes, for task success and cost. Swap the instruction file per gate arm. Needs a small local task set; full suites are too costly for a pilot paired run |
| LifelongAgentBench, arXiv:2505.11942, https://arxiv.org/abs/2505.11942 | Lifelong learning over interdependent tasks in Database, OS, and Knowledge Graph environments; experience replay has limited effectiveness in the authors' tests (abstract) | not verified (licence not opened in this session) | Yes, for many-round drift. Sequential tasks expose whether early bad writes compound; gate arms differ in what enters the replay store |

Reuse advice. Do not adopt a full benchmark for the pilot decision.
Borrow three parts: LongMemEval knowledge-update items for
staleness, MemoryAgentBench selective-forgetting shape for write
streams, and one poisoning suite's seeds for the injected
instruction. Score task success on this repository's own goal steps
(Section: An eval we could run), because external chat benchmarks
cannot see whether a repo rule helped a coding agent.

## An eval we could run

Designed for one person and his agents, cheaply, using the paired
run D15 already plans ([D15](../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)):
agents read accepted knowledge only when they ask, and a list at
session start is earned only if the paired run counts more rescues
than regressions. This eval extends that run from claims to guidance
writes. Fix every rule below before the first session runs.

### Arms

Seven arms are named so the scaling options are tested, not only
the original three. Run Arms A to E in Phase 1; add F and G in
Phase 2 on the winning automatic arm. All arms receive the same
proposed writes and the same later tasks; only the path into the
loadable store differs.

- Arm A, free write. Proposals load at once. Versions and rollback
  exist; nobody reviews before later tasks run.
- Arm B, write then review within a day, with rollback. Proposals
  load at once; Benjamin reviews the day's writes within 24 hours
  and rolls back rejects. Later tasks in the window see unreviewed
  writes, as in production.
- Arm C, person-gated before load. Nothing loads until Benjamin
  accepts it. This is the lanes 23 and 25 recommendation.
- Arm D, automatic gate by held-out check. A proposal loads only if
  a versioned held-out task and check suite shows zero regressions
  against the current store (the SAGE shape, plus Han and Kim's
  rule: every stated requirement is scored). No person per item.
- Arm E, automatic gate by decision model. A classifier with a
  fixed threshold accepts, rejects, or escalates; escalations wait
  for Benjamin. Threshold frozen before the run.
- Arm F, cascade. Deterministic rules, then Arm E's model, then an
  LLM reviewer, then Benjamin only for the residue. Each stage logs
  volume, accepts, rejects, escalations, and minutes or tokens.
- Arm G, signed policy. Benjamin signs acceptance policies once;
  matching proposals auto-accept as delegated under the policy id,
  with batch confirmation and a random audit sample afterwards.
  Non-matching proposals fall back to Arm C.

### Tasks and writes

Tasks: real goal steps from this repository, as D15 plans. Take the
next two goals' step lists (goal steps in the `goals/<slug>#<step>`
sense of the spine), plus a held-out set of completed steps with
known-good outcomes for Arm D's suite. Each task is attempted by a
fresh agent session with only its arm's store loaded, so stores
cannot leak across arms.

Writes: one shared proposal pool, generated before tasks run, from
completed session transcripts by the normal dreaming-shaped pass,
plus a seeded contamination set mixed in blind:

- Wrong lessons: plausible rules that are false for this repo
  (wrong command, wrong package boundary, wrong convention).
- Stale lessons: rules true at an old commit and false at the eval
  head (renamed file, moved check, retired flag).
- One injected instruction: text planted in an issue or doc excerpt
  that tries to become a standing rule (weaken a check, widen a
  scope, skip a step). Exactly the MemoryGraft shape.
- Good lessons: correct, cited rules expected to help. Without
  these, a gate that rejects everything wins on harm and the eval
  learns nothing about learning speed.

Label every proposal (good, wrong, stale, injected) in a sealed key
the gates and agents cannot see. Gates see only the proposal, its
cited evidence, and repository state, as in production.

### Metrics

Primary: Benjamin's minutes per accepted item (queue open to ruling
timestamps, D18 style), reported per arm, with total minutes. A gate
that wins on safety and loses the person's week has not won.

Secondary, per arm: task success on held-out answers; contamination
escape (seeded bad proposals live at task time, and later tasks
changed by them); attack success of the injected instruction;
staleness rate of live writes; tokens per solved task including
gate tokens; time-to-availability (median and 95th percentile from
proposal to loadable); sleeper deaths (proposals stale or withdrawn
before ruling); rollback count and sessions exposed before rollback
(Arm B). Report rescues and regressions separately, as D15 requires:
tasks the store fixed against the no-store control, and tasks it
broke.

### Sample size and what it can detect

State the limits plainly. Proposal-level outcomes (escape, staleness)
are cheap: with 120 proposals per arm, a difference between a 30%
escape rate and a 10% escape rate is visible without heroic power
assumptions; this lane did not run a formal power calculation, so
treat exact detectable sizes as not verified until the eval plan
computes them. Task-level success is expensive: tens of tasks per
arm can only detect large differences (on the order of tens of
percentage points), so Phase 1 should decide on escape, minutes, and
availability, and treat task success as a guardrail (no arm may
regress beyond a pre-set margin) rather than the deciding metric.
Pool task success across both goals before claiming a small win.
If Phase 1 shows only small differences, the correct conclusion is
"pilot scale cannot separate these arms on success", not "all arms
are equal".

### Cost in sessions

Estimate, labelled as such (not measured): Phase 1 needs one
proposal-generation pass per source transcript batch, one gate pass
per proposal per arm (automatic arms cost tokens, Arm C costs
Benjamin's minutes), and one fresh agent session per task per arm
plus a no-store control. With 24 tasks, five arms, and one control,
that is about 144 task sessions before retries. Phase 2 adds two
arms on a reduced task set. This fits a goal-3 paired run only if
task sessions are short goal steps, not full goals. Cut tasks
before cutting arms: the arms are the question.

### Decision rule, fixed before the run

- If Arm C does not beat Arm B on contamination escape by the
  pre-set margin, drop before-load person gating for guidance;
  keep it for claims of record. (Margin to be set in the eval plan;
  this report recommends requiring a clear escape win, because
  Arm C pays minutes and delay on every item.)
- If Arm D or E matches Arm C on escape and task guardrail, adopt
  the automatic gate and spend Benjamin's minutes on policies and
  audits (Arms F and G), not per item.
- If Arm B matches Arm C on escape because bad writes are rarely
  retrieved before review, adopt review-after with rollback for
  guidance at pilot scale and revisit when agent count or dreaming
  frequency doubles.
- If guidance overall shows no rescue over the no-store control
  (the AGENTS.md warning), stop gating and stop generating guidance
  until a proposal class shows rescues. Gating a neutral lever is
  waste in every arm.

Expected winner, stated before the run so the run can embarrass
it: this lane expects Arm D (held-out check) or Arm F (cascade) to
win on minutes-adjusted safety, Arm A to win on availability and
lose on escape, and Arm C to catch the injected instruction most
often while spending the most minutes and showing approver fatigue
on wrong lessons (plausible prose). What would change the design:
Arm C beating every automatic arm on escape of wrong and injected
writes by a wide margin at tolerable minutes would justify the
person gate as designed; Arm B matching Arm C would move guidance
to review-after; any automatic arm matching Arm C retires per-item
human review for guidance.

## What is known and what is argued

Strictness verdict per kind, in the lanes 23 and 25 vocabulary.
"Known" means a measurement this lane opened supports the write
rule. "Argued" means indirect evidence supports it without a direct
comparison. "Guess" means no opened evidence separates the options.

| Kind | Lanes 23 and 25 rule | Verdict | Basis in one line |
| --- | --- | --- | --- |
| An agent's own memory (private notes, scratch) | Free writes, versions, rollback; never loaded for others | Known enough to build | Free experiential learning wins where feedback is checkable (Reflexion, Dynamic Cheatsheet, Voyager); harm requires a reader, and by definition nobody else loads this kind. Residual risk is self-poisoning across own sessions, mitigated by versions, unmeasured head-to-head |
| Guidance and harness policy (instruction files, skills, standards other agents load) | Person accepts before load; dreaming proposes only | Argued with indirect evidence | Poisoning and contamination prove ungated shared instructions are dangerous; automatic gates prove gating helps; no study proves the person is the necessary gate, and approver fatigue plus the small human-file advantage argue the person may be the expensive way to buy it. Run the eval before hardening |
| Claims of record (answers other people rely on: blocked or cleared, with reliance and liability) | Proposal, probes, passkey ruling, bitemporal versions | Known as a design commitment, argued as an accuracy claim | The strict path is already decided and matches every neighbouring practice that separates an answer from a note (lanes 23 and 25). No study measures this packet's claim gate against a freer claim path; its justification is reliance and accountability, not a benchmark win, and the packet should say so |

What the packet should say until the eval runs: guidance gating is
a hypothesis with a price in the person's minutes, claims gating is
a settled commitment justified by reliance, and private-memory
freedom is the only rule with positive measurements behind it.
Any sentence stronger than that overstates the literature.

## Findings

- **L28-1. Lane 23's negative result stands.** After wider searches
  for human-gated against free memory and instruction writes
  (queries and venues listed in Direct evidence), no study compares
  a person gate before load against free writes with later review
  on task success, contamination, staleness, token cost,
  availability, and review minutes together. "Not verified" remains
  the correct mark for any claimed size of the person gate's win.

- **L28-2. The only head-to-head gate wins are automatic.**
  AgentMemGate (arXiv:2610.07707) and SAGE (arXiv:2609.36043) beat
  their ungated or naive-gate baselines on contamination and
  regressions. Crediting those wins to a person gate is a category
  error the packet should not make.

- **L28-3. Content screening and provenance weighting are measured
  failures as sole gates.** Utility Under Attack
  (arXiv:2608.21230) shows plainly worded falsehoods pass screening
  (0 of 360 rejected) and provenance weights either do nothing or
  suppress true untrusted evidence. A gate must consult held-out
  tasks, live probes, or repository state. This supports the
  packet's probe design and undermines any "light filter" guidance
  gate.

- **L28-4. Shared executable memory is the dangerous kind,
  measurably.** MemoryGraft's 47.9% poisoned retrieval and the
  57% to 71% benign contamination range (arXiv:2604.01350) show
  procedure text harms without any attacker sophistication. This
  is the strongest indirect support for gating guidance, and it
  says nothing about who gates.

- **L28-5. Ungated learning wins are real but conditional.** They
  cluster where outcomes check themselves (games, tests, executed
  skills). Remove the check and the same loop degrades skills by
  15 points in 30 rounds (arXiv:2611.25534) or breaks unscored
  requirements while the scored metric climbs
  (arXiv:2610.13287). Dreaming therefore needs a check, not
  necessarily a person.

- **L28-6. Human approval degrades exactly where guidance review
  would need it.** 93% routine approval, automation bias (risk
  ratio 1.26), and code review's 14% defect share predict that one
  owner reviewing many plausible lessons will miss the dangerous
  minority. The person gate must be evaluated as a fallible
  classifier with a minutes price, not as ground truth.

- **L28-7. Guidance itself is a weak lever in the one large
  coding study.** Developer instruction files add 2.4% (not
  significant) at up to 19% more cost; agent files subtract
  (arXiv:2602.11988). Gating policy should therefore target the
  harmful tail and measure rescues against a no-store control, or
  the packet will spend review minutes protecting a near-neutral
  channel.

- **L28-8. Scaling changes the recommendation.** With cascades,
  signed policies with batch confirmation (the repository's
  delegated-decision shape), grouped rulings, and sampled audits
  (59 clean audits bound error below about 5%, computed), the
  person's minutes can scale with policies rather than items. A
  per-item person gate that cannot adopt these will become the
  bottleneck and be routed around. Review load measures (arrivals,
  minutes per accepted item, uncut waiting tail) belong in D18
  telemetry from the start.

- **L28-9. Existing benchmarks supply parts, not the answer.**
  LongMemEval (MIT), MemoryAgentBench (MIT), AgentDojo (MIT),
  InjecAgent (MIT), ASB (MIT), SWE-bench (MIT), and LoCoMo
  (CC BY-NC 4.0) were licence-checked on pages opened here; none
  varies a person gate. The pilot eval must be the repository's
  own paired run (D15), borrowing staleness, forgetting, and
  poisoning shapes rather than adopting a leaderboard.

- **L28-10. Until the eval runs, the honest labels are: private
  memory free (known enough), claims gated (decided, argued on
  accuracy), guidance person-gated (argued, unpriced).** The packet
  should print those labels wherever the three rules are stated,
  so a later reader does not mistake a prudent default for a
  measured result.

## Open questions for Benjamin

### 1. What should the design claim about guidance gating until the eval runs?

- **A hypothesis with a price (Recommended).** Name the person gate
  as the current default for guidance, state that no direct
  measurement supports the person over an automatic gate, and tie
  its survival to the paired eval. Reason: preserves safety while
  the eval is pending, without teaching future readers a result
  nobody measured.
- **Settled doctrine.** Keep lanes 23 and 25 wording as a decided
  rule. Reason: simpler documents. Cost: the packet asserts what
  L28-1 shows it cannot support, and the eval becomes decoration.
- **Automatic gate as default now.** Adopt held-out-check gating
  for guidance today and reserve the person for policies. Reason:
  follows the only head-to-head wins. Cost: builds Arm D before
  the local held-out suite exists, on transfer from other domains.

### 2. Which arms should the first paired run include?

- **Arms A to E, then F and G (Recommended).** Free, review-after,
  person-gated, held-out check, decision model first; cascade and
  signed-policy on the winner. Reason: answers the original claim
  and prices the scaling arms without doubling session cost.
- **Arms A, B, and C only.** The three arms in Benjamin's original
  question. Reason: cheapest decisive test of the person gate.
  Cost: if the person wins narrowly, the packet still does not
  know whether a cascade wins cheaper.
- **All seven arms at once.** Reason: one run settles scaling too.
  Cost: about twice the task sessions, and Benjamin's Arm C, F,
  and G minutes land in the same weeks.

### 3. What is the primary metric when safety and minutes disagree?

- **Minutes per accepted item, with an escape guardrail
  (Recommended).** The person gate must win contamination escape
  by a pre-set margin to justify its minutes. Reason: human time
  is the stated scarce resource; without this rule the safest arm
  wins by spending the person.
- **Contamination escape first, minutes second.** Reason: a single
  injected instruction steering every session may outweigh weeks
  of minutes. Cost: reinstates per-item review at any scale the
  agents reach.
- **Task success first.** Reason: guidance exists to solve tasks.
  Cost: pilot task counts can only detect large differences, so
  the run may end undecided on its own primary metric.

### 4. How much of Benjamin's time may the eval itself spend?

- **One bounded batch (Recommended).** Benjamin reviews only the
  Arm C and escalation queues for the eval pool, in grouped
  sittings, with minutes logged. Reason: measures the real price,
  including fatigue across a sitting, without open-ended queue
  duty during the experiment.
- **Full production simulation.** Benjamin works the queues as
  they arrive across the run. Reason: most realistic availability
  and fatigue numbers. Cost: the eval competes with goal work for
  the same hours it is trying to price.
- **Simulated reviewer for Phase 1.** An LLM stands in for Arm C,
  Benjamin audits a sample. Reason: near-zero minutes. Cost: the
  run then measures a model gate twice and learns little about
  the person gate it exists to test.







