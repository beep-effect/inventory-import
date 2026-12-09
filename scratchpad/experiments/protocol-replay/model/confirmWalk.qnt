// The confirm writer and the take-back walk of one import, across requests: two presses at once, the projection
// `ItemRows` behind the items, a stop partway and a retry. It models only what Verify leaves out (the sagas
// `CreateItems` and `TakeBackItems`, the policies that start them, and the wait on `ItemRows`); what Verify proves of
// the `Import` and `Item` aggregates appears here as an assumption of each step, never as an invariant.
//
// One action is one call of the replay's driver (`test/ProtocolReplay.test.ts`): a press, a drain of the memory host
// with the projection held back (`settle`) or let through (`project`), an edit, a take-back, or a run started again.
module confirmWalk {
  // The planted breaks this instance runs with; "None" for the protocol as the code has it.
  const BREAKS: Set[str]

  pure val ITEMS = Set("a", "b")

  // One execution of a saga: where it is, and for a walk the items its read found.
  type Run = { status: str, toWalk: Set[str] }

  type State = {
    // Open, Confirmed (items being written), Written, TakenBack (items being walked), Walked
    phase: str,
    // ImportConfirmed events recorded
    confirms: int,
    // Absent, Stored (as the import wrote it), Edited (someone changed it since), Removed
    item: str -> str,
    // ItemCreated events recorded on each item
    creates: str -> int,
    // the items whose create command id the writer has used: a second send of it is answered from the first
    createKeys: Set[str],
    // the items `ItemRows` holds a row of: what `HeldItems` gives the walk to read
    rows: str -> bool,
    writers: List[Run],
    walks: List[Run],
    // an item was created after the take-back was pressed
    lateCreate: bool,
    presses: int,
    retries: int
  }

  var s: State

  pure def broken(b: str): bool = BREAKS.contains(b)

  // ---- the writer: CreateItems, started by WriteOnConfirm -------------------------------------------------------

  // A create sent for one item, keyed by its confirm, row and part (`CreateVersion`).
  pure def sendCreate(st: State, i: str): State =
    if (st.createKeys.contains(i) and not(broken("NoItemKey"))) st
    else {
      val st1 = { ...st, createKeys: st.createKeys.union(Set(i)) }
      val status = st.item.get(i)
      // The item's own rule (proved by Verify): a create of a stored item changes nothing.
      val creates = status == "Absent" or status == "Removed" or broken("CreateNotIdempotent")
      if (not(creates)) st1
      else {
        ...st1,
        item: st1.item.set(i, if (status == "Edited") "Edited" else "Stored"),
        creates: st1.creates.setBy(i, n => n + 1),
        lateCreate: st1.lateCreate or st1.phase == "TakenBack" or st1.phase == "Walked"
      }
    }

  // The writer's guard: the import still stands confirmed with this plan.
  pure def writerMayRun(st: State): bool =
    st.phase == "Confirmed" or st.phase == "Written" or broken("NoRunGuard")

  // Every create the writer sent has its stored row: the piece's wait on `ItemRows`, which an edit made since does
  // not answer (the replay found the first version of this rule, which asked only of unchanged items, wrong).
  pure def writerCaughtUp(st: State): bool =
    broken("NoWait") or ITEMS.forall(i => (st.item.get(i) == "Stored" or st.item.get(i) == "Edited") implies st.rows.get(i))

  pure def writerStep(st: State, k: int): State = {
    val r = st.writers[k]
    if (r.status == "Start")
      if (not(writerMayRun(st))) { ...st, writers: st.writers.replaceAt(k, { ...r, status: "Dead" }) }
      else {
        val sent = ITEMS.fold(st, (acc, i) => sendCreate(acc, i))
        { ...sent, writers: sent.writers.replaceAt(k, { ...r, status: "Waiting" }) }
      }
    else if (r.status == "Waiting" and writerCaughtUp(st))
      // MarkItemsWritten, keyed by the confirm: a second one is answered from the first.
      {
        ...st,
        phase: if (st.phase == "Confirmed") "Written" else st.phase,
        writers: st.writers.replaceAt(k, { ...r, status: "Done" })
      }
    else st
  }

  // ---- the walk: TakeBackItems, started by TakeBackItemsOnTakenBack ---------------------------------------------

  // What the walk's read finds: the import's created rows that `ItemRows` holds, if its take-back is the last and
  // not yet walked.
  pure def readOf(st: State): Set[str] =
    if (st.phase == "TakenBack" or broken("NoReadGuard")) ITEMS.filter(i => st.rows.get(i)) else Set()

  // A removal keyed by the take-back, the item and the version the create made; the item's own rule (proved by
  // Verify) removes it only while it is unchanged since the create.
  pure def sendRemove(st: State, i: str): State =
    if (st.item.get(i) == "Stored") { ...st, item: st.item.set(i, "Removed") } else st

  pure def walkCaughtUp(st: State, r: Run): bool =
    r.toWalk.forall(i => st.item.get(i) == "Removed" implies not(st.rows.get(i)))

  pure def walkStep(st: State, k: int): State = {
    val r = st.walks[k]
    if (r.status == "Start") {
      val toWalk = readOf(st)
      val sent = toWalk.fold(st, (acc, i) => sendRemove(acc, i))
      { ...sent, walks: sent.walks.replaceAt(k, { status: "Waiting", toWalk: toWalk }) }
    } else if (r.status == "Waiting" and walkCaughtUp(st, r))
      // MarkItemsTakenBack, keyed by the take-back: a second one is answered from the first.
      {
        ...st,
        phase: if (st.phase == "TakenBack") "Walked" else st.phase,
        walks: st.walks.replaceAt(k, { ...r, status: "Done" })
      }
    else st
  }

  // ---- the memory host's drain ---------------------------------------------------------------------------------

  // `ItemRows` catches up with the items.
  pure def catchUp(st: State): State =
    { ...st, rows: ITEMS.mapBy(i => st.item.get(i) == "Stored" or st.item.get(i) == "Edited") }

  // One round: every run takes its next step, the projection catching up between them when it is let through.
  pure def round(st: State, live: bool): State = {
    val w = range(0, st.writers.length()).foldl(st, (acc, k) => {
      val stepped = writerStep(acc, k)
      if (live) catchUp(stepped) else stepped
    })
    range(0, w.walks.length()).foldl(w, (acc, k) => {
      val stepped = walkStep(acc, k)
      if (live) catchUp(stepped) else stepped
    })
  }

  // Runs until every run waits or is done: four rounds are more than any run here has steps.
  pure def drain(st: State, live: bool): State = {
    val st0 = if (live) catchUp(st) else st
    round(round(round(round(st0, live), live), live), live)
  }

  // ---- the actions: one call of the driver each ------------------------------------------------------------------

  action init = s' = {
    phase: "Open",
    confirms: 0,
    item: ITEMS.mapBy(_ => "Absent"),
    creates: ITEMS.mapBy(_ => 0),
    createKeys: Set(),
    rows: ITEMS.mapBy(_ => false),
    writers: List(),
    walks: List(),
    lateCreate: false,
    presses: 0,
    retries: 0
  }

  // A press of "Import 2 items", sent with the confirm's id as its command id. A second press of the same confirm is
  // answered from the first; the import's guard (proved by Verify) refuses a confirm of an import already confirmed.
  action press = all {
    s.presses < 2,
    val pressed = { ...s, presses: s.presses + 1 }
    if (s.phase == "Open")
      s' = { ...pressed, phase: "Confirmed", confirms: 1, writers: List({ status: "Start", toWalk: Set() }) }
    else if (broken("NoConfirmKey") and s.phase == "Confirmed")
      s' = { ...pressed, confirms: s.confirms + 1 }
    else s' = pressed
  }

  // The memory host drains with `ItemRows` held back: every run goes as far as it can without new stored rows.
  action settle = s' = drain(s, false)

  // The memory host drains with `ItemRows` let through.
  action project = s' = drain(s, true)

  // Someone edits a stored item on its current version.
  action edit = {
    nondet i = ITEMS.oneOf()
    all {
      s.item.get(i) == "Stored",
      s' = { ...s, item: s.item.set(i, "Edited") }
    }
  }

  // Take back, accepted only once the items are marked written (the import's guard, proved by Verify).
  action takeBack = all {
    s.phase == "Written",
    s' = { ...s, phase: "TakenBack", walks: List({ status: "Start", toWalk: Set() }) }
  }

  // The writer stopped partway and is run again from the top.
  action retryWriter = all {
    s.retries < 2,
    s.writers.length() == 1,
    s' = { ...s, retries: s.retries + 1, writers: s.writers.append({ status: "Start", toWalk: Set() }) }
  }

  // The walk stopped partway and is run again. The engine keeps the walk's read in its journal; the replay starts a
  // fresh run, which reads again, so a retry is taken only while a fresh read finds what the first one found.
  action retryWalk = all {
    s.retries < 2,
    s.walks.length() == 1,
    readOf(s) == s.walks[0].toWalk,
    s' = { ...s, retries: s.retries + 1, walks: s.walks.append({ status: "Start", toWalk: Set() }) }
  }

  action step = any { press, settle, project, edit, takeBack, retryWriter, retryWalk }

  // ---- the rules -------------------------------------------------------------------------------------------------

  // An import's items are written at most once.
  val writtenAtMostOnce = ITEMS.forall(i => s.creates.get(i) <= 1)

  // A take-back whose walk is recorded, after any stop and retry, leaves none of the import's unchanged items stored.
  val takeBackLeavesNoUnchangedItem = s.phase == "Walked" implies ITEMS.forall(i => s.item.get(i) != "Stored")

  // A confirm and a take-back of the same import never both complete on the same items: nothing is created after
  // the take-back was pressed.
  val noCreateAfterTakeBack = not(s.lateCreate)

  // Two presses of the same confirm record one confirm.
  val confirmedOnce = s.confirms <= 1

  val allRules = writtenAtMostOnce and takeBackLeavesNoUnchangedItem and noCreateAfterTakeBack and confirmedOnce
}

// The protocol as the code has it.
module asCoded {
  import confirmWalk(BREAKS = Set("None")).*
}

// The piece does not wait for `ItemRows`: the items are marked written before the walk can read them.
module noWait {
  import confirmWalk(BREAKS = Set("NoWait")).*
}

// The confirm's command id and the import's guard both gone: a second press records a second confirm.
module noConfirmKey {
  import confirmWalk(BREAKS = Set("NoConfirmKey")).*
}

// The item's command id dropped and a create of a stored item made to record again.
module createTwice {
  import confirmWalk(BREAKS = Set("NoItemKey", "CreateNotIdempotent")).*
}

// The writer's guard and the item's command id both dropped: a writer run again after the walk creates again.
module lateWriter {
  import confirmWalk(BREAKS = Set("NoRunGuard", "NoItemKey")).*
}

// Each of the two alone: the other still holds the rules.
module noRunGuardOnly {
  import confirmWalk(BREAKS = Set("NoRunGuard")).*
}

module noItemKeyOnly {
  import confirmWalk(BREAKS = Set("NoItemKey")).*
}
