# Pipeline Watch Workstream Tracker

**Program:** Pipeline Watch  
**Tracker status:** Active planning  
**Last updated:** December 8, 2026
**Primary plan:** [Pipeline Watch Software Master Plan](MASTER_PLAN_PIPELINE_WATCH_SOFTWARE.md)  
**Product requirements:** [Pipeline Watch PRD](PRD_PIPELINE_WATCH.md)

## 1. How to use this tracker

This file is the execution tracker for humans and code agents. The master plan explains the architecture and sequencing; this file explains the smallest work items that can be assigned, implemented, reviewed, and verified independently.

The current pilot includes supervised browser-led monitoring, thermal spill detection, SCADA read-only correlation, drone mission/media integration, dispatch, and the global pipeline map. Persistent 24/7 edge monitoring is deferred and marked `DEFERRED` below.

The first milestone is the [Stage 1 practice run](#stage-1-practice-run), not the full pilot. Deliver it before expanding to additional sources or screens.

Per-task HTML plans live in `docs/pipeline-watch-plans/html/`, one page per tracker ID. When a task is added or its row changes materially, create or update its page (`npm run plans -- new ID`, then `npm run plans -- build` and `npm run plans -- check`) so the plan set stays in sync with this tracker.

### Status values

| Status        | Meaning                                                            |
| ------------- | ------------------------------------------------------------------ |
| `PLANNED`     | Defined but not ready for implementation.                          |
| `READY`       | Dependencies are complete and acceptance criteria are clear.       |
| `IN_PROGRESS` | One person or agent owns the work.                                 |
| `REVIEW`      | Implementation is complete and waiting for review or verification. |
| `BLOCKED`     | Cannot proceed until a named dependency or decision changes.       |
| `DONE`        | Acceptance criteria and verification passed.                       |
| `DEFERRED`    | Intentionally outside the current supervised pilot.                |

### Atomic work-item rules

Every task should:

- Have one ID, one owner, and one primary write scope.
- Be small enough to finish in roughly one focused working session or one to two days.
- Change one coherent behavior or contract.
- Name its dependencies before implementation starts.
- Include a test or deterministic verification command.
- State what is explicitly out of scope.
- Avoid editing another task's primary files unless the coordinator reassigns the task.

If a task grows beyond that size, split it into a new child task before continuing. Do not silently expand the task.

## 2. Workstream rollup

| Workstream | Scope                                 | Current status | Done   | Ready work                                                  | Primary owner          |
| ---------- | ------------------------------------- | -------------- | ------ | ----------------------------------------------------------- | ---------------------- |
| W0         | Domain contracts and validation       | `DONE`         | 8/8    | None                                                        | Coordinator / platform |
| W1         | Fixtures, simulators, and replay      | `REVIEW` | 12/14 | `PW-W1-013` closes the two unchecked Stage 1 clauses; `PW-W1-014` repairs the plan set. Both wait for QA | Test infrastructure    |
| W2         | Future persistent edge boundary       | `DEFERRED`     | 0/5    | None                                                        | Future platform owner  |
| W3         | Source adapters                       | `DONE` | 7/7 | None | Integrations           |
| W4         | Analytics and correlation             | `COMPLETE` | 16/16 | None | Detection / data       |
| W5         | Operator console and map              | `COMPLETE` | 20/20 | None | Frontend / geospatial  |
| W6         | SCADA, drone, dispatch, and response  | `DONE` | 20/22 | None | Integrations           |
| W7         | Security, audit, and pilot operations | `BLOCKED` | 6/7 | `PW-W7-001` needs a production consumer of the audit events it records, which is a decision for the project owner | Platform / QA          |

### 2a. What remains

Every item that can be built has been built, verified, and marked `DONE` except the rows below. Two items are in review, two are planned, one is blocked and five are deferred, so there is no pickup order to follow.

| Remaining row | Status | What would change it |
| ------------- | ------ | -------------------- |
| `PW-W6-021` refuse a non-finite command value | `PLANNED` | QA proved a `NaN` command value matches its own proof and reaches the writer once a permissive gate allows it. The module must refuse the value before the gate is asked. |
| `PW-W6-022` send the gate only the bound proof fields | `PLANNED` | Extra proof keys are forwarded to the gate unfiltered, and no test pairs a matching proof with a denying gate, so a module that stopped asking the gate would still pass the suite. |
| `PW-W1-013` verify the two unchecked Stage 1 clauses | `REVIEW` | QA passes the audit-separation and replay assertions; until then the Stage 1 pass condition is verified in three clauses, not five. |
| `PW-W1-014` repair the work-item plan set | `REVIEW` | QA confirms the plan checker covers all rows; nine rows had no page, six pages declared the wrong ID, six were stale, and the index was never rebuilt. |
| `PW-W7-001` append-only audit event writer | `BLOCKED` | A production review or dispatch path that consumes the events. Until one exists, the row records a boundary nothing can test. |
| `PW-W2-001` to `PW-W2-005` | `DEFERRED` | A decision to build the persistent edge platform. |

The audit writer is a decision for the project owner, not a task for an agent: accept the audit boundary as it stands, or commission the consumer that would make it testable. Do not pick it up on the assumption that it is merely unfinished.

`READY` means unblocked, not assigned. Only the coordinator assigns an item, and an item becomes `DONE` only after independent verification of its acceptance criteria.

The coordinator updates this rollup after each accepted task. Agents should report status in their handoff; they should not concurrently edit this tracker unless assigned a tracker-maintenance task.

Dependency cells use the short form `W0-001`; the full task ID is `PW-W0-001`.

## 3. Dependency flow

```text
W0 core contracts + W1 practice run
          |
          +--> Broader fixtures, analytics, source adapters, and operator console
                      |
                      +--> Sandbox integration + pre-live security checks
                                  |
                                  +--> Live integrations --> Pilot hardening

W2 future edge boundary remains deferred until the supervised pilot is accepted.
```

Do not enable a live customer connection until the [Stage 4 entry gate](MASTER_PLAN_PIPELINE_WATCH_SOFTWARE.md#stage-4-live-integration-and-hardware-in-the-loop) passes. W6 implementation and W7 verification may run against fixtures or a sandbox before then.

## 4. Assignment and handoff protocol

Before starting a task, the assignee records:

1. Task ID and owner.
2. Expected files to change.
3. Dependencies verified as complete.
4. Planned verification command.
5. Any decision needed from the coordinator.

At handoff, the assignee reports:

```text
Task: PW-...
Status: REVIEW | BLOCKED | DONE
Changed: absolute or repository-relative file paths
Behavior: one paragraph describing the result
Verification: exact commands and outcomes
Open questions: none or named decisions
Follow-ups: task IDs, if any
```

For parallel agent work, use one branch/worktree per task or per disjoint task group. Never assign two agents overlapping primary write scopes at the same time.

## 5. Atomic task backlog

### W0 Domain contracts and validation

| ID        | Task                                             | Depends on             | Primary write scope                          | Done when and verify                                                                                                                                  | Status    |
| --------- | ------------------------------------------------ | ---------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| PW-W0-001 | Add shared schema version and enum constants.    | None                   | `src/pipelineWatch/contracts/version.js`     | Constants cover source kinds, incident states, review decisions, and response states; run `node --test src/pipelineWatch/contracts/version.test.mjs`. | `DONE`    |
| PW-W0-002 | Define Pipeline and Segment records.             | W0-001                 | `src/pipelineWatch/contracts/pipeline.js`    | Records validate IDs, geometry, status, visibility, and segment ownership; add unit tests.                                                            | `DONE`    |
| PW-W0-003 | Define Observation record.                       | W0-001                 | `src/pipelineWatch/contracts/observation.js` | Camera, thermal, SCADA, drone, and health observations share one validated shape; add unit tests.                                                     | `DONE`    |
| PW-W0-004 | Define Evidence record.                          | W0-001                 | `src/pipelineWatch/contracts/evidence.js`    | Frame, clip, thermal matrix, SCADA payload, drone media, and field photo references validate; add unit tests.                                         | `DONE`    |
| PW-W0-005 | Define Incident and Review records.              | W0-002, W0-003, W0-004 | `src/pipelineWatch/contracts/incident.js`    | State transitions, reviewer fields, severity, source references, and audit fields validate; add state-machine tests.                                  | `DONE`    |
| PW-W0-006 | Define DispatchApproval and DispatchJob records. | W0-001, W0-005         | `src/pipelineWatch/contracts/dispatch.js`    | Approval records include incident, operator, time, and reason. Jobs require an approval reference and idempotency key; add unit tests. | `DONE`    |
| PW-W0-007 | Add contract validation helpers and error codes. | W0-002 through W0-006  | `src/pipelineWatch/contracts/validation.js`  | Invalid payloads fail with stable errors; run contract test suite.                                                                                    | `DONE`   |
| PW-W0-008 | Add deterministic fixture clock.                 | W0-001                 | `src/pipelineWatch/testing/clock.js`         | Tests can freeze, advance, and inspect time without using wall clock; add unit tests.                                                                 | `DONE`    |

### W1 Fixtures, simulators, and replay

| ID        | Task                                           | Depends on                    | Primary write scope                     | Done when and verify                                                                                       | Status    |
| --------- | ---------------------------------------------- | ----------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------- |
| PW-W1-001 | Add one synthetic route with one segment.     | W0-002                        | `data/pipeline-fixtures/routes/`        | Fixture includes geometry, IDs, risk, visibility, and metadata; validate with the shared contracts.       | `DONE`    |
| PW-W1-002 | Add visual camera replay fixture.              | W0-003, W1-001                | `data/pipeline-fixtures/cameras/`       | Fixture emits normal, intrusion, loitering, and nuisance scenes with timestamps.                           | `DONE`    |
| PW-W1-003 | Add radiometric thermal replay fixture.        | W0-003, W0-004, W1-001        | `data/pipeline-fixtures/thermal/`       | Fixture includes temperature matrix, calibration metadata, visual pairing, and spill scenarios.            | `DONE`    |
| PW-W1-004 | Add SCADA alarm and telemetry generator.       | W0-003, W1-001                | `data/pipeline-fixtures/scada/`         | Generator emits normal, alarm, stale, and bad-quality points with source timestamps.                       | `DONE`    |
| PW-W1-005 | Add drone mission and media replay fixture.    | W0-003, W0-004, W1-001        | `data/pipeline-fixtures/drones/`        | Fixture covers requested, accepted, launched, failed, completed, and callback-duplicate states.            | `DONE`    |
| PW-W1-006 | Add local mock dispatch adapter.                | W0-006                        | `data/pipeline-fixtures/dispatch/`      | Mock accepts one idempotency key, returns a stable job ID and simulated field update, and makes no external calls. | `DONE`   |
| PW-W1-007 | Build deterministic replay runner.             | W0-008                        | `src/pipelineWatch/testing/replay.js`   | Replays supplied inputs in stable timestamp order using the fixture clock, without requiring every source; add replay test. | `DONE`    |
| PW-W1-008 | Add failure switches to replay scenarios.      | W1-007, W1-012                | `src/pipelineWatch/testing/failures.js` | Simulate latency, disconnects, duplicate callbacks, stale/unavailable sources, and additional dispatch outcomes and retryable failures. | `DONE` |
| PW-W1-009 | Add one possible-spill observation fixture.    | W0-003, W0-004, W1-001        | `data/pipeline-fixtures/cameras/practice-spill.json` | One pre-labeled camera observation links the synthetic segment and evidence with fixed IDs and timestamps. | `DONE`    |
| PW-W1-010 | Add practice-run incident and review steps.    | W0-005, W1-009                | `server/pipelineWatch/incidents/practiceReview.js` | Repeated input resolves to one incident; confirmation records the operator, reason, and time once.         | `DONE`    |
| PW-W1-011 | Add practice-run response and closure steps.  | W1-006, W1-010                | `server/pipelineWatch/incidents/practiceResponse.js` | Confirmation sends no dispatch. Separate recorded approval allows one mock dispatch. A field update with closure evidence closes the incident. | `DONE` |
| PW-W1-012 | Verify the full practice run.                   | W1-007, W1-011                | `src/pipelineWatch/testing/practiceRun.test.mjs` | The Stage 1 gate below passes in the targeted test and in the repository-root gate.                      | `DONE` |
| PW-W1-013 | Verify the two unchecked Stage 1 clauses.       | W1-011, W1-012                | `src/pipelineWatch/testing/practiceRun.test.mjs` | Make the practice runner in `server/pipelineWatch/incidents/practiceResponse.js` accept a state and report the dispatch it reused; one test asserts the audit trail records confirmation and approval as separate events; another replays the same inputs against the returned state and asserts no second incident, job, review, approval or audit event. Verify with `node --test src/pipelineWatch/testing/practiceRun.test.mjs`, then `nvm use 24.21.0 && node --test` from the repository root. | `REVIEW` |
| PW-W1-014 | Repair the work-item plan set and rebuild its index. | W1-012, W1-013 | `docs/pipeline-watch-plans/html/` | Every tracker row has a plan page, each page passes the plan checker, and `index.html` is regenerated. Nine rows had no page, six pages declared the wrong work-item ID, and six were stale against their tracker row; 75 more carried an outdated status label. Verify with `npm run plans -- check`. | `REVIEW` |

#### Stage 1 practice run

- **Owner:** Coordinator / platform, with test infrastructure owning the replay verification.
- **Required tasks:** `PW-W0-001` through `PW-W0-008`, `PW-W1-001`, `PW-W1-006`, `PW-W1-007`, and `PW-W1-009` through `PW-W1-012`. The remaining fixtures, full console, global map, and live integrations are not dependencies. `PW-W0-007` is included because `PW-W1-001` validates fixtures with the shared contract helpers.
- **Verification:** Run `node --test src/pipelineWatch/testing/practiceRun.test.mjs`, then `npm test` after implementing the test.
- **Pass condition:** Zero dispatches on confirmation alone. Separate approval allows one mock dispatch. A field update without closure evidence leaves the incident open; a field update with evidence closes it. The audit trail records confirmation and approval separately. Replaying the same inputs against the same state adds no duplicate incidents, dispatches, decisions, approvals, or state changes.

### W2 Future persistent edge boundary

These tasks are intentionally deferred. They define compatibility boundaries only; they do not enable unattended monitoring in the pilot.

| ID        | Task                                              | Depends on     | Primary write scope                         | Done when and verify                                                                             | Status     |
| --------- | ------------------------------------------------- | -------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------- |
| PW-W2-001 | Define future EdgeAgent interface.                | W0-003, W0-004 | `server/pipelineWatch/edge/interface.js`    | Interface consumes and emits shared contracts without coupling to browser UI; add contract test. | `DEFERRED` |
| PW-W2-002 | Define future heartbeat and site-health contract. | W0-001         | `src/pipelineWatch/contracts/edgeHealth.js` | Health fields cover session, feed, storage, model, clock, and connectivity state.                | `DEFERRED` |
| PW-W2-003 | Define future configuration-version contract.     | W0-001         | `src/pipelineWatch/contracts/edgeConfig.js` | Configuration includes version, validation result, rollout state, and rollback reference.        | `DEFERRED` |
| PW-W2-004 | Define future local event/evidence queue contract. | W0-003, W0-004 | `src/pipelineWatch/contracts/edgeQueue.js` | Queue contract covers local buffering of events, clips, and health signals with store-and-forward replay fields; add contract test. | `DEFERRED` |
| PW-W2-005 | Design the secure credential boundary for edge sites. | W0-001 | `docs/pipeline-watch-edge-credential-boundary.md` | Design documents how edge sites store and rotate camera, SCADA, drone, and dispatch credentials without exposing them to the control plane or browser; record review sign-off. | `DEFERRED` |

### W3 Source adapters

| ID        | Task                                          | Depends on     | Primary write scope                              | Done when and verify                                                                      | Status    |
| --------- | --------------------------------------------- | -------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------- | --------- |
| PW-W3-001 | Define source-adapter interface.              | W0-003, W0-004 | `server/pipelineWatch/adapters/interface.js`     | Adapter lifecycle, health, timestamps, and observation output are documented and tested.  | `DONE`    |
| PW-W3-002 | Implement visual camera replay adapter.       | W3-001, W1-002 | `server/pipelineWatch/adapters/cameraReplay.js`  | Replay fixture produces validated observations and evidence references.                   | `DONE`    |
| PW-W3-003 | Implement radiometric thermal replay adapter. | W3-001, W1-003 | `server/pipelineWatch/adapters/thermalReplay.js` | Adapter preserves matrix, calibration, pairing, and timestamp metadata.                   | `DONE`    |
| PW-W3-004 | Define read-only SCADA adapter interface.     | W3-001, W1-004 | `server/pipelineWatch/adapters/scada.js`         | Adapter exposes points, alarms, quality, and source timestamps without write methods.     | `DONE`    |
| PW-W3-005 | Define drone mission adapter interface.       | W3-001, W1-005 | `server/pipelineWatch/adapters/drone.js`         | Adapter supports mission request, callback, telemetry, media, and state transitions.      | `DONE`    |
| PW-W3-006 | Define dispatch adapter interface.            | W0-006, W1-006 | `server/pipelineWatch/adapters/dispatch.js`      | Adapter supports idempotent send, retry, acknowledgement, and response updates.           | `DONE` |
| PW-W3-007 | Normalize source-health states.               | W3-001         | `server/pipelineWatch/adapters/health.js`        | Sources expose healthy, stale, offline, unavailable, and unsupported states consistently. | `DONE`    |

### W4 Analytics and correlation

| ID        | Task                                              | Depends on                             | Primary write scope                                 | Done when and verify                                                                    | Status    |
| --------- | ------------------------------------------------- | -------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------- | --------- |
| PW-W4-001 | Implement map-linked zone matching.               | W0-002, W0-003                         | `server/pipelineWatch/analytics/zones.js`           | Observations resolve to the correct segment/zone; add boundary tests.                   | `DONE`    |
| PW-W4-002 | Implement zone schedules and maintenance snooze.  | W0-008, W4-001                         | `server/pipelineWatch/analytics/schedules.js`       | Active/inactive decisions are deterministic for time windows and expiry.                | `DONE`    |
| PW-W4-003 | Implement intrusion policy.                       | W4-001, W4-002                         | `server/pipelineWatch/analytics/intrusion.js`       | Person/vehicle/motorcycle/boat entry creates a typed event with evidence.                          | `DONE`    |
| PW-W4-004 | Implement loitering policy.                       | W4-001, W4-002                         | `server/pipelineWatch/analytics/loitering.js`       | Duration and displacement thresholds are configurable and tested.                       | `DONE`    |
| PW-W4-005 | Implement digging/tampering policy.               | W4-001, W4-002                         | `server/pipelineWatch/analytics/tampering.js`       | Pattern rules produce explainable events with source detections.                        | `DONE`    |
| PW-W4-006 | Implement nuisance filtering.                     | W4-003 through W4-005                  | `server/pipelineWatch/analytics/nuisance.js`        | Animal, vegetation, rain, and headlights can downgrade or suppress events with reasons. | `DONE`   |
| PW-W4-007 | Implement thermal scene baseline.                 | W3-003, W0-008                         | `server/pipelineWatch/analytics/thermalBaseline.js` | Baseline varies by time/weather fixture and detects meaningful deviation.               | `DONE`   |
| PW-W4-008 | Implement liquid area and spread tracking.        | W4-007                                 | `server/pipelineWatch/analytics/liquidSpread.js`    | Area, growth, and spread rate are calculated from replay frames.                        | `DONE` |
| PW-W4-009 | Implement oil/water/unknown evidence scoring.     | W4-008                                 | `server/pipelineWatch/analytics/liquidType.js`      | Visual and thermal cues produce explainable evidence without overstating certainty.     | `DONE` |
| PW-W4-010 | Implement weather/time confidence weighting.      | W4-009, W1-004                         | `server/pipelineWatch/analytics/confidence.js`      | Rain, fog, dawn, and dusk lower confidence according to policy tests.                   | `DONE` |
| PW-W4-011 | Implement cross-source correlation.               | W0-003, W4-003, W4-009, W3-004, W3-005 | `server/pipelineWatch/analytics/correlation.js`     | Related camera, thermal, SCADA, and drone observations share one incident context.      | `DONE` |
| PW-W4-012 | Implement incident deduplication.                 | W0-005, W4-011                         | `server/pipelineWatch/analytics/dedupe.js`          | Repeated observations and duplicate callbacks do not create duplicate incidents.        | `DONE` |
| PW-W4-013 | Implement severity and recommended-action policy. | W4-011, W4-012                         | `server/pipelineWatch/analytics/severity.js`        | Severity is deterministic, explainable, and covered by scenario tests.                  | `DONE` |
| PW-W4-014 | Implement camera-health degradation policy. | W0-003, W3-007 | `server/pipelineWatch/analytics/cameraHealth.js` | Sustained staleness, low confidence, and repeated nuisance patterns produce typed camera-health events with recommended remediation; add policy tests. | `DONE`   |
| PW-W4-015 | Implement camera readiness scoring. | W0-002, W3-007 | `server/pipelineWatch/analytics/readiness.js` | Cameras score as Ready, Limited, or Not usable with plain-language gap reasons; metadata or health changes create timestamped re-scores; add unit tests. | `DONE`   |
| PW-W4-016 | Implement segment coverage state and camera-gap report. | W0-002, W4-015 | `server/pipelineWatch/analytics/coverage.js` | Segments compute coverage state from camera readiness and geometry, and the gap report distinguishes configuration fixes from new-camera needs; add unit tests. | `DONE` |

### W5 Operator console and global map

| ID        | Task                                            | Depends on     | Primary write scope                       | Done when and verify                                                                              | Status    |
| --------- | ----------------------------------------------- | -------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------- | --------- |
| PW-W5-001 | Add Pipeline and Segment client models.         | W0-002, W1-001 | `src/pipelineWatch/map/models.js`         | UI can load route, segment, visibility, source, and freshness metadata.                           | `DONE`    |
| PW-W5-002 | Add global oil-pipeline route layer.            | W5-001         | `src/pipelineWatch/map/routes.js`         | Authorized oil pipelines render as route geometry on the world map.                               | `DONE`    |
| PW-W5-003 | Add representative pipeline markers and labels. | W5-002, W5-018 | `src/pipelineWatch/map/markers.js`        | World zoom shows one marker/label per authorized pipeline without excessive overlap.              | `DONE`   |
| PW-W5-004 | Add map level-of-detail transitions.            | W5-002, W5-003 | `src/pipelineWatch/map/lod.js`            | World markers transition to route lines, then segments/assets at local zoom.                      | `DONE` |
| PW-W5-005 | Add route metadata and provenance panel.        | W5-001, W5-002, W5-018 | `src/pipelineWatch/map/routeDetails.js`   | Selecting a route shows operator, product, region, source, freshness, confidence, and visibility. | `DONE`   |
| PW-W5-006 | Add segment detail panel.                       | W5-001, W5-005 | `src/pipelineWatch/map/segmentDetails.js` | Segment view lists cameras, sensors, coverage, incidents, and readiness.                          | `DONE` |
| PW-W5-007 | Add zone editor.                                | W4-001, W5-006 | `src/pipelineWatch/zones/editor.js`       | Operator can create, edit, disable, schedule, and snooze a zone.                                  | `DONE` |
| PW-W5-008 | Add unified alert queue.                        | W0-005, W4-013 | `src/pipelineWatch/incidents/queue.js`    | Queue sorts by severity/age and opens the selected incident.                                      | `DONE` |
| PW-W5-009 | Add evidence panel.                             | W0-004, W5-008 | `src/pipelineWatch/incidents/evidence.js` | Visual, thermal, SCADA, drone, and field evidence render with provenance.                         | `DONE` |
| PW-W5-010 | Add review actions and reasons.                 | W0-005, W5-008 | `src/pipelineWatch/incidents/review.js`   | Confirm, dismiss, escalate, and more-review persist with operator and reason.                     | `DONE` |
| PW-W5-011 | Add dispatch approval, timeline, and field closure. | W0-006, W5-010 | `src/pipelineWatch/incidents/response.js` | Approval is separate from review. The timeline shows dispatch state and closure evidence. | `DONE` |
| PW-W5-012 | Add supervised session-health display.          | W3-007         | `src/pipelineWatch/health/session.js`     | Active, paused, stale, offline, and unavailable states are visible and actionable.                | `DONE`       |
| PW-W5-013 | Add route and evidence visibility controls.     | W0-002, W5-005 | `src/pipelineWatch/access/visibility.js`  | Protected customer routes are not discoverable to unauthorized users.                             | `DONE`       |
| PW-W5-014 | Add coverage/readiness layer and gap-report view. | W4-016, W5-006 | `src/pipelineWatch/map/coverage.js` | The map shows per-segment coverage and readiness states, and the camera-gap report is viewable from the console. | `DONE` |
| PW-W5-015 | Add drone mission map layer. | W5-004, W6-004 | `src/pipelineWatch/map/droneMissions.js` | Requested, active, completed, and failed missions render on the map with state and source visible to authorized operators. | `DONE` |
| PW-W5-016 | Add mobile-friendly response and closure view. | W5-011 | `src/pipelineWatch/incidents/mobile.js` | An operator can review, approve dispatch, and record field closure from a phone-sized viewport without desktop-only controls. | `DONE` |
| PW-W5-017 | Add route geometry import for GeoJSON and KML. | W0-002 | `src/pipelineWatch/map/import.js` | An approved GeoJSON or KML source imports into Pipeline and Segment records preserving route IDs, segment IDs, and coordinate reference information; add unit tests. | `DONE`    |
| PW-W5-018 | Add route authorization source for the standalone app. | W5-002 | `src/standalone/authorization.js` | Standalone startup resolves an authorization state from one explicit source and passes it to the route layer; absent a source, protected routes stay hidden; tests cover authorized, unauthorized, and unconfigured startup. | `DONE` |
| PW-W5-019 | Add pipeline ownership and per-caller route visibility. | W0-002, W5-002, W5-018 | `src/pipelineWatch/map/models.js` | A pipeline carries an owner reference; visibility resolves per caller rather than as one global boolean, so a caller sees only the protected routes it owns; a role-based visibility test covers owner match, owner mismatch, and public routes. | `DONE` |
| PW-W5-020 | Make route authorization defaults fail closed. | W5-002, W5-019 | `src/pipelineWatch/map/routes.js` | `createRouteLayer` and the route model require an explicit caller context instead of defaulting `authorized` to true, so a caller that forgets to pass it hides protected routes rather than exposing them; tests assert the missing-context case hides protected routes and that public routes still render. | `DONE`       |

### W6 Integrations and response

| ID        | Task                                   | Depends on     | Primary write scope                                   | Done when and verify                                                        | Status    |
| --------- | -------------------------------------- | -------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- | --------- |
| PW-W6-001 | Map SCADA points to pipeline segments. | W0-002, W3-004 | `server/pipelineWatch/integrations/scadaMapping.js`   | Approved tags resolve to the correct route/station/segment.                 | `DONE`   |
| PW-W6-002 | Add SCADA alarm focus behavior.        | W6-001, W5-006 | `src/pipelineWatch/integrations/scadaFocus.js`        | Alarm selects the relevant map context and evidence sources.                | `DONE` |
| PW-W6-003 | Add drone mission request flow.        | W3-005, W5-010 | `src/pipelineWatch/integrations/droneMission.js`      | Confirmed incident creates one reviewable mission request.                  | `DONE` |
| PW-W6-004 | Add drone mission status callbacks.    | W3-005, W0-005 | `server/pipelineWatch/integrations/droneStatus.js`    | Mission states update the incident timeline idempotently.                   | `DONE`   |
| PW-W6-005 | Add dispatch outbound request.         | W3-006, W5-011 | `server/pipelineWatch/integrations/dispatchSend.js`   | Reject dispatch without separate, recorded approval. Approved requests are auditable and idempotent. | `DONE` |
| PW-W6-006 | Add dispatch response callbacks.       | W3-006, W0-006 | `server/pipelineWatch/integrations/dispatchStatus.js` | External statuses update the dispatch job; external `closed` status alone does not close the incident. | `DONE`   |
| PW-W6-007 | Add field closure endpoint.            | W0-004, W0-005 | `server/pipelineWatch/integrations/fieldClosure.js`   | A dispatched incident remains open until a field update includes closure evidence. | `DONE`    |
| PW-W6-008 | Add incident, audit, and coverage export. | W0-005, W0-006, W4-016 | `server/pipelineWatch/integrations/export.js` | Export includes source, evidence references, decisions, response state, and segment coverage state. | `DONE` |
| PW-W6-009 | Add SMS/email dispatch fallback. | W6-005 | `server/pipelineWatch/integrations/dispatchFallback.js` | An approved dispatch that cannot reach the webhook is delivered through the SMS/email fallback with the same approval reference and idempotency key; add unit tests. | `DONE` |
| PW-W6-010 | Add SCADA operator acknowledgement. | W6-002 | `server/pipelineWatch/integrations/scadaAcknowledgement.js` | Operators acknowledge SCADA alarms; acknowledgements are audited and no control writes are issued to SCADA; add a test asserting zero SCADA writes. | `DONE` |
| PW-W6-011 | Add response-lead notification. | W0-005, W5-010 | `server/pipelineWatch/integrations/notifications.js` | Confirming or escalating an incident with an assigned response lead sends one notification containing the incident payload; add unit tests. | `DONE` |
| PW-W6-012 | Define the SCADA command boundary with control disabled by default. | W6-001 | `server/pipelineWatch/integrations/scadaCommandGate.js` | No control-write path exists unless an explicit safety gate is configured, and the separately authorized command boundary is documented; add a test asserting control writes stay disabled by default. | `DONE` |
| PW-W6-013 | Correct the dispatch fallback boundary claim. | W6-005 | `server/pipelineWatch/integrations/dispatchFallback.js` | The boundary stops claiming an adapter failure may leave no sender audit row: the W6-005 sender already records a `dispatch_refused` row with code `transport_unavailable` before the fallback runs. A test pins both records for one key and shows they are distinguishable. | `DONE` |
| PW-W6-014 | Send one response-lead notification from the review path. | W5-010, W6-011 | `server/pipelineWatch/integrations/notifications.js` | A confirm or escalate made through the practice review path sends exactly one notification to the recorded response lead through an injected sender; acknowledge, dismiss and more-review send none; a review with no recorded lead reports that it notified nobody; a replay sends no second notification. | `DONE` |
| PW-W6-015 | Make SCADA alarm acknowledgement fail closed. | W6-001, W6-002 | `server/pipelineWatch/integrations/scadaAcknowledgement.js` | Acknowledgement no longer trusts a caller-supplied `authorized` boolean: it requires an explicit authorization source supplied when the boundary is built, and refuses when that source is missing, does not permit the alarm, or the segment is not visible. Refusals keep the mapped segment and a reason, and no path performs a control write. | `DONE` |
| PW-W6-016 | Require an explicit authorization proof for SCADA commands. | W6-001 | `server/pipelineWatch/integrations/scadaCommandGate.js` | The gate stays disabled unless enabled, the separately authorized boundary marker, a per-command authorize function and a writer are all present, and a caller-supplied `authorized` boolean alone cannot pass a command: it needs a permit from the configured gate. Every refusal reports `writes: 0`. | `DONE` |
| PW-W6-017 | Bind a SCADA command proof to its command. | W6-016 | `server/pipelineWatch/integrations/scadaCommandGate.js` | The safety-gate contract requires the proof to name the actor, alarm and command value it authorises, and the gate refuses a proof that does not match the request. A test shows one proof cannot authorise a second alarm, a different command value or a different actor. | `DONE` |
| PW-W6-018 | Resolve segment visibility instead of accepting it. | W6-015, W6-016 | `server/pipelineWatch/integrations/scadaAcknowledgement.js` | Visibility comes from the configured authorization source rather than a `visibleSegments` array the caller supplies, so a caller cannot acknowledge or command a segment by asserting it can see it. Tests cover a caller that claims visibility it is not granted and a caller granted visibility it did not list. | `DONE` |
| PW-W6-019 | Keep a failed notification from aborting a review. | W6-014 | `server/pipelineWatch/incidents/practiceReview.js` | A sender that throws, or a notifier that fails, produces a refusal receipt with the failure reason and the review result still reaches the caller, so no notification outcome can discard an applied and audited review. A test injects a throwing sender and asserts the review result, the refusal receipt and the audit row all survive. | `DONE` |
| PW-W6-020 | Make the pilot notification count its own observation. | W6-014 | `scripts/pipeline-watch-pilot-check.mjs` | The pilot prints the number of send calls its injected sender actually received, not the number of `sent: true` receipts the module returns, so the count can disagree with the module and fail the line. | `DONE` |
| PW-W6-021 | Refuse a non-finite command value before the boundary. | W6-017 | `server/pipelineWatch/integrations/scadaCommandGate.js` | A command whose `value` is `NaN`, `Infinity`, an object or an array is refused before the safety gate is asked, so a proof that matches such a value cannot reach the writer. QA proved a `NaN` value passes binding today and wrote once with a permissive gate. | `PLANNED` |
| PW-W6-022 | Send the gate only the bound proof fields. | W6-017 | `server/pipelineWatch/integrations/scadaCommandGate.js` | The safety gate receives a proof containing only the actor, alarm ID and value the module checked, and a test pairs a matching proof with a denying gate to pin that the gate is still asked: `writes: 0` and one gate call. | `PLANNED` |

### W7 Security, audit, and pilot operations

| ID        | Task                                         | Depends on             | Primary write scope                         | Done when and verify                                                                | Status    |
| --------- | -------------------------------------------- | ---------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------- | --------- |
| PW-W7-001 | Add append-only audit event writer.          | W0-005, W0-006         | `server/pipelineWatch/audit/events.js`      | Every review, dispatch, callback, and configuration change is recorded.             | `BLOCKED` |
| PW-W7-002 | Add privacy-mask model and rendering policy. | W0-002, W5-009         | `src/pipelineWatch/privacy/masks.js`        | Masked areas are applied consistently to evidence views.                            | `DONE` |
| PW-W7-003 | Add retention metadata and cleanup policy.   | W0-004, W0-005         | `server/pipelineWatch/storage/retention.js` | Evidence and audit records expose retention state and safe cleanup behavior.        | `DONE`    |
| PW-W7-004 | Add pilot operator identity boundary.        | W0-005, W5-010         | `server/pipelineWatch/access/operator.js`   | Reviews and dispatch actions use a named operator identity.                         | `DONE` |
| PW-W7-005 | Add secret/configuration boundary checks.    | W3-001, W6-005         | `server/pipelineWatch/security/secrets.js`  | Camera, SCADA, drone, and dispatch secrets never enter browser payloads.            | `DONE` |
| PW-W7-006 | Add supervised pilot runbook.                | W5-012, W6-008         | `docs/runbooks/pipeline-watch-pilot.md`     | Runbook covers startup, monitoring state, recovery, review, dispatch, and shutdown. | `DONE` |
| PW-W7-007 | Add end-to-end pilot verification script.    | W1-007, W5-010, W6-008 | `scripts/pipeline-watch-pilot-check.mjs`    | One command runs the core replay and reports pass/fail by workstream.               | `DONE` |

## 6. Progress update procedure

After a task is implemented:

1. Run its listed verification plus the relevant broader test suite.
2. Inspect the actual diff and confirm the write scope stayed narrow.
3. Update the task status to `REVIEW` in the handoff, not by editing this file mid-task.
4. The coordinator reviews the handoff, merges the work, and changes the tracker row to `DONE` or `BLOCKED`.
5. If the task reveals new work, add a new task ID rather than expanding the completed task.
6. Update the workstream rollup only after the task status is accepted.

### Definition of done for any task

- Acceptance statement is demonstrably true.
- Tests or deterministic verification pass.
- No unrelated files changed.
- Contracts and behavior are documented where another agent needs them.
- Handoff includes changed files, commands, result, and follow-ups.

## 7. Coordinator review checklist

Before assigning a task:

- Is the task independent enough to assign?
- Are all dependencies complete?
- Is the write scope disjoint from active tasks?
- Does the acceptance statement describe observable behavior?
- Is the verification command available or included in the task?
- Is the task truly in current scope rather than the deferred edge track?

Before marking it done:

- Does the diff match the task only?
- Did the deterministic checks pass?
- Does the implementation preserve source provenance and safety boundaries?
- Did the agent report any unresolved assumptions?
- Should a follow-up task be created?

## 8. PRD requirement coverage

Every requirement ID from [PRD §8 Functional requirements](PRD_PIPELINE_WATCH.md#8-functional-requirements) maps to the tracker task or tasks that implement it. Rows marked `Unplanned (P1)` are intentionally not yet assigned; revisit them before the stage that needs them. Rows marked `(deferred)` are P2 edge-monitoring requirements implemented by `DEFERRED` W2 tasks (see §3); `PW-EDGE-04` is the one row mapped to a plan reference — master plan Stage 6 — rather than a task ID, because its watchdog and worker-restart work is deliberately unscheduled. Where a mapped task's done-when criteria do not spell out an acceptance nuance (for example the PW-SEG-01 import path, PW-SCADA-02 valve and camera-group scoping, or the PW-LEAK-06 24-hour lookback), the PRD requirement text remains authoritative. Keep this appendix in sync when tasks are added or changed.

| PRD ID | Priority | Covered by | Notes |
| --- | --- | --- | --- |
| PW-SEG-01 | P0 | PW-W5-001, PW-W5-002, PW-W1-001 | Route and segment records, map layer, fixture geometry. |
| PW-SEG-02 | P0 | PW-W5-002, PW-W5-003 | World-zoom markers and labels. |
| PW-SEG-03 | P0 | PW-W5-004, PW-W5-006 | Level-of-detail drill-down into segments. |
| PW-SEG-04 | P0 | PW-W5-004, PW-W5-014 | Styling by status, risk, coverage, and incident state. |
| PW-SEG-05 | P0 | PW-W5-017, PW-W1-001 | GeoJSON/KML import plus fixture geometry. |
| PW-SEG-06 | P0 | PW-W5-013 | Route visibility and access controls. |
| PW-SEG-07 | P0 | PW-W5-013, PW-W5-005 | Reference vs customer-owned route provenance. |
| PW-SEG-08 | P1 | PW-W5-005 | Route metadata panel. |
| PW-SEG-09 | P0 | PW-W5-006 | Segment metadata in detail panel. |
| PW-SEG-10 | P0 | PW-W5-006, PW-W1-001 | Linked cameras and coverage in segment view. |
| PW-SEG-11 | P1 | Unplanned (P1) | Segment types; revisit before type-specific guidance is needed. |
| PW-CAM-01 | P0 | PW-W5-001, PW-W3-007 | Camera metadata and health states. |
| PW-CAM-02 | P0 | PW-W4-015 | Readiness scoring. |
| PW-CAM-03 | P0 | PW-W4-015, PW-W5-014 | Plain-language gap reasons and the gap-report view. |
| PW-CAM-04 | P1 | Unplanned (P1) | Customer camera metadata adapter. |
| PW-CAM-05 | P1 | PW-W4-015 | Re-scoring on metadata or health change is part of the readiness task. |
| PW-ZONE-01 | P0 | PW-W5-007, PW-W4-001 | Zone editor and matching. |
| PW-ZONE-02 | P0 | PW-W4-002, PW-W5-007 | Schedules and maintenance snooze. |
| PW-ZONE-03 | P0 | PW-W4-003 | Detection classes include motorcycles. |
| PW-ZONE-04 | P0 | PW-W4-003, PW-W4-004 | Intrusion and loitering events. |
| PW-ZONE-05 | P1 | PW-W4-005 | Digging/tampering policy. |
| PW-ZONE-06 | P0 | PW-W4-006 | Nuisance filtering. |
| PW-INC-01 | P0 | PW-W4-011, PW-W4-012, PW-W5-008 | Grouping, dedupe, and alert queue. |
| PW-INC-02 | P0 | PW-W4-011 | Cross-camera grouping. |
| PW-INC-03 | P0 | PW-W4-013, PW-W5-008, PW-W5-009 | Severity, queue, and evidence display. |
| PW-INC-04 | P0 | PW-W5-010 | Review decisions. |
| PW-INC-05 | P0 | PW-W5-010 | Dismissal reasons and notes. |
| PW-INC-06 | P0 | PW-W7-004, PW-W7-001 | Operator identity and audit trail. |
| PW-INC-07 | P1 | PW-W6-011 | Response-lead notification. |
| PW-INC-08 | P1 | Unplanned (P1) | Nearby-camera handoff. |
| PW-COV-01 | P0 | PW-W4-016, PW-W5-014 | Coverage state compute and view. |
| PW-COV-02 | P0 | PW-W4-016, PW-W5-014 | Camera-gap report compute and view. |
| PW-COV-03 | P1 | Unplanned (P1) | Incident hotspots. |
| PW-COV-04 | P1 | PW-W6-008 | Export extended to include coverage data. |
| PW-LEAK-01 | P0 | PW-W1-003, PW-W3-003 | Thermal fixture and adapter. |
| PW-LEAK-02 | P0 | PW-W4-007, PW-W4-008 | Baseline and spread tracking. |
| PW-LEAK-03 | P0 | PW-W4-009 | Liquid color/sheen/texture/temperature evidence. |
| PW-LEAK-04 | P0 | PW-W4-009 | Oil/water/unknown confidence. |
| PW-LEAK-05 | P0 | PW-W4-010 | Weather/time-of-day weighting. |
| PW-LEAK-06 | P0 | PW-W4-011 | Cross-source correlation links spill alerts to recent incidents. |
| PW-LEAK-07 | P1 | Unplanned (P1) | Warm/cold leak signatures. |
| PW-EDGE-01 | P2 | PW-W2-001 (deferred) | Edge-agent interface. |
| PW-EDGE-02 | P2 | PW-W2-004 (deferred) | Local event/evidence queue contract. |
| PW-EDGE-03 | P2 | PW-W2-002 (deferred) | Heartbeat and health telemetry contract. |
| PW-EDGE-04 | P2 | Master plan Stage 6 (deferred) | Watchdogs and worker restart are Stage 6 implementation work; no contract task needed yet. |
| PW-EDGE-05 | P2 | PW-W2-005 (deferred), PW-W7-005 | Credential boundary design and server-side secret checks. |
| PW-EDGE-06 | P2 | PW-W2-003 (deferred) | Configuration versioning and rollback contract. |
| PW-SCADA-01 | P0 | PW-W1-004, PW-W3-004 | SCADA generator and read-only adapter. |
| PW-SCADA-02 | P0 | PW-W6-001 | Tag mapping. |
| PW-SCADA-03 | P0 | PW-W4-011, PW-W6-002 | Correlation and alarm focus. |
| PW-SCADA-04 | P0 | PW-W6-002, PW-W5-009 | Source labeling in alarm focus and evidence panel. |
| PW-SCADA-05 | P0 | PW-W6-010 | Operator acknowledgement without control writes. |
| PW-SCADA-06 | P1 | PW-W6-012 | Command boundary with control disabled by default. |
| PW-DRONE-01 | P0 | PW-W5-015, PW-W6-004 | Mission map layer and status callbacks. |
| PW-DRONE-02 | P0 | PW-W6-003, PW-W3-005 | Mission request flow and adapter. |
| PW-DRONE-03 | P0 | PW-W5-009, PW-W3-005 | Drone evidence in the evidence panel. |
| PW-DRONE-04 | P0 | PW-W6-004, PW-W1-005 | Mission state transitions. |
| PW-DRONE-05 | P1 | Unplanned (P1) | Detection and spill analysis on drone footage. |
| PW-DISP-01 | P0 | PW-W5-011, PW-W6-005, PW-W0-006 | Separate approval and outbound dispatch. |
| PW-DISP-02 | P0 | PW-W6-006, PW-W5-011 | Response callbacks and timeline. |
| PW-DISP-03 | P0 | PW-W6-005, PW-W6-009 | Webhook plus SMS/email fallback. |
| PW-DISP-04 | P0 | PW-W6-005, PW-W6-006 | Idempotent dispatch and callbacks. |
| PW-DISP-05 | P0 | PW-W6-007, PW-W5-011 | Field closure with evidence. |

Enabling tasks (shared contracts, fixtures, replay, validation, and audit plumbing) intentionally have no §8 row. `PW-W5-016` maps to PRD §11 Milestone 2 (mobile-friendly response and closure view) rather than a numbered §8 requirement.
