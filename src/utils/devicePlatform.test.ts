import { describe, expect, it } from 'vitest';
import { isIosDevice } from './devicePlatform';

describe('isIosDevice', () => {
  it('detects iPhone browsers', () => {
    expect(isIosDevice({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5
    })).toBe(true);
  });

  it('detects iPads using desktop-style user agents', () => {
    expect(isIosDevice({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
      platform: 'MacIntel',
      maxTouchPoints: 5
    })).toBe(true);
  });

  it('does not classify a desktop Mac as iOS', () => {
    expect(isIosDevice({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
      platform: 'MacIntel',
      maxTouchPoints: 0
    })).toBe(false);
  });
});
