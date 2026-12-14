import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pointBudget } from '../assets/js/lib/pointBudget.js';

test('phone width', () => assert.equal(pointBudget({ width: 375, reducedMotion: false }), 9000));
test('low memory desktop', () => assert.equal(pointBudget({ width: 1920, deviceMemory: 4, reducedMotion: false }), 14000));
test('strong desktop', () => assert.equal(pointBudget({ width: 1920, deviceMemory: 8, reducedMotion: false }), 26000));
test('unknown memory counts as strong', () => assert.equal(pointBudget({ width: 1920, reducedMotion: false }), 26000));
test('reduced motion halves', () => assert.equal(pointBudget({ width: 1920, deviceMemory: 8, reducedMotion: true }), 13000));
