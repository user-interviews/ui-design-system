import colors from '../src/Styles/colors/palette';
import { prepareStorybookTest } from './story-preview.mts';

import '../scss/global.scss';
import 'bootstrap/dist/css/bootstrap.min.css';

const preview = {
  // Storybook awaits project loaders before component and story loaders.
  loaders: [prepareStorybookTest],

  parameters: {
    backgrounds: {
      options: {
        '--ux-white': {
          name: '--ux-white',
          value: colors.UX_WHITE,
        },

        '--ux-cream': {
          name: '--ux-cream',
          value: colors.UX_CREAM,
        },

        '--ux-emerald-600': {
          name: '--ux-emerald-600',
          value: colors.UX_EMERALD_600,
        },

        '--ux-neutral-800': {
          name: '--ux-neutral-800',
          value: colors.UX_NEUTRAL_800,
        },
      },
    },
  },

  initialGlobals: {
    backgrounds: {
      value: '--ux-white',
    },
  },

  tags: ['autodocs'],
};

export default preview;
