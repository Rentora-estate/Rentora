/// <reference types="jest" />

import { authFailureBelongsToSession } from './auth-session';

describe('authFailureBelongsToSession', () => {
  it('ignores a late anonymous 401 after a new session is established', () => {
    expect(authFailureBelongsToSession(undefined, 'new-token')).toBe(false);
  });

  it('ignores a late 401 from an older token', () => {
    expect(
      authFailureBelongsToSession('Bearer old-token', 'new-token'),
    ).toBe(false);
  });

  it('accepts an auth failure only for the currently stored token', () => {
    expect(
      authFailureBelongsToSession('Bearer current-token', 'current-token'),
    ).toBe(true);
  });
});
