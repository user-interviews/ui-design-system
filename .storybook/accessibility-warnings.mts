import type { AccessibilityWarning } from './story-preview.mts';

const drawerScrollWarnings = {
  'scrollable-region-focusable': ['.Drawer__body'],
};

// Both calendar stories open December 1999. Axe reports separate targets for
// the dates from the adjacent months and for duplicate day numbers.
const previousMonthDays = [
  '.react-datepicker__day--028.react-datepicker__day--outside-month.react-datepicker__day--weekend',
  '.react-datepicker__day--029.react-datepicker__day--outside-month.react-datepicker__day',
  '.react-datepicker__day--030.react-datepicker__day--outside-month.react-datepicker__day',
];
const calendarDays = [
  ...previousMonthDays,
  ...Array.from(
    { length: 26 },
    (_, index) =>
      `.react-datepicker__day--${String(index + 2).padStart(3, '0')}`,
  ),
  '.react-datepicker__week[role="row"]:nth-child(5) > .react-datepicker__day--028.react-datepicker__day[role="gridcell"]',
  '.react-datepicker__week[role="row"]:nth-child(5) > .react-datepicker__day--029.react-datepicker__day[role="gridcell"]',
  '.react-datepicker__week[role="row"]:nth-child(5) > .react-datepicker__day--030.react-datepicker__day[role="gridcell"]',
  '.react-datepicker__day--031',
  '.react-datepicker__day--001.react-datepicker__day--outside-month.react-datepicker__day--weekend',
];

// Remove each exception when the target passes the scan in Chromium.
const knownWarnings = new Map<string, Record<string, string[]>>([
  [
    'components-accordion--collapsed-text',
    {
      'color-contrast': ['.AccordionToggle__collapsed-text'],
    },
  ],
  [
    'components-button--brands',
    {
      'color-contrast': [
        '.btn-brand-google.btn-sm.Button:nth-child(1) > span',
        '.btn-brand-google.Button.btn:nth-child(3) > span',
        '.btn-brand-facebook.btn-sm.Button:nth-child(6) > span',
        '.btn-brand-facebook.Button.btn:nth-child(8) > span',
        '.btn-brand-twitter.btn-sm.Button:nth-child(16) > span',
        '.btn-brand-twitter.Button.btn:nth-child(18) > span',
      ],
    },
  ],
  ['components-datetimepicker--enforced-input', { label: ['input'] }],
  [
    'components-datetimepicker--modal-portal',
    {
      'label-content-name-mismatch': [
        ...calendarDays,
        '.react-datepicker__week[role="row"]:nth-child(1) > .react-datepicker__day--001.react-datepicker__day[role="gridcell"]',
      ],
    },
  ],
  [
    'components-datetimepicker--time-selection',
    {
      'color-contrast': previousMonthDays,
      'label-content-name-mismatch': [
        ...calendarDays,
        '.react-datepicker__day--selected',
      ],
    },
  ],
  ['components-drawer--responsive-large', drawerScrollWarnings],
  ['components-drawer--responsive-medium', drawerScrollWarnings],
  ['components-drawer--responsive-small', drawerScrollWarnings],
  ['components-pill--with-link', { 'color-contrast': ['a[rel="noreferrer"]'] }],
]);

export function unexpectedAccessibilityWarnings(
  storyId: string,
  warnings: AccessibilityWarning[],
) {
  return warnings.flatMap((warning) => {
    const allowedTargets = knownWarnings.get(storyId)?.[warning.rule];
    const targets = warning.targets.filter(
      (target) =>
        target.length !== 1 ||
        !allowedTargets?.some((selector) => selector === target[0]),
    );
    return targets.length || !warning.targets.length
      ? [{ ...warning, targets }]
      : [];
  });
}
