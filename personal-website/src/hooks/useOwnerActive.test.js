import { act, renderHook } from '@testing-library/react';
import useOwnerActive, { CHECK_EVERY_MS } from './useOwnerActive';
import { fetchOwnerActive } from '../api/chatClient';

jest.mock('../api/chatClient', () => ({ fetchOwnerActive: jest.fn() }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('follows Noah starting and finishing a session', async () => {
  fetchOwnerActive.mockResolvedValueOnce(true).mockResolvedValue(false);
  const { result } = renderHook(() => useOwnerActive());
  expect(result.current).toBe(false);

  await act(async () => {});
  expect(result.current).toBe(true);

  await act(async () => {
    jest.advanceTimersByTime(CHECK_EVERY_MS);
  });
  expect(result.current).toBe(false);
});
