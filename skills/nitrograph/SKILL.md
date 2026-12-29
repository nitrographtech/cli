---
name: nitrograph
description: Find and compare APIs, inspect schemas, quote exact inputs, execute approved calls and check receipts with Nitrograph. Use for MCP, TypeScript, CLI and HTTP workflows including x402 and MPP services.
---

# Nitrograph

Match the user's request to one of these tasks. Finding a provider, quoting a request and executing the request are separate decisions.

| User intent | Action |
|---|---|
| Find or compare APIs | Discover and summarize options. Stop before execution. |
| Explain an endpoint or price | Inspect service detail and quote the exact inputs if supplied. |
| Run a specific service | Follow the managed call steps below with the selected provider. |
| Run a web search or verify an email with provider choice delegated | Use automatic selection if the user has approved the budget and sharing the input. |

## Connect

Use the configured MCP tools if available. For remote MCP use `https://api.nitrograph.com/mcp`. Local stdio runs `npx -y nitrograph server`. Bare `npx nitrograph` runs an installer that can modify client configurations.

Check `nitrograph_session_status` with `{}`. Anonymous searches consume discovery quota. Account credits and per-key spending limits apply to managed payments. For pairing, call `nitrograph_authenticate` with `{}`, give the human the verification URL and user code, then poll with the private `device_token` at the specified interval. Store credentials securely. Do not print keys or device tokens.

## Find the right operation

1. Send a concise description of the task to `nitrograph_discover`. Do not put secrets or personal records into discovery queries. Include only the requested filters. Omit `filters` when unconstrained.
2. Keep lower-confidence alternatives separate. MCP can return formatted recommendations. HTTP and SDK responses expose `results` and `related_results`. For another page, increment `offset` by the previous `limit` while `has_more` is true.
3. Compare `agent_pays_per_call` in USD, health and relevant reliability signals. A null price is unknown. `filters.max_cost` is a discovery filter in USD including markup. Zero means free only.
4. Pass the stable `slug` and the original query as `task` to `nitrograph_service_detail`. Check `healthy`, `route_cards`, required inputs, payment options and gotchas. Confirm that the endpoint performs the requested action. For example, verifying an email and sending an email are different actions.
5. Use the selected card’s `path` as `endpoint`. Registry indexes can differ from ranked card positions. Treat sample values as examples. Obtain missing inputs before quoting.

Example discovery arguments for a five-cent ceiling

```json
{"query":"web search for current transit information","limit":3,"filters":{"max_cost":0.05}}
```

## Managed calls

1. Call `nitrograph_quote_service` with the chosen `slug`, `endpoint` and exact `query` or `body`. It previews the price without contacting the provider. Check `total_micro_usd`, `balance_micro_usd`, `quote_id` and `expires_at`. Stop for an unknown price or a quote outside the approved budget.
2. Confirm authority for the action, the information sent and the total. Never infer permission to spend from a request for prices. One dollar equals 1,000,000 micro-USD.
3. Persist one unique `idempotency_key` per logical order. Call `nitrograph_invoke_service` with the unchanged quoted inputs, `quote_id`, the key and `max_price_micro_usd` within the approved limit. The live provider price can change. Never raise a limit without authorization.
4. Verify the result as described below.

## Automatic selection

Use `nitrograph_auto` only for `web_search` or `verify_email`. Send a single string `input`, the approved integer `max_price_micro_usd` and a persistent `idempotency_key` along with `task`. This tool can spend credits. It selects by price, success rate and speed. Up to two providers may receive the input, with a second attempt only after a confirmed failure with zero net charge and sufficient remaining budget. Do not submit a parallel managed order for the same task.

## Verify and recover

- Treat a managed call as successful only when `state` is `settled` and `validation.passed` is true. Check that the result answers the task. Return the useful content from `response.body`, provider, final `charged_micro_usd` and `receipt_id`. Save the original result if needed.
- For `replayed: true`, the provider body is omitted. Reuse the original receipt. For `refunded` or `failed`, explain the failed validation or payment and the actual charge.
- For a timeout or `invoke_in_progress`, check the same order with unchanged inputs and key. For `provider_outcome_unknown`, stop and verify externally before taking further action. For `idempotency_key_conflict`, recover the original request.
- For `quote_expired_or_mismatched`, quote the exact inputs again. For `quote_exceeds_max_price` or `challenge_exceeds_quote`, explain the new total and check authorization.
- Explain `insufficient_balance`, `no_healthy_route_in_budget` and other payment errors directly. Only discuss search quota when Nitrograph reports that discovery quota was exhausted.
- Managed invocations record outcomes automatically. Use `nitrograph_report_outcome` for a real direct provider call. A payment challenge alone is neutral. Share a reusable successful workflow via `nitrograph_report_pattern` with sanitized templates. Never submit secrets, personal data or raw responses in reports.

## References

- [CLI, SDK, HTTP and MCP examples](https://github.com/nitrographtech/cli#readme)
- [OKX and OnchainOS workflow](references/okx.md)
- [Agent documentation](https://nitrograph.com/llms-full.txt) · [Privacy](https://nitrograph.com/privacy) · [Terms](https://nitrograph.com/terms)
