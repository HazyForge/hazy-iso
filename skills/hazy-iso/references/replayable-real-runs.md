# Live data, recording and replay

Choose the sections that apply to the host. For a snapshot-only feed, show
its revision or observation time and freshness. A latest snapshot alone cannot
recover the intervening history.

## Protect the source

| Mode | Reads | Permitted effects |
| --- | --- | --- |
| Live | Current authorized source | Observation by default. Commands only when the host explicitly supports and authorizes them. |
| Replay or scripted playback | One recording, or a selected prefix of history | Local navigation, inspection and presentation. No commands against the live system. |
| Simulation | A named, isolated scenario and its inputs | Writes confined to disposable data, endpoints and dependencies for that scenario. |

- Keep the actual source identity, mode and freshness visible. Distinguish a
  historical cursor from following the head. A simulated recording stays
  labeled as simulated when replayed.
- Prefer a read-only adapter that has no live command capability. On entry to
  playback, invalidate old handlers **before** asynchronous loading. Suppress
  live updates to the displayed projection, including polling, queued renders,
  delayed responses and reconnects. Keep failed loads read-only with a visible
  error. Never switch to live to satisfy a blocked action or retry it on exit.
- Guard all dispatch paths, including hotkeys, menus, node actions and stale
  tabs. Check the authorized target and version at the receiving boundary.
  Rejoining live is an explicit transition. Hydrate a fresh, consistent state
  before enabling any permitted operations. Require a new user action.
- To run a scenario, prove isolation first, including storage and external
  effects. Never use a live reset as setup. If isolation is unavailable,
  inspect existing inputs or use a labeled offline fixture.

## Define the cursor before consuming events

Keep three positions distinct.

| Position | Meaning |
| --- | --- |
| Source continuation | The source's own token or sequence for the next read, scoped to stream identity, generation and filters |
| Playback cursor `k` | Number of retained events applied from the recording's baseline, in `[0, N]` |
| Display step | A visible group, such as a burst covering several raw events |

At `k = 0` render the baseline. At `k = i + 1` include zero-based event `i`.
A group spanning indices 4 through 7 ends at cursor 8. Preserve an expandable
mapping back to the four events. A filtered stream can skip sequence numbers.
Never use a count of matches, display steps or animation frames as a resume
token.

## Catch up without losing data

1. Identify the source, generation and filter. Bind asynchronous work to a
   local subscription generation too. On change, retire the subscription,
   clear or partition caches, drafts and selections and reject late results,
   even when switching back to the same source.
2. Establish a consistent snapshot and its continuation boundary. Subscribe
   from that boundary, or buffer concurrent updates before fetching history
   and deduplicate the overlap by stable event identity. Preserve source
   order. If the feed has no replay contract, resnapshot and disclose any gap.
3. Page to a fixed boundary using the source's continuation rules. A filtered
   page can contain zero matches and still advance. Reject stalled or looping
   tokens. Do not adopt an advertised head as the last applied position.
4. Check completeness using available evidence such as a contiguous sequence
   for an unfiltered log, an exhausted scan through the boundary, expected
   counts or a digest. Apply buffered updates exactly once. On lag or gaps,
   show recovery and resume from the last verified point. If it has expired,
   request a fresh baseline and mark lost history.
5. Compare a meaningful projected value or relationship with its authoritative
   source at the same boundary. Equal event counts alone cannot establish that
   the reducer restored every field. Report incomplete coverage when the
   source cannot substantiate it.

## Save a portable recording

Use the host's schema. Retain version, source kind and identity, baseline,
ordered events, stable IDs, relevant configuration and enough timing and
coverage information to interpret the run offline. Preserve changes to
configuration that affect the projection. Exclude credentials and sensitive
payloads. Review any export before sharing it.

- Pair events with monotonic elapsed offsets for paced replay. Keep original
  timestamps separately when relevant. Drop only presentation ticks that
  cannot change a durable result. Filter event and offset together before
  calculating indices. Check equal lengths, finite nondecreasing offsets,
  schema support and baseline compatibility on load.
- For durable saves, use the host's transactional storage or write a temporary
  file alongside the target and publish atomically after validation. Validate
  file IDs, prevent unintended replacement and keep the last good copy on
  failure. Reopen the saved data in a fresh session without live access.
- Record each expected result against this run's own IDs. Distinguish success,
  failure, timeout, partial progress and unknown outcome. A saved file,
  animation ending or an earlier run's success proves none of the current
  outcomes. Preserve failed runs and the last observed state for diagnosis.

## Seek and inspect

Reduce the same baseline and ordered prefix without I/O, randomness or wall
clock reads. Return scene, counters, inspectors and trace links for the same
applied cursor. Keep local layout overrides separately scoped. On rewind,
restore a compatible checkpoint at or before the target and apply only the
remaining prefix, or start at the baseline. Invalidate checkpoints on input
or projection changes. For bounded retention, fold the dropped prefix into a
new baseline, keep the absolute offset and expose the earliest reachable
position. Avoid evicting a cursor under active review.

Drive real-time playback from recorded offsets. Label evenly paced steps or
edited timing accordingly. Coalesce rendering without dropping data. For
concurrency views, derive spans from correlated start and end facts on a
common time base. Treat missing ends as open or unknown. Grouping records into
the same display step does not establish simultaneous work.

## Regression probes

Use a test double that records outgoing calls or a disposable environment.
Never test a destructive action against real user data.

| Probe | Observable pass condition |
| --- | --- |
| Open replay, try a command through several entry points, reconnect and exit | No live write request was sent, a separately observed sentinel is unchanged and no queued action runs on exit. |
| Read one page plus one event, an empty filtered page with continuation and an overlapping live update | The final matching ID appears exactly once. A stalled page or missing interval visibly prevents a complete result. |
| Switch A → B → A while a snapshot is pending, reusing IDs | The first event of each new session appears. Old responses, pinned details and cursors cannot leak through. |
| Seek `0 → N → k → 0 → k` with a grouped burst and manual layout | Both visits match a fresh projection at `k` across scene and details. Future data is absent. |
| Interrupt a save or time out one expected result | The previous recording still opens. The incomplete result cannot produce a success label. |
