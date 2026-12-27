import { afterEach, describe, expect, it, vi } from 'vitest';
import { resilientFetch, resilientFetchJson, ResilientFetchError } from './ResilientFetch';

describe('resilientFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns the first successful candidate without trying the rest', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await resilientFetch(['https://primary.example', 'https://backup.example']);
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('https://primary.example', expect.anything());
  });

  it('falls over to the next candidate on a network error', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await resilientFetch(['https://primary.example', 'https://backup.example']);
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://backup.example', expect.anything());
  });

  it('falls over to the next candidate on a 5xx response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await resilientFetch(['https://primary.example', 'https://backup.example']);
    expect(response.status).toBe(200);
  });

  it('returns a 4xx response directly without failing over (e.g. a deterministic "account not found")', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await resilientFetch(['https://primary.example', 'https://backup.example']);
    expect(response.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws ResilientFetchError with every attempt reason once all candidates fail', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce(new Response('', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(resilientFetch(['https://primary.example', 'https://backup.example'])).rejects.toThrow(
      ResilientFetchError
    );
  });

  it('throws immediately for an empty candidate list without calling fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(resilientFetch([])).rejects.toThrow('no candidate endpoints configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resilientFetchJson parses the first successful response as JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"result":42}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const data = await resilientFetchJson<{ result: number }>(['https://primary.example']);
    expect(data.result).toBe(42);
  });
});
