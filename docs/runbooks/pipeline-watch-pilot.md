# Pipeline Watch supervised pilot runbook

This runbook uses the repository's existing commands and boundaries. It is for a supervised rehearsal, not an unattended production operating procedure.

## Startup

- **State:** The repository is at the intended commit, Node 24.21.0 is selected, and no pilot process is assumed to be running.
- **Tell:** Run `git status --short`, `node --version`, and `npm test`; the first should be empty, Node should report `v24.21.0`, and the test runner should finish with zero failures.
- **Do:** From the repository root run `source "$HOME/.nvm/nvm.sh" && nvm use 24.21.0`, then `npm test`. If a browser rehearsal is required, run `npm run dev -- --host 127.0.0.1 --port 4173` and open the local URL it prints.
- **Does not do:** Startup does not authorize a caller, enable the route layer, or create a durable audit trail. The route layer starts disabled and access remains a caller-supplied boundary.
- **Tell:** The pilot operator tells the designated response lead that the local rehearsal is starting and records the commit and test result in the pilot notes.
- **Undo:** Stop the foreground Vite process with `Ctrl-C`; no repository or audit state is restored by stopping it.

## Monitoring state

- **State:** Review incidents move through `new`, `acknowledged`, `confirmed`, `escalated`, `dismissed`, and `more_review`. Dispatch jobs use `queued`, `sent`, `acknowledged`, `failed`, and `completed`; an external `closed` callback is recorded separately and does not close the incident. Incident closure is `responseState: closed` only after field evidence.
- **Tell:** Inspect the incident record's `state`, `responseState`, `reviews`, and `evidenceIds`; inspect dispatch `state`, `lastExternalStatus`, `statusCallbacks`, and `externalClosure`. The response panel renders these through `src/pipelineWatch/incidents/response.js`.
- **Do:** Use the real overlay and route-details surface from `src/overlays/worldOverlay.js`; the evidence panel is `src/pipelineWatch/incidents/evidence.js`. For a headless replay, run `node scripts/pipeline-watch-pilot-check.mjs`.
- **Does not do:** A transport status of external `closed` is not field closure, and a visible line is not proof that the underlying source payload is authentic or redacted.
- **Tell:** Tell the response lead when an incident is escalated, a dispatch job fails, or evidence is missing for closure.
- **Undo:** Do not edit an incident state by hand. Return to the existing review action path in `src/pipelineWatch/contracts/incident.js`; for a mistaken pilot, stop the process and restart the supervised rehearsal.

## Recovery

- **State:** A restart is a clean process with no in-memory approval registry and no in-memory audit store.
- **Tell:** Verify with `createPipelineWatchRuntime()` in `server/pipelineWatch/runtime.js` and the `boundary` text on `src/pipelineWatch/incidents/response.js`: both describe process-lifetime memory.
- **Do:** Preserve the fixture inputs and captured output, stop the process, rerun `source "$HOME/.nvm/nvm.sh" && nvm use 24.21.0 && npm test`, then rerun `node scripts/pipeline-watch-pilot-check.mjs`. Re-record approvals after restart.
- **Does not do:** Recovery does not restore approvals, audit rows, dispatch jobs, or a human decision from before restart. The check is a replay, not durable recovery.
- **Tell:** Tell the response lead and pilot owner that the prior in-memory audit and approval state was lost, including the commit and time of restart.
- **Undo:** If the rehearsal is not safe to continue, stop the Vite process with `Ctrl-C` and leave the route layer disabled; do not invent a recovery command.

## Review

- **State:** A new incident is first acknowledged, then may become confirmed, escalated, dismissed, or require more review according to `REVIEW_TRANSITIONS` in `src/pipelineWatch/contracts/incident.js`.
- **Tell:** The review record contains `reviewer`, `decision`, `reason`, and `reviewedAt`; `applyReview` appends an audit event through `server/pipelineWatch/runtime.js`.
- **Do:** Use the review action form in `src/pipelineWatch/incidents/review.js`, or run the composed fixture path in `server/pipelineWatch/incidents/practiceReview.js` through `node scripts/pipeline-watch-pilot-check.mjs`.
- **Does not do:** A review does not create approval or dispatch. A caller-supplied identity is not authentication, and a review cannot close an incident without field evidence.
- **Tell:** Tell the response lead which operator made the decision and why, using the stored review reason and timestamp.
- **Undo:** Do not delete history. A correction is another valid review action if the transition table allows it; otherwise stop and escalate to the pilot owner.

## Dispatch

- **State:** An approval is separate from review. A successful injected dispatch returns a job, while a failed adapter returns `transport_unavailable`; the SMS/email fallback in `server/pipelineWatch/integrations/dispatchFallback.js` reports `delivered: false` because it observes invocation, not receipt.
- **Tell:** Inspect the approval and job fields in `src/pipelineWatch/incidents/response.js` and `server/pipelineWatch/integrations/dispatchSend.js`; the idempotency key and approval reference must match the incident.
- **Do:** Run `node scripts/pipeline-watch-pilot-check.mjs` for the mock path. The checker uses `server/pipelineWatch/incidents/practiceResponse.js`, W5-011's approval panel, W6-005's sender, and W1-006's mock adapter.
- **Does not do:** No real webhook, SMS, email, SCADA write, or drone command leaves this process. An external `closed` callback does not close the incident.
- **Tell:** Tell the response lead before any supervised dispatch rehearsal and report the job id, approval id, idempotency key, and whether the result is only an injected transport observation.
- **Undo:** Do not retry by changing the idempotency key. Stop the rehearsal and use the sender's refusal or the process restart procedure; a restart loses the process-lifetime approval registry and audit store.

## Shutdown

- **State:** No pilot action is in flight, the route layer is disabled or the browser is closed, and no claim of delivery or flight has been made.
- **Tell:** `node scripts/pipeline-watch-pilot-check.mjs` should report its checked workstreams and explicit `NOT CHECKED` lines; for a browser session, stop the foreground `npm run dev` process with `Ctrl-C`.
- **Do:** Record the final commit, output, incident state, dispatch state, closure evidence id, and any restart. Then stop the local server with `Ctrl-C`.
- **Does not do:** Shutdown does not persist the process-lifetime audit store or approval registry and does not undo a real-world action, because this pilot has no real transport boundary.
- **Tell:** Tell the response lead and pilot owner that the rehearsal ended, including failures and items reported as not checked.
- **Undo:** There is no safe undo command for an in-memory rehearsal. Preserve the notes, leave the route layer disabled, and start a new supervised run if another check is needed.

## Supervised-pilot limits

Authorization flags are caller-supplied, not identity verification; no surface is entitlement-gated. There is no SCADA control write. The drone adapter is in-process only. The SMS/email fallback observes an injected transport call and does not prove delivery. Audit rows and approval records are process-lifetime memory and disappear on restart.

## Pilot checker discovery

Run `node scripts/pipeline-watch-pilot-check.mjs` from the repository root. It needs no arguments. The Node 24 `node --test` gate does not discover this file because it is under `scripts/` and does not end in `.test.mjs`; that is intentional, so the operator runs it explicitly rather than mistaking a discovery pass for a pilot replay.

The checker maps its pilot stages to the repository workstreams as follows: review is W5-010, dispatch is W6-005, closure is W6-007, and monitoring/recovery are W7-006 runbook limits. Its supported deliberate breaks are `missing-fixture`, `wrong-segment`, and `unapproved-dispatch`; an unknown value fails before replay.
