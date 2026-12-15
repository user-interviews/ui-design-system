import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

import { unexpectedAccessibilityWarnings } from './accessibility-warnings.mts';
import {
  captureStoryResult,
  prepareStorybookTest,
  storyViewport,
} from './story-preview.mts';

import type { AccessibilityWarning } from './story-preview.mts';

function startPreview() {
  const channel = new EventEmitter();
  const preview = {} as typeof globalThis & {
    __STORYBOOK_ADDONS_CHANNEL__: EventEmitter;
  };
  runInNewContext(`(${captureStoryResult.toString()})()`, preview);
  preview.__STORYBOOK_ADDONS_CHANNEL__ = channel;
  return { channel, preview };
}

test('a story uses the dimensions and rotation of its configured viewport', () => {
  const parameters = {
    viewport: {
      options: {
        custom: { name: 'Custom', styles: { width: '460px', height: '819px' } },
      },
    },
  };

  assert.deepEqual(
    storyViewport({ globals: { viewport: 'custom' }, parameters }),
    { width: 460, height: 819 },
  );
  assert.deepEqual(
    storyViewport({
      globals: { viewport: { value: 'custom', isRotated: true } },
      parameters,
    }),
    { width: 819, height: 460 },
  );
  assert.equal(storyViewport({ globals: {}, parameters }), undefined);
});

test('a story cannot narrow the axe scan in Playwright', async (t) => {
  const overrides = {
    context: '#unrelated-element',
    config: { rules: [{ id: 'label', enabled: false }] },
    options: { runOnly: ['html-has-lang'] },
  };
  await prepareStorybookTest({ globals: {}, parameters: { a11y: overrides } });

  globalThis.setStorybookTestViewport = t.mock.fn(async () => {});
  t.after(() => {
    globalThis.setStorybookTestViewport = undefined;
  });
  for (const [key, value] of Object.entries(overrides)) {
    await assert.rejects(
      prepareStorybookTest({
        globals: {},
        parameters: { a11y: { [key]: value } },
      }),
      {
        message: `Storybook tests require the default axe scan. Remove a11y.${key} from this story.`,
      },
    );
  }
});

test('a render exception takes precedence over a successful completion', () => {
  const { channel, preview } = startPreview();
  channel.emit('storyThrewException', { message: 'Failed to render' });
  channel.emit('storyFinished', { status: 'success' });
  assert.equal(preview.storybookTestResult?.status, 'error');
  assert.match(preview.storybookTestResult?.details ?? '', /Failed to render/);
});

test('a preview startup error fails without a completion event', () => {
  const { channel, preview } = startPreview();
  const error = runInNewContext(
    'new Error("Preview beforeAll failed")',
    preview,
  );
  channel.emit('configError', error);
  assert.equal(preview.storybookTestResult?.status, 'error');
  assert.match(preview.storybookTestResult?.details ?? '', /configError/);
  assert.match(
    preview.storybookTestResult?.details ?? '',
    /Preview beforeAll failed/,
  );
});

test('a preview startup error keeps the event name when its payload cannot be serialized', () => {
  const circular = { self: {} };
  circular.self = circular;

  for (const payload of [circular, BigInt(1)]) {
    const { channel, preview } = startPreview();
    channel.emit('configError', payload);
    assert.equal(preview.storybookTestResult?.status, 'error');
    assert.equal(preview.storybookTestResult?.details, 'configError');
  }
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

test('an accessibility warning carries violation details without failing', () => {
  const { channel, preview } = startPreview();
  channel.emit('storyFinished', {
    status: 'success',
    reporters: [
      {
        type: 'a11y',
        status: 'warning',
        result: {
          violations: [
            {
              id: 'button-name',
              help: 'Buttons must have discernible text',
              nodes: [{ target: ['#trailing-icon'] }],
            },
          ],
        },
      },
    ],
  });
  assert.equal(preview.storybookTestResult?.status, 'success');
  assert.deepEqual(structuredClone(preview.storybookTestResult?.a11yWarnings), [
    {
      rule: 'button-name',
      help: 'Buttons must have discernible text',
      targets: [['#trailing-icon']],
    },
  ]);
});

test('a warning exception only matches its story, rule and target', () => {
  const story = 'components-button--brands';
  const target = '.btn-brand-google.btn-sm.Button:nth-child(1) > span';
  const known: AccessibilityWarning = {
    rule: 'color-contrast',
    help: 'Contrast',
    targets: [[target]],
  };
  const unknownRule: AccessibilityWarning = {
    rule: 'button-name',
    help: 'Name',
    targets: [[target]],
  };
  const unknownTarget: AccessibilityWarning = {
    ...known,
    targets: [['#new-brand']],
  };

  assert.deepEqual(unexpectedAccessibilityWarnings(story, [known]), []);
  assert.deepEqual(
    unexpectedAccessibilityWarnings('components-button--default', [known]),
    [known],
  );
  assert.deepEqual(
    unexpectedAccessibilityWarnings(story, [
      { ...known, targets: [...known.targets, ...unknownTarget.targets] },
      unknownRule,
    ]),
    [unknownTarget, unknownRule],
  );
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
