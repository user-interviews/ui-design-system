import type { Channel } from 'storybook/internal/channels';

type StoryResult = { status: string; details?: string; a11yStatus?: string };
type StoryFinished = {
  status: string;
  reporters?: {
    type: string;
    status: string;
    result: { violations?: unknown; error?: unknown };
  }[];
};

declare global {
  var storybookTestResult: StoryResult | undefined;
}

export function captureStoryResult() {
  const fail = (event: string, payload?: unknown) => {
    const details = JSON.stringify(payload, (_key, value) =>
      value instanceof Error
        ? { message: value.message, stack: value.stack }
        : value,
    );
    globalThis.storybookTestResult = {
      status: 'error',
      details: [globalThis.storybookTestResult?.details, event, details]
        .filter(Boolean)
        .join('\n'),
    };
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
        'storyMissing',
        'storyErrored',
        'storyThrewException',
        'playFunctionThrewException',
        'unhandledErrorsWhilePlaying',
      ]) {
        channel.on(event, (payload) => fail(event, payload));
      }

      channel.on('storyFinished', ({ status, reporters }: StoryFinished) => {
        for (const { type, status, result } of reporters ?? []) {
          if (type === 'a11y' && status === 'failed') {
            fail(
              'Accessibility check failed',
              result.error ?? result.violations,
            );
          }
        }
        // Storybook can report a successful finish after a preview error.
        if (globalThis.storybookTestResult?.status !== 'error') {
          globalThis.storybookTestResult = {
            status,
            a11yStatus: reporters?.find(({ type }) => type === 'a11y')?.status,
          };
        }
      });
    },
  });
}
