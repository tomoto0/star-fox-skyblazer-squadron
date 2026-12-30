# Skyblazer Squadron · Full game access

## What players buy

Waves 1–12 are free, including the Wave 12 boss. Once you win, the game saves your flight before the next upgrade. Sign in or create a pilot account, choose a currency and pay once to unlock Waves 13–26. There is no subscription.

| Currency | One-time price |
|---|---:|
| USD | US$5 |
| JPY | ¥500 |
| EUR | €4 |
| GBP | £4 |

Your purchase is linked to your account. On another device, select **SIGN IN** on the title screen and use the same username and password to restore access and your latest checkpoint. After a defeat, your next flight starts at Wave 1. You keep full access.

Before you pay, you must confirm that you want immediate access once payment is confirmed and acknowledge that your right to cancel ends when delivery begins. Digital sales are final and non-refundable, except where required by law.

## Configure Manus

The server uses Node.js and a MySQL-compatible database. Confirm the runtime, connection format and TLS requirements with the host. Manus Storage credentials for video playback are separate from the database credentials.

1. Set `PUBLIC_ORIGIN` to the exact public HTTPS origin without a trailing slash. Store `DATABASE_URL`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in server-side secrets. Separate test and live databases, keys and signing secrets. Enable TLS with certificate verification as required by the database provider.
2. Use Node.js 20.19 or newer. Run `npm ci` and `npm run db:migrate` on initial setup. The schema leaves existing tables in place. Use a least-privilege database user for the application after migration.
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

The signed-in session identifies the buyer. Players choose their currency. The server sets the price in `server/checkout.mjs`. Checkout uses `locale=en`, `mode=payment` and quantity one. Neither `/?checkout=return` nor `/?checkout=cancel` grants access.

The server verifies the signature and checks the environment, order ID, session ID, user ID, SKU, amount, currency and payment state. It records the event ID, settles the order and grants access in one transaction. Repeated or out-of-order notifications cannot duplicate or reverse a settled purchase. For a long delay, compare the Stripe event delivery history with `sky_orders` and resend any missing notifications.

See Stripe’s guides to [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment), [signature verification](https://docs.stripe.com/webhooks/signature) and [Checkout Session parameters](https://docs.stripe.com/api/checkout/sessions/create).

## Saves and content delivery

- `sky_pilots` stores a username, an individually salted scrypt hash, full game access, the latest checkpoint and a revision number. Sessions last 30 days. `sky_sessions` stores a hash of the cookie value. HTTPS sessions use Secure, HttpOnly and SameSite=Lax.
- `/api/play.js` serves the appropriate game bundle for the session. The free version excludes code marked `fullGame:`. Both bundles exclude `serverOnly:` encounter scripts. The server checks access again at `/api/waves/{number}` when starting each wave from 13 through 26.
- Server access controls cover game delivery. Manage public Git history and previously distributed assets separately. Flight controls and scoring run in the browser. The server checks access and validates checkpoint data.

## Before release

- Run `npm test`. Set `SKY_TEST_DATABASE_URL` to a separate test database before running `npm run test:payments`. The latter creates test accounts and orders, mocks Stripe network calls and verifies signatures with the official SDK.
- In Stripe test mode, verify all four currencies, English Checkout, cancellation, payment failure, signed events, retries, cross-device restoration, Wave 13 entry and HTTP 206 movie playback. Keep test orders separate from live orders.
- For multiple server instances, configure shared sign-in rate limits at the gateway. Application limits are per process. Establish password recovery, support, terms of sale, tax, refund and dispute procedures for each sales region. Access is not revoked automatically.
