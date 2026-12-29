import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Nitrograph, NitrographApiError } from '../src/harness.ts';
import { invokeService, quoteService } from '../src/api.ts';
import { TOOLS } from '../src/server.ts';

test('MCP and SDK send the selected path and preserve an over-cap response', async (context) => {
  const schema = TOOLS.find((tool) => tool.name === 'nitrograph_invoke_service')!.inputSchema;
  assert.ok('endpoint' in schema.properties && 'max_price_micro_usd' in schema.properties);
  const refusal = { error: 'quote_exceeds_max_price', quoted_micro_usd: 381600 };
  const requests: unknown[] = [];
  const send = async (_input: unknown, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body)));
    return Response.json(refusal, { status: 402 });
  };
  context.mock.method(globalThis, 'fetch', send);
  const input = { slug: 'apollo', endpoint: '/apollo/people-enrichment' };
  const result = await invokeService({ ...input, max_price_micro_usd: 0 });
  assert.ok('error' in result && result.error);
  assert.deepEqual(result.body, refusal);
  const sdk = new Nitrograph({ fetch: send });
  await assert.rejects(() => sdk.invokeService({ ...input, maxPriceMicroUsd: 0 }), NitrographApiError);
  assert.deepEqual(requests, Array(2).fill({ endpoint: input.endpoint, max_price_micro_usd: 0 }));
});

test('both clients send the same preview request without invoking', async context => {
  const requests: unknown[] = [];
  const send = async (url: unknown, init?: RequestInit) => {
    assert.equal(new URL(String(url)).pathname,'/v1/quote');
    requests.push(JSON.parse(String(init?.body)));
    return Response.json({ quote_id: 'preview' });
  };
  context.mock.method(globalThis, 'fetch', send);
  const input = { slug: 'apollo', endpoint: '/apollo/people-enrichment', body: { reveal_phone_number: true } };
  await quoteService(input);
  await new Nitrograph({ fetch: send }).quoteService(input);
  assert.deepEqual(requests,Array(2).fill({ service_slug: input.slug, endpoint: input.endpoint, body: input.body }));
});
