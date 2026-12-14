import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import axe from 'axe-core';
import { MINIMAL_VIEWPORTS } from 'storybook/viewport';

import {
  drawerBreakpointViewports,
  drawerResponsiveWidths,
} from '../src/Drawer/drawerResponsiveWidths';
import { captureStoryResult } from './story-preview.mts';

import type { Page } from '@playwright/test';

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

for (const { id, type, tags } of Object.values(entries)) {
  if (type !== 'story' || !tags?.includes('test')) continue;

  test(id, async ({ page }) => {
    await page.setViewportSize(storyViewport(id));
    await page.addInitScript(captureStoryResult);

    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    expect(response?.ok()).toBe(true);
    const result = await page.waitForFunction(
      () => globalThis.storybookTestResult,
    );
    const { status, details, a11yStatus, a11yWarnings } =
      (await result.jsonValue())!;
    if (a11yWarnings?.length) {
      console.warn(
        `Accessibility warnings for ${id}\n${a11yWarnings.join('\n')}`,
      );
    }
    expect(status, [details, ...errors].filter(Boolean).join('\n')).toBe(
      'success',
    );
    expect(errors).toEqual([]);

    if (id === 'components-heading--default') {
      expect(
        a11yStatus,
        'Expected a passing Storybook accessibility report',
      ).toBe('passed');
    }

    if (id === 'components-tooltip--default') await checkTooltip(page);

    const size = /^components-drawer--responsive-(small|medium|large)$/.exec(
      id,
    )?.[1] as keyof typeof drawerSizes | undefined;
    if (size)
      await checkDrawer(page, drawerResponsiveWidths[drawerSizes[size]]);
  });
}

function storyViewport(id: string) {
  const breakpoint =
    /^interaction-tests-drawer--(small|medium|large)-(below|above)-breakpoint$/.exec(
      id,
    );
  if (!breakpoint) return defaultViewport;

  const [, size, boundary] = breakpoint;
  const { styles } =
    drawerBreakpointViewports[
      `drawer-${drawerSizes[size as keyof typeof drawerSizes]}-${boundary}`
    ];
  return {
    height: Number.parseInt(styles.height, 10),
    width: Number.parseInt(styles.width, 10),
  };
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
