---
name: match-async-results
subject: "Code that branches on the state of an `AsyncResult` (Initial, Failure, Success, and its `waiting` flag)."
requirement: When code chooses between two or more states of one `AsyncResult`
  to render or compute a value, it uses `AsyncResult.match` (or
  `AsyncResult.matchWithError` / `AsyncResult.matchWithWaiting` when that split
  is the one the code makes), not a chain of `if` statements, ternaries or
  `isInitial` / `isFailure` / `isSuccess` guards.
applicability: "Owned TypeScript and TSX outside tests. A test of one state used
  as a plain boolean or a lone conditional (`AsyncResult.isFailure(r) ? <Alert
  /> : null`, `disabled={r.waiting}`) may keep its guard. The migration
  preserves which branch a waiting result takes today: a waiting failure and a
  waiting success each render what they rendered before. Test assertions keep
  their guards."
purpose: "One case list per result names every state in one place, so a missed state or a changed rule for `waiting` shows up where the result is read instead of across scattered guards."
---

Breach (`packages/access/web/src/Consent/Consent.screen.tsx`):

```tsx
if (AsyncResult.isFailure(name)) return <FailureLine error={AsyncResult.error(name)} fallback="…" />
if (!AsyncResult.isSuccess(name) || name.waiting) return <Skeleton … />
return <p>{…name.value…}</p>
```

Kept:

```tsx
AsyncResult.match(name, {
  onInitial: () => <Skeleton … />,
  onFailure: (failure) => <FailureLine error={AsyncResult.error(failure)} fallback="…" />,
  onSuccess: (success) => (success.waiting ? <Skeleton … /> : <p>{…success.value…}</p>)
})
```

`matchWithWaiting` sends a waiting failure to `onWaiting`, which differs from the guard chain above (it shows the failure); pick the matcher whose split equals today's behaviour.