# Skyblazer Squadron · Air Duel, fighter purchases and full game access

## What players buy

Waves 1–12 are free, including the Wave 12 boss. Once you win, the game saves your flight before the next upgrade. Sign in or create a pilot account, choose a currency and pay once to unlock Waves 13–26. The full game also includes one fighter of your choice. There is no subscription.

| Currency | One-time price |
|---|---:|
| USD | US$5 |
| JPY | ¥500 |
| EUR | €4 |
| GBP | £4 |

### Air Duel battlefields

The arena selector and hangar display prices in US dollars regardless of the browser language. At checkout, choose USD, JPY, EUR or GBP. The payment button shows the amount in the selected currency. Resuming an open order selects its original currency.

Select **Air Duel** on the sortie screen. Azure Atoll is free. Each of Cascade Labyrinth, Ember Crown and Periapsis Drift is a separate, permanent unlock for the signed-in pilot. A single arena costs **US$1.49 / ¥150 / €1.19 / £1.19**. A campaign purchase and a fighter purchase each have their own entitlements. Choose an arena to sign in, purchase or check a pending payment. To restore it on another device, sign in with the same pilot account.

### Individual fighters

Open **Pilot HQ → Hangar**, choose an unowned fighter and sign in. Select **Buy once**, choose a currency and confirm immediate delivery. Checkout is a single payment. On confirmation the fighter joins your hangar. Select **Equip fighter** when you want to fly it.

| Fighter | USD | JPY | EUR | GBP |
|---|---:|---:|---:|---:|
| Phantom X | US$1.49 | ¥150 | €1.19 | £1.19 |
| Aurora | US$1.79 | ¥180 | €1.39 | £1.39 |
| Viper | US$1.99 | ¥200 | €1.59 | £1.59 |
| Titan | US$2.29 | ¥230 | €1.79 | £1.79 |
| Eclipse | US$2.49 | ¥250 | €1.99 | £1.99 |

Fighter purchases leave campaign access, the current loadout, saved flight, Star Credits and unused gift choices intact. You can still earn any fighter for 5,000 SC or use a Day 30 or full game gift. Each gift pays for one unowned fighter. If you already own all five, there is no remaining fighter to redeem.

Your purchase is linked to your account. On another device, select **SIGN IN** on the title screen and use the same username and password to restore access and your latest checkpoint. After a defeat, your next flight starts at Wave 1. You keep full access.

Before you pay, you must confirm that you want immediate access once payment is confirmed and acknowledge that your right to cancel ends when delivery begins. Digital sales are final and non-refundable, except where required by law.

## Configure Manus

The server uses Node.js and a MySQL-compatible database. Confirm the runtime, connection format and TLS requirements with the host. Manus Storage credentials for video playback are separate from the database credentials.

1. Set `PUBLIC_ORIGIN` to the exact public HTTPS origin without a trailing slash. Store `DATABASE_URL`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in server-side secrets. Separate test and live databases, keys and signing secrets. Enable TLS with certificate verification as required by the database provider.
2. Use Node.js 20.19 or newer. Run `npm ci` and `npm run db:migrate` before starting this release, including on an existing installation. Check that `sky_careers`, `sky_world` and `sky_orders.sku` exist. The migration adds the column once and labels pre-existing orders `skyblazer-full-v1`. The migration user needs ALTER on an older installation. Use a least-privilege database user for the application after migration.
3. Start the server with `npm start`. Route all paths to this process over HTTPS. The host supplies `PORT`. For local development without `PUBLIC_ORIGIN` the default is `http://127.0.0.1:8747`. Use the same origin in the browser.
4. Keep the repository outside the public document root. Purge old cached copies of `/src/`, video, audio and HTML. Disable shared caching of `/api/*` and restricted assets. Forward cookies, Origin, Range, Stripe-Signature and the original request bytes through the reverse proxy.

## Connect Stripe Checkout

Register `/api/stripe/webhook` on the public server as the Stripe endpoint. Use its signing secret and subscribe to these events.

| Event | Server action |
|---|---|
| `checkout.session.completed` | Grant access when `payment_status` is `paid`. Otherwise wait for payment. |
| `checkout.session.async_payment_succeeded` | Grant access after confirming delayed payment. |
| `checkout.session.async_payment_failed` | Mark an unsettled order as failed and allow another attempt. |
| `checkout.session.expired` | Expire an unsettled order and allow another attempt. |

The signed-in session identifies the buyer. Players choose their currency. The server maps the fighter or arena ID to a product and price in [server/products.mjs](server/products.mjs). Amounts are in minor units, including whole yen. Omit both IDs to buy the campaign. The server rejects requests that specify both. Each session carries a pilot ID, order ID, SKU and the applicable fighter or arena ID in its metadata. Checkout uses `locale=en`, `mode=payment` and quantity one. Neither `/?checkout=return` nor `/?checkout=cancel` grants access.

Orders are independent per pilot and product. A retry reuses the same Stripe idempotency key. To switch currencies the server first expires the previous unpaid Checkout Session. After returning from Checkout, sign in on the same account to resume or choose **Close unpaid order** to free that fighter for SC or a gift. A pending payment must settle first. After a connection error retry the same order and currency. If payment is delayed, use **Check payment status** or reopen the hangar later.

The server verifies the signature and checks the environment, order ID, session ID, user ID, SKU, amount, currency and payment state. It records the event ID, settles the order and grants access in one transaction. A paid fighter order adds only that ID to `sky_careers.progress.ships`. A campaign payment sets `sky_pilots.unlocked`. Each paid arena is identified by a `sky_orders` row with the matching pilot, `state='paid'` and SKU `skyblazer-arena-{cascade|ember|drift}-v1`. Existing installations can use the same order table. Repeated or out-of-order notifications cannot duplicate or reverse a settled purchase. For a long delay, compare the Stripe event delivery history with `sky_orders` and resend any missing notifications.

See Stripe’s guides to [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment), [signature verification](https://docs.stripe.com/webhooks/signature) and [Checkout Session parameters](https://docs.stripe.com/api/checkout/sessions/create).

## Saves and content delivery

- `sky_pilots` stores a username, an individually salted scrypt hash, full game access, the latest checkpoint and a revision number. Sessions last 30 days. `sky_sessions` stores a hash of the cookie value. HTTPS sessions use Secure, HttpOnly and SameSite=Lax.
- `/api/play.js` serves the appropriate game bundle for the session. The free version excludes code marked `fullGame:`. Both bundles exclude `serverOnly:` encounter scripts. The server checks access again at `/api/waves/{number}` when starting each wave from 13 through 26.
- The two store bundles include Azure Atoll and previews of all four arenas. On each paid launch or rematch, `GET /api/arenas/{id}` checks the signed-in pilot against the order ledger before returning that layout with private, no-store caching. The static build has Azure Atoll only. Air Duel results are local and independent of campaign saves and world scores.
- Server access controls cover game delivery. Manage public Git history and previously distributed assets separately. Flight controls and scoring run in the browser. The server checks access and validates checkpoint data.

## Pilot rewards and rankings

- The signed-in game uses `POST /api/career` with the same session, pilot ID and origin checks as checkpoint saves. Every operation locks the account row in a MySQL transaction. The server computes the current UTC date, balance, gift eligibility, medal payouts and record changes. No separate Stripe product is needed.
- A login day counts once, even if the user opens several tabs or devices. Days accumulate across absences. SC rewards repeat on a weekly schedule, with one-time finishes on days 3, 7 and 14 and one fighter choice on day 30. Owners with a confirmed `sky_pilots.unlocked` flag get one independent choice, including existing owners. A player may also spend 5,000 SC per unowned fighter. The Hangar asks for confirmation before committing either exchange.
- `sky_careers` stores the wallet, redemption history, owned fighters, selected loadout, medals, public callsign and current flight. Starting a new sortie supersedes the previous ranked flight for that account. Wave completion and defeat send a receipt for the current wave. A repeated receipt for the last accepted wave has no effect. An exit leaves rewards from completed waves intact.
- `GET /api/world?board=score&period=all` shows the best 50 public records and a signed-in pilot's own position. Valid boards are `score`, `kills`, `rescues`, `boss` (add `&boss=3` for Wave 3), and `clears`. Periods are `all`, `week` (Monday UTC) and `day` (UTC). Each report updates its current periods. Best score, personal kills and rescues are per flight, boss times use active game milliseconds, and campaign completions accumulate. A public callsign is optional and must differ from the login name. Hiding records removes them from public queries.
- The server checks the flight ID, next wave, elapsed time, plausible event bounds and paid access. Only previously accepted results can seed a ranked score on resume. Signing in at Wave 12 still permits a ranked campaign clear. An unverified later save can continue playing and earning medals but cannot seed a campaign clear record. Scores originate in the browser, so these checks cannot prove every combat event. Use server simulation or replay validation before offering prizes with monetary value.
- Keep `/api/career` and `/api/world` on the same origin with private, uncached responses. The database-free and static editions store a separate local career. They cannot publish results or grant a purchaser's fighter. Device balances never enter the account wallet.

## Before release

- Run `npm test`. Set `SKY_TEST_DATABASE_URL` to a separate test database before running `npm run test:payments`. The latter creates test accounts and orders, mocks Stripe network calls and verifies signatures with the official SDK. Run `npm run test:career` against the same isolated test database to check concurrent redemptions, a 26-wave receipt sequence, saved flights, visibility and ranking ties.
- In Stripe test mode, verify the campaign and each fighter, all four currencies, English Checkout, cancellation, payment failure, signed events, retries, cross-device restoration, Wave 13 entry and HTTP 206 movie playback. Keep test orders separate from live orders.
- For multiple server instances, configure shared sign-in rate limits at the gateway. Application limits are per process. Establish password recovery, support, terms of sale, tax, refund and dispute procedures for each sales region. Access is not revoked automatically.
