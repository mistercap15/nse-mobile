# MCX manual signals

BullDesk's MCX route is now a read-only strategy dashboard. It does not place,
modify or cancel exchange orders, connect a trading token, or change engine mode
or arming. The existing paper strategy must remain running (PAPER mode); hiding
the controls has not changed the deployed engine configuration. A reported LIVE
or OFF mode is an explicit warning, not an active manual call.

## Signal semantics

- **Waiting**: a plan with a buy/sell bias, breakout level, initial stop and
  provisional target/breakeven. A touch, wick or unfinished candle is not a
  confirmed breakout.
- **Breakout confirmed**: the server reports its `triggered` /
  `SIGNAL_PENDING_ENTRY` state. T2-B1 requires a completed 15-minute candle
  strictly beyond the prior-day high or low, and references the next bar open
  for entry. The next open may fail the existing positive-risk / one-ATR rule.
  The screen offers a quote calculator for the user-entered broker price; that
  is arithmetic, not verification of a broker order or that the entry window
  remains open. Stop is the server's plan stop; target and breakeven are 2.5R
  and 1.5R from the entered quote. Verify exchange price ticks and actual fills.
- **Strategy tracking / Breakeven signalled**: the simulator's reference
  entry and stop, not a broker execution report or another entry prompt.
- **Finished / Too late / No trade / Stale / Unavailable**: no new entry
  prompt. Old session prices are not presented as current. A worker timestamp
  older than 20 minutes is treated as stale (a recent worker timestamp is not
  independent proof of fresh candle data). An upcoming plan and a stale
  pre-entry plan are explicitly labelled reference-only.

No performance or position P&L is represented as the user's real trade result.
The strategy models one intraday trade per symbol, not actual holdings.

## Push alerts

The authenticated server routes are unchanged:
- `GET /api/mcx/status` existing strategy snapshot
- `GET /api/mcx/alerts?limit=20` recent server alerts (read only)
- `POST /api/mcx/push-token` device registration (not a trade)
- Existing Android channel `mcx-alerts`; taps open `/mcx` after PIN unlock.

The app displays the four documented alert events and keeps the alert's text
and timestamp when provided. A plan alert is not an entry; notification history
does not override strategy state. The handset cannot generate a timely
lock-screen alert from polling while it is closed; the server must send it.

Before using this for manual trading, verify on the **currently deployed** server
that `ENTRY_TRIGGERED` is sent on the transition to confirmed 15-minute close
rather than after the following candle finishes; check that it is sent in PAPER
mode, includes the contract, direction, signal close time, breakout, stop, and
properly labelled indicative target, and is emitted only once per qualifying
signal. If the next open fails the risk gate, send a cancellation/skip notice
rather than presenting it as a confirmed execution. Confirm BE and exit events
are delivered with the event timestamps and distinct titles.

The checked-in server snapshot does not include the deployed push sender.
Do not overwrite the server with that snapshot. Retrieve and review the
deployed worker and push module (source only; no environment, tokens or keys)
to verify the real sender and timing. Test on a physical device with the app
open, backgrounded and locked. Push delivery can be delayed; check current
snapshot and broker quote instead of executing from a stale notification.

## Release

No native dependencies, build channel, runtime, package, Firebase or push
channel changes. Compatible installed Android build: preview, runtime 1.1.0.
Run `npm run typecheck && npm run lint && npm test` before publishing an OTA.
