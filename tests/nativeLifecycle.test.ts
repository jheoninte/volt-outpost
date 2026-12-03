import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeNativeActivity } from '../src/core/nativeLifecycle';

test('native boot reads inactive state even when its transition happened before subscription', async () => {
  const states: boolean[] = [];
  await observeNativeActivity({
    async addListener() {}, async getState() { return { isActive: false }; },
  }, active => states.push(active));
  assert.deepEqual(states, [false]);
});

test('native initial state cannot override an interruption while the bridge reply is pending', async () => {
  let notify!: (state: { isActive: boolean }) => void;
  let reply!: (state: { isActive: boolean }) => void;
  const states: boolean[] = [];
  const observing = observeNativeActivity({
    async addListener(_event, listener) { notify = listener; },
    getState() { return new Promise(resolve => { reply = resolve; }); },
  }, active => states.push(active));
  await Promise.resolve();
  notify({ isActive: false }); reply({ isActive: true });
  await observing;
  notify({ isActive: true });
  assert.deepEqual(states, [false, true]);
});

test('native lifecycle still delivers events if the initial state query fails', async () => {
  let notify!: (state: { isActive: boolean }) => void;
  const states: boolean[] = [];
  await observeNativeActivity({
    async addListener(_event, listener) { notify = listener; },
    async getState() { throw Error('bridge unavailable'); },
  }, active => states.push(active));
  notify({ isActive: false }); notify({ isActive: true });
  assert.deepEqual(states, [false, true]);
});

test('native state query survives listener failure and complete bridge failure is nonfatal', async () => {
  const states: boolean[] = [];
  const app = {
    async addListener() { throw Error('unavailable'); },
    async getState() { return { isActive: false }; },
  };
  await observeNativeActivity(app, active => states.push(active));
  assert.deepEqual(states, [false]);
  await observeNativeActivity({ ...app, async getState() { throw Error('unavailable'); } }, () => assert.fail());
});
