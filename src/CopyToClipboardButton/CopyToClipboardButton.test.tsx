import React from 'react';

import { render, screen } from '@testing-library/react';

import CopyToClipboardButton from './CopyToClipboardButton';

describe('<CopyToClipboardButton />', () => {
  it.each([undefined, '   ', 'ABC123'])(
    'keeps the default accessible name with displayText %p',
    (displayText) => {
      render(
        <CopyToClipboardButton
          copyText="ABC123"
          displayText={displayText}
          trackingEvent="copy-text"
        />,
      );

      expect(
        screen.getByRole('button', { name: 'Copy to clipboard' }),
      ).toBeInTheDocument();
    },
  );

  it('accepts an explicit accessible name', () => {
    const { rerender } = render(
      <CopyToClipboardButton
        aria-label="Click to copy"
        displayText="Click to copy"
        trackingEvent="copy-text"
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Click to copy' }),
    ).toBeInTheDocument();

    rerender(
      <CopyToClipboardButton aria-label="   " trackingEvent="copy-text" />,
    );
    expect(
      screen.getByRole('button', { name: 'Copy to clipboard' }),
    ).toBeInTheDocument();
  });
});
