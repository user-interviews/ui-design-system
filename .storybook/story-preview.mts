import { MINIMAL_VIEWPORTS } from 'storybook/viewport';

import type { A11yTypes } from '@storybook/addon-a11y';
import type { Result } from 'axe-core';
import type { Channel } from 'storybook/internal/channels';
import type { ViewportMap, ViewportTypes } from 'storybook/viewport';

export type AccessibilityWarning = {
  rule: string;
  help: string;
  targets: Result['nodes'][number]['target'][];
};

type StoryResult = {
  status: string;
  details?: string;
  a11yStatus?: string;
  a11yWarnings?: AccessibilityWarning[];
};
type StoryFinished = {
  status: string;
  reporters?: {
    type: string;
    status: string;
    result: { violations?: Result[]; error?: unknown };
  }[];
};

declare global {
  var storybookTestResult: StoryResult | undefined;
  var setStorybookTestViewport:
    | ((viewport: { width: number; height: number }) => Promise<void>)
    | undefined;
}

export async function prepareStorybookTest(
  context: ViewportTypes & Pick<A11yTypes, 'parameters'>,
) {
  const setViewport = globalThis.setStorybookTestViewport;
  if (!setViewport) return;

  for (const key of ['context', 'config', 'options'] as const) {
    if (context.parameters.a11y?.[key] !== undefined) {
      throw new Error(
        `Storybook tests require the default axe scan. Remove a11y.${key} from this story.`,
      );
    }
  }

  const viewport = storyViewport(context);
  if (viewport) await setViewport(viewport);
}

export function storyViewport({ globals, parameters }: ViewportTypes) {
  const viewport = globals.viewport;
  const name = typeof viewport === 'string' ? viewport : viewport?.value;
  if (!name || parameters.viewport?.disable) return undefined;

  const options: ViewportMap =
    parameters.viewport?.options ?? MINIMAL_VIEWPORTS;
  const styles = options[name]?.styles;
  if (!styles) return undefined;

  const width = Number(styles.width.replace(/px$/, ''));
  const height = Number(styles.height.replace(/px$/, ''));
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return undefined;
  }

  return typeof viewport === 'object' && viewport.isRotated
    ? { width: height, height: width }
    : { width, height };
}

export function captureStoryResult() {
  const fail = (event: string, payload?: unknown) => {
    const failure = {
      status: 'error',
      details: [globalThis.storybookTestResult?.details, event]
        .filter(Boolean)
        .join('\n'),
    };
    globalThis.storybookTestResult = failure;

    try {
      const details = JSON.stringify(payload, (_key, value) =>
        value instanceof Error
          ? { message: value.message, stack: value.stack }
          : value,
      );
      if (details) failure.details += `\n${details}`;
    } catch {
      // The event name is still available for payloads JSON cannot serialize.
    }
  };

  let channel: Channel | undefined;
  Object.defineProperty(globalThis, '__STORYBOOK_ADDONS_CHANNEL__', {
    configurable: true,
    get: () => channel,
    set: (value: Channel | undefined) => {
      if (channel === value) return;
      channel = value;
      if (!channel) return;

      for (const event of [
        'configError',
        'storyMissing',
        'storyErrored',
        'storyThrewException',
        'playFunctionThrewException',
        'unhandledErrorsWhilePlaying',
      ]) {
        channel.on(event, (payload) => fail(event, payload));
      }

      channel.on('storyFinished', ({ status, reporters }: StoryFinished) => {
        const a11yWarnings: AccessibilityWarning[] = [];
        for (const { type, status, result } of reporters ?? []) {
          if (type !== 'a11y') continue;
          if (status === 'failed') {
            fail(
              'Accessibility check failed',
              result.error ?? result.violations,
            );
          }
          if (status === 'warning') {
            for (const { id, help, nodes } of result.violations ?? []) {
              a11yWarnings.push({
                rule: id,
                help,
                targets: nodes.map(({ target }) => target),
              });
            }
          }
        }
        // Storybook can report a successful finish after a preview error.
        if (globalThis.storybookTestResult?.status !== 'error') {
          globalThis.storybookTestResult = {
            status,
            a11yStatus: reporters?.find(({ type }) => type === 'a11y')?.status,
            a11yWarnings,
          };
        }
      });
    },
  });
}
