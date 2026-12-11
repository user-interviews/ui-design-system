import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

import { captureStoryResult } from './story-preview.mts';

function startPreview() {
  const channel = new EventEmitter();
  const preview = {} as typeof globalThis & {
    __STORYBOOK_ADDONS_CHANNEL__: EventEmitter;
  };
  runInNewContext(`(${captureStoryResult.toString()})()`, preview);
  preview.__STORYBOOK_ADDONS_CHANNEL__ = channel;
  return { channel, preview };
}

test('a render exception takes precedence over a successful completion', () => {
  const { channel, preview } = startPreview();
  channel.emit('storyThrewException', { message: 'Failed to render' });
  channel.emit('storyFinished', { status: 'success' });
  assert.equal(preview.storybookTestResult?.status, 'error');
  assert.match(preview.storybookTestResult?.details ?? '', /Failed to render/);
});

test('a story can complete with a passing accessibility report', () => {
  const { channel, preview } = startPreview();
  channel.emit('storyFinished', {
    status: 'success',
    reporters: [{ type: 'a11y', status: 'passed' }],
  });
  assert.equal(preview.storybookTestResult?.status, 'success');
  assert.equal(preview.storybookTestResult?.a11yStatus, 'passed');
});

test('a missing story fails without a completion event', () => {
  const { channel, preview } = startPreview();
  channel.emit('storyMissing');
  assert.equal(preview.storybookTestResult?.status, 'error');
  assert.match(preview.storybookTestResult?.details ?? '', /storyMissing/);
});

test('a failed accessibility report includes the violation details', () => {
  const { channel, preview } = startPreview();
  channel.emit('storyFinished', {
    status: 'error',
    reporters: [
      {
        type: 'a11y',
        status: 'failed',
        result: { violations: [{ id: 'image-alt' }] },
      },
    ],
  });
  assert.equal(preview.storybookTestResult?.status, 'error');
  assert.match(preview.storybookTestResult?.details ?? '', /image-alt/);
});
