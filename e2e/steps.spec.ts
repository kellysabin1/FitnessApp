// Daily steps from Apple Health when the iPhone and a ring both count (no browser needed).
import { expect, test } from '@playwright/test';

import { bestStepTotal } from '../src/health/steps';

const s = (quantity: number, bundleIdentifier: string) => ({
  quantity,
  sourceRevision: { source: { bundleIdentifier, name: bundleIdentifier } },
});

test('uses the ring’s count when it saw more than the phone (phone left on a desk)', () => {
  const samples = [s(1200, 'com.apple.health.phone'), s(800, 'com.apple.health.phone'), s(5000, 'com.ringconn'), s(4100, 'com.ringconn')];
  // Apple's merged total preferred the phone: 2,000
  expect(bestStepTotal(samples, 2000)).toBe(9100);
});

test('never adds the two devices together', () => {
  expect(bestStepTotal([s(6000, 'phone'), s(6200, 'ring')], 6100)).toBe(6200);
});

test('keeps Apple’s merged total when it is higher (e.g. ran with the phone, ring off for part of it)', () => {
  expect(bestStepTotal([s(3000, 'phone'), s(4000, 'ring')], 5500)).toBe(5500);
});

test('no steps → nothing', () => {
  expect(bestStepTotal([], undefined)).toBeUndefined();
  expect(bestStepTotal([], 0)).toBeUndefined();
});
