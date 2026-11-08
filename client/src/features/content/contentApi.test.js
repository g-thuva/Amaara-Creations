import { beforeEach, expect, it, vi } from 'vitest';
import api from '@/shared/api/httpClient.js';
import { contentApi } from './contentApi.js';

vi.mock('@/shared/api/httpClient.js', () => ({ default: { get: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());

it('uses optional reads and normalizes an absent CMS page to null', async () => {
  api.get.mockResolvedValue({ status: 204, data: '' });
  expect(await contentApi.page('home')).toBeNull();
  expect(api.get).toHaveBeenCalledWith('/content/pages/home', { signal: undefined, params: { optional: true } });
});

it('preserves published content and compatibility with an older API', async () => {
  api.get.mockResolvedValueOnce({ status: 200, data: { slug: 'home', sections: [] } });
  expect(await contentApi.page('home')).toEqual({ slug: 'home', sections: [] });
  api.get.mockRejectedValueOnce({ response: { status: 404 } });
  expect(await contentApi.page('home')).toBeNull();
});

it('surfaces infrastructure failures instead of treating them as missing content', async () => {
  const failure = { response: { status: 503 } };
  api.get.mockRejectedValue(failure);
  await expect(contentApi.page('home')).rejects.toBe(failure);
});
