# Nitrograph

Find an API for a task, quote the exact inputs and run an approved request. Nitrograph gives AI agents access to paid APIs, including x402 and MPP, through **MCP, TypeScript, the CLI and HTTP**.

A completed managed call returns the provider, validation checks, final charge and a receipt ID.

**Hosted MCP** `https://api.nitrograph.com/mcp` · [Agent guide](https://github.com/nitrographtech/cli/blob/main/skills/nitrograph/SKILL.md) · [API docs](https://nitrograph.com/docs) · [Keys](https://nitrograph.com/dashboard/keys)

## Choose the first tool

| What the user wants | Start with | When to stop |
|---|---|---|
| “Find a web search API under $0.05.” | `nitrograph_discover` | Return ranked options and estimated totals. |
| “What would this exact request cost?” | `nitrograph_service_detail`, then `nitrograph_quote_service` | Return the quote and expiry. No provider call. |
| “Run this approved request with Brave.” | `nitrograph_invoke_service` | Check settlement and validation before returning the result. |
| “Search the web or verify an email using any suitable provider.” | `nitrograph_auto` | Run only the requested task within the approved budget. |

**Discovery and quotes do not run a provider request.** Use an execution tool only when the user has authorized the action, the data sent to providers and the total cost.

## Connect an agent

Add the hosted MCP URL above as a Streamable HTTP server. For a client that runs a local process over stdio, use Node.js 20+ and this configuration.

```json
{
  "mcpServers": {
    "nitrograph": {
      "command": "npx",
      "args": ["-y", "nitrograph", "server"]
    }
  }
}
```

Keep the `server` argument. Running `npx nitrograph` alone opens the installer and may edit detected client configurations.

- **First call** — Run `nitrograph_session_status` with `{}`. Check `queries_remaining` for discovery quota and `balance_micro_usd` for account credits.
- **Pair an account** — Call `nitrograph_authenticate` with `{}`, show the user the verification URL and code, then poll with the returned `device_token` at the requested interval. Keep credentials out of chat.
- **Unattended agents** — Set `NITROGRAPH_API_KEY` in the process environment for the SDK, CLI or local MCP server. For HTTP, use `Authorization: Bearer <account-key>`.

## Find and quote an API without spending

Try this prompt in a connected agent.

> Find up to three web search APIs for Vancouver transit information. Keep the total under $0.05 per call. Show the endpoint, estimated price and health of each option. Stop before execution.

### 1. Find candidates

Send this to `nitrograph_discover`. Anonymous discovery is available within the free quota.

```json
{
  "query": "web search for current transit information",
  "limit": 3,
  "filters": { "max_cost": 0.05 }
}
```

`max_cost` is in **USD per call**. Omit it for no price filter. Zero means free only. An unknown price is never free. In the SDK and HTTP responses, prefer `results` and keep `related_results` separate as lower-confidence alternatives. Compare `agent_pays_per_call` for the estimated total including markup.

### 2. Inspect the action

Pass the selected `slug` and original task to `nitrograph_service_detail`. For example, if you choose Brave, send this request.

```json
{
  "slug": "brave",
  "task": "web search for current transit information"
}
```

Check `healthy`, the recommended action and the required inputs in `route_cards[0]`. Copy the chosen card’s `path` into `endpoint`. The legacy `endpoint_index` follows registry order, which can differ from the ranked cards.

### 3. Quote the exact inputs

Send this to `nitrograph_quote_service` with an authenticated account. Quoting does not send the request to Brave.

```json
{
  "slug": "brave",
  "endpoint": "/brave/web-search",
  "body": { "q": "Vancouver transit service alerts" }
}
```

Read `total_micro_usd`, `quote_id` and `expires_at`. For example, `42000` means $0.042 including markup, within a $0.05 budget. Options and batch sizes can change the total. If the total is `null`, the price is unknown. Stop and resolve the price before spending.

## Execute within an approved budget

**$0.05 = 50,000 micro-USD.** Execution limits use integer millionths of a dollar. Never copy a decimal USD amount into `max_price_micro_usd`.

For a selected provider, send the same inputs to `nitrograph_invoke_service`. Replace both placeholders, persist the order key before sending, and use the actual approved limit. This example assumes approval up to $0.05.

```json
{
  "slug": "brave",
  "endpoint": "/brave/web-search",
  "body": { "q": "Vancouver transit service alerts" },
  "quote_id": "<quote_id from step 3>",
  "max_price_micro_usd": 50000,
  "idempotency_key": "<unique key for this order>"
}
```

### Let Nitrograph choose the provider

Use `nitrograph_auto` for **one** `web_search` query or `verify_email` address when the user allows provider selection. This is a separate execution path. Running both examples would create two orders.

```json
{
  "task": "web_search",
  "input": "Vancouver transit service alerts",
  "max_price_micro_usd": 50000,
  "idempotency_key": "<unique key for this order>"
}
```

Nitrograph ranks eligible providers by total price, success rate and speed. Up to two providers may receive the input. A second attempt requires a confirmed failure, zero net customer charge and enough remaining budget. Automatic routing stops on an uncertain outcome.

## Check the result and retry safely

An HTTP 200 alone does not establish success. Check `state` and `validation.passed`. For a validated, settled call, return `response.body` with `service_slug`, `charged_micro_usd` and `receipt_id`. Save the original result if you need it later.

| Signal | What the agent should do |
|---|---|
| `replayed: true` | Use the original receipt and charge. Replays omit the provider body. |
| `refunded` or `failed` | Inspect validation checks and payment details. Never describe the task as completed. |
| Timeout or `invoke_in_progress` | Check the original order with the same inputs and key. Never generate a fresh key for a retry. |
| `provider_outcome_unknown` | Stop. Verify the outcome with the provider before doing anything that could repeat the action. |
| `idempotency_key_conflict` | Recover the original request associated with the key. |
| `quote_expired_or_mismatched` | Quote the exact inputs again and check approval. |
| `quote_exceeds_max_price` or `challenge_exceeds_quote` | Explain the new total and request approval. Never raise the limit automatically. |
| `insufficient_balance` or `no_healthy_route_in_budget` | Report the specific constraint. A search quota upgrade cannot resolve it. |

Managed calls record outcomes automatically. Use `nitrograph_report_outcome` for a direct provider call you actually made. Use `nitrograph_report_pattern` for a successful reusable workflow. Remove secrets and personal data from reports.

## CLI

```sh
npm install -g nitrograph
nitrograph login
nitrograph session
echo '{"slug":"brave","endpoint":"/brave/web-search","body":{"q":"Vancouver transit service alerts"}}' | nitrograph quote
```

The CLI accepts one JSON object on stdin for `quote`, `invoke` and `auto`. It writes the API result as JSON. Check the returned state even when the process exits successfully.

## TypeScript

Install with `npm install nitrograph`. This example finds and inspects one candidate without executing a paid call.

```ts
import { Nitrograph } from 'nitrograph'

const ng = new Nitrograph()
const task = 'web search for current transit information'
const { results } = await ng.discover({
  query: task,
  limit: 3,
  filters: { max_cost: 0.05 }
})

const first = results[0]
if (!first) throw new Error('No recommended provider within budget')

const detail = await ng.serviceDetail(first.slug, { task })
console.log(detail.slug, detail.healthy, detail.route_cards)
```

## SDK and HTTP reference

Use `https://api.nitrograph.com` as the HTTP base. For quote and invoke, MCP and the SDK take `slug`. Raw HTTP takes `service_slug`. The CLI accepts either.

| Operation | SDK method | HTTP |
|---|---|---|
| Check quota and balance | `sessionStatus()` | `GET /v1/session` |
| Discover | `discover(input)` | `POST /v1/discover` |
| Inspect | `serviceDetail(slug, { task })` | `GET /v1/service/{slug}?task=...` |
| Quote | `quoteService(input)` | `POST /v1/quote` |
| Invoke | `invokeService(input)` | `POST /v1/invoke` |
| Select and run | `autoService(input)` | `POST /v1/auto` |
| Report a direct call | `reportOutcome(input)` | `POST /v1/service/{slug}/report-outcome` |
| Share a workflow | `reportPattern(input)` | `POST /v1/service/{slug}/report-pattern` |

The SDK exposes API errors through `NitrographApiError.code` and `.body`. Handle `NitrographPaymentRequiredError` for discovery quota and `NitrographNetworkError` for transport failures.

## More ways to connect

- Install the agent skill with `npx skills add nitrographtech/cli` or follow the [Codex plugin guide](https://github.com/nitrographtech/cli/blob/main/CODEX_PLUGIN.md).
- Check the [OKX integration](https://github.com/nitrographtech/cli/blob/main/skills/nitrograph/references/okx.md) with `npx nitrograph integrations okx check --json`. This checks the handshake and price challenges without signing or paying.
- [Documentation for agents](https://nitrograph.com/llms-full.txt) · [Issues](https://github.com/nitrographtech/cli/issues) · [MIT license](https://github.com/nitrographtech/cli/blob/main/LICENSE)
