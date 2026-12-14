import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import axe from 'axe-core';
import { MINIMAL_VIEWPORTS } from 'storybook/viewport';

import { drawerResponsiveWidths } from '../src/Drawer/drawerResponsiveWidths';
import { unexpectedAccessibilityWarnings } from './accessibility-warnings.mts';
import { captureStoryResult } from './story-preview.mts';

import type { AccessibilityWarning } from './story-preview.mts';
import type { Page, ViewportSize } from '@playwright/test';

type StoryEntry = {
  id: string;
  type: string;
  tags?: string[];
};

const defaultViewport = {
  height: 720,
  width: Number.parseInt(MINIMAL_VIEWPORTS.desktop.styles.width, 10),
};
const drawerSizes = { small: 'sm', medium: 'md', large: 'lg' } as const;

const { entries } = JSON.parse(
  readFileSync('storybook-static/index.json', 'utf8'),
) as { entries: Record<string, StoryEntry> };
const stories = Object.values(entries).filter(
  ({ type, tags }) => type === 'story' && tags?.includes('test'),
);
if (!stories.length) {
  throw new Error('Storybook index contains no stories tagged "test"');
}

test.use({ viewport: defaultViewport });

test('reports a browser startup error before Storybook initializes', async ({
  page,
}) => {
  await page.route('**/iframe.html?*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<script>throw new Error("Preview bootstrap failed")</script>',
    }),
  );

  await expect(visitStory(page, 'uninitialized')).rejects.toThrow(
    'Preview bootstrap failed',
  );
});

for (const boundary of ['below', 'above']) {
  test(`renders the small Drawer ${boundary} breakpoint story without the viewport bridge`, async ({
    page,
  }) => {
    await page.addInitScript(captureStoryResult);

    const { status, details } = await visitStory(
      page,
      `interaction-tests-drawer--small-${boundary}-breakpoint`,
    );

    expect(status, details).toBe('success');
    await expect(page.locator('.Drawer--visible')).toHaveCSS(
      'width',
      `${drawerResponsiveWidths.sm}px`,
    );
  });
}

for (const { id } of stories) {
  test(id, async ({ page }) => {
    await page.exposeFunction(
      'setStorybookTestViewport',
      (viewport: ViewportSize) => page.setViewportSize(viewport),
    );
    await page.addInitScript(captureStoryResult);

    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const {
      status,
      details,
      a11yStatus,
      a11yWarnings = [],
    } = await visitStory(page, id);
    expect(status, [details, ...errors].filter(Boolean).join('\n')).toBe(
      'success',
    );
    if (a11yStatus === 'warning' && a11yWarnings.length) {
      console.warn(
        [
          `Accessibility warnings for ${id}`,
          ...formatAccessibilityWarnings(a11yWarnings),
        ].join('\n'),
      );
      expect(
        formatAccessibilityWarnings(
          unexpectedAccessibilityWarnings(id, a11yWarnings),
        ),
        `Unexpected Storybook accessibility warnings for ${id}`,
      ).toEqual([]);
    } else {
      expect(
        a11yStatus,
        `Expected a passing Storybook accessibility report for ${id}`,
      ).toBe('passed');
    }

    if (id === 'components-tooltip--default') await checkTooltip(page);

    const size = /^components-drawer--responsive-(small|medium|large)$/.exec(
      id,
    )?.[1] as keyof typeof drawerSizes | undefined;
    if (size)
      await checkDrawer(page, drawerResponsiveWidths[drawerSizes[size]]);

    expect(errors).toEqual([]);
  });
}

function formatAccessibilityWarnings(warnings: AccessibilityWarning[]) {
  return warnings.map(
    ({ rule, help, targets }) =>
      `${rule}: ${help} (${targets.map((target) => target.join(' ')).join(', ')})`,
  );
}

async function visitStory(page: Page, id: string) {
  const pageError = page
    .waitForEvent('pageerror', { timeout: 0 })
    .then((error) => {
      throw error;
    });

  const story = async () => {
    const response = await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    expect(response?.ok()).toBe(true);
    const result = await page.waitForFunction(
      () => globalThis.storybookTestResult,
    );
    return (await result.jsonValue())!;
  };

  return Promise.race([pageError, story()]);
}

async function checkTooltip(page: Page) {
  await page.addScriptTag({ content: axe.source });
  const trigger = page.locator('#storybook-root .Tooltip__icon');
  for (const viewport of [
    MINIMAL_VIEWPORTS.desktop,
    MINIMAL_VIEWPORTS.tablet,
    MINIMAL_VIEWPORTS.mobile1,
  ]) {
    const width = Number.parseInt(viewport.styles.width);
    await page.setViewportSize({ ...defaultViewport, width });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.locator('#storybook-root .Popper').waitFor();
    const violations = await page.evaluate(async () => {
      // Full-page scans belong to consuming apps; target this control's rules.
      const result = await window.axe.run('#storybook-root', {
        runOnly: ['aria-hidden-focus', 'aria-command-name'],
      });
      return result.violations;
    });
    expect(violations).toEqual([]);
    await page.keyboard.press('Escape');
    await page
      .locator('#storybook-root .Popper')
      .waitFor({ state: 'detached' });
    await page.keyboard.press('Space');
    await page.locator('#storybook-root .Popper').waitFor();
    await page.keyboard.press('Tab');
    await page
      .locator('#storybook-root .Popper')
      .waitFor({ state: 'detached' });
  }
}

async function checkDrawer(page: Page, requestedWidth: number) {
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  const drawer = page.locator('.Drawer--visible');
  const body = drawer.locator('.Drawer__body');

  for (const width of [
    375,
    requestedWidth - 1,
    requestedWidth,
    requestedWidth + 1,
    1280,
  ]) {
    await page.setViewportSize({ width, height: defaultViewport.height });
    await expect
      .poll(() =>
        drawer.evaluate((element) => element.getBoundingClientRect().width),
      )
      .toBe(Math.min(width, requestedWidth));
    await body.evaluate((element) => {
      element.scrollTop = 0;
    });
    await body.hover();
    await page.mouse.wheel(0, 600);
    await page.waitForFunction(
      () =>
        (document.querySelector('.Drawer--visible .Drawer__body')?.scrollTop ??
          0) > 0,
    );
    const scroll = await body.evaluate((element) => ({
      top: element.scrollTop,
      height: element.clientHeight,
      contentHeight: element.scrollHeight,
    }));
    expect(scroll.contentHeight).toBeGreaterThan(scroll.height);
    expect(scroll.top).toBeGreaterThan(0);
    const send = drawer.getByRole('button', { name: 'Send', exact: true });
    const bounds = await send.boundingBox();
    if (!bounds) throw new Error('Send button has no bounding box');
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(
      defaultViewport.height,
    );
    await send.click();
  }

  await drawer.getByRole('button', { name: 'Cancel', exact: true }).click();
  await drawer.waitFor({ state: 'detached' });
}
