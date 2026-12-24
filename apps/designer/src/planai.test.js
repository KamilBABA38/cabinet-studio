import * as SDK from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answer, wall } from './plan.fixture.js';
import { MODEL, claudeReader, costOf, estimate, explain, request } from './planai.js';

const image = { w: 1700, h: 2200, page: 1, data: 'AAAA' };

describe('the request', () => {
  it('names the pages, asks for the fixed shape, and sends codes without prices', () => {
    const r = request([image, { ...image, part: 'top left' }], ['B24', 'SB36']),
      [{ content }] = r.messages;
    expect(content.filter((c) => c.type === 'text').map((c) => c.text)).toEqual([
      'Page 1',
      'Page 1, enlarged: top left',
      expect.stringContaining('B24 SB36'),
    ]);
    expect(r.output_config.format.type).toBe('json_schema');
  });
  it('estimates and counts the cost', () => {
    const [low, high] = estimate([image]);
    expect(low).toBeGreaterThan(0.1);
    expect(high).toBeLessThan(1);
    expect(costOf({ input_tokens: 1e6, output_tokens: 1e6 })).toBe(24);
    expect(costOf(undefined)).toBe(0);
  });
});

describe('errors', () => {
  const api = (status, type, message = 'x', details) =>
    explain(
      SDK.APIError.generate(
        status,
        { type: 'error', error: { type, message, details } },
        undefined,
        new Headers(),
      ),
      SDK,
    );
  it.each([
    [401, 'authentication_error', /key was not accepted/],
    [402, 'billing_error', /no credit left/],
    [400, 'invalid_request_error', /did not accept the pages/],
    [403, 'permission_error', /not allowed/],
    [404, 'not_found_error', /cannot use the AI model/],
    [413, 'invalid_request_error', /too large/],
    [429, 'rate_limit_error', /Too many requests/],
    [500, 'api_error', /busy or not working/],
    [529, 'overloaded_error', /busy or not working/],
  ])('explains %i', (status, type, text) => expect(api(status, type).message).toMatch(text));
  it('explains an empty account, a limit, and an organization that blocks browsers', () => {
    expect(
      api(400, 'invalid_request_error', 'Your credit balance is too low to access the API').message,
    ).toMatch(/no credit left/);
    expect(
      api(429, 'rate_limit_error', 'x', { error_code: 'enforced_spend_limit_reached' }).message,
    ).toMatch(/reached its limit/);
    expect(
      api(401, 'authentication_error', 'CORS requests are not allowed for this Organization')
        .message,
    ).toMatch(/does not let apps like this one/);
  });
  it('explains a lost connection', () => {
    expect(explain(new SDK.APIConnectionError({}), SDK).message).toMatch(/internet connection/);
    expect(explain(new SDK.APIConnectionTimeoutError(), SDK).message).toMatch(/too long/);
    expect(explain(new SDK.AnthropicError('ended'), SDK).message).toMatch(/connection was lost/);
    expect(explain(new SDK.APIUserAbortError(), SDK).stopped).toBe(true);
  });
});

describe('the answer', () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (stop_reason, text) => {
      const usage = { input_tokens: 1000, output_tokens: 1000 },
        events = [
          {
            type: 'message_start',
            message: {
              id: 'm',
              type: 'message',
              role: 'assistant',
              model: MODEL,
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage,
            },
          },
          { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
          { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
          { type: 'content_block_stop', index: 0 },
          { type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage },
          { type: 'message_stop' },
        ];
      vi.stubGlobal('fetch', () =>
        Promise.resolve(
          new Response(
            events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''),
            { headers: { 'content-type': 'text/event-stream' } },
          ),
        ),
      );
    },
    ask = () => claudeReader.read({ key: 'test', images: [image], pages: 1, codes: [] });
  it('is returned checked, with its cost', async () => {
    const a = answer({ walls: [wall('A', 150, { page: 9 })] });
    reply('end_turn', JSON.stringify(a));
    const { plan, cost } = await ask();
    expect(cost).toBe(0.024);
    expect(plan.walls[0]).toMatchObject({ id: 'A', page: 1 });
  });
  it.each([
    ['refusal', '', /declined/],
    ['max_tokens', '{"wal', /too much for one reading/],
    ['schema_enforcement_failed', '{}', /not usable/],
    ['end_turn', '{"wal', /not usable/],
    ['end_turn', '{"walls":[]}', /not usable/],
    ['end_turn', JSON.stringify(answer()), /No room was found/],
  ])('is refused after %s, and the cost is still told', async (stop, text, message) => {
    reply(stop, text);
    await expect(ask()).rejects.toMatchObject({
      message: expect.stringMatching(message),
      cost: 0.024,
    });
  });
});
