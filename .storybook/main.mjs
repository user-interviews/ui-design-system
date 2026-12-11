import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const config = {
  addons: [
    {
      name: '@storybook/addon-docs',
      options: {
        jsxOptions: {
          babelrc: true,
          configFile: true,
        },
      },
    },
    '@storybook/addon-a11y',
    '@storybook/addon-links',
    '@storybook/addon-mcp',
    '@storybook/addon-webpack5-compiler-babel',
    {
      name: '@storybook/addon-styling-webpack',

      options: {
        rules: [
          {
            test: /\.css$/,
            sideEffects: true,
            use: [
              require.resolve('style-loader'),
              {
                loader: require.resolve('css-loader'),
                options: {},
              },
            ],
          },
        ],
      },
    },
  ],
  docs: {
    defaultName: 'Docs',
  },
  features: {
    componentsManifest: true,
  },
  stories: [
    '../src/**/*.stories.@(js|jsx|ts|tsx)',
    '../stories/**/*.stories.@(js|jsx|ts|tsx)',
  ],
  storySorts: [
    { method: 'alphabetical', order: ['Foundations', 'Components'] },
  ],
  framework: {
    name: '@storybook/react-webpack5',
    options: { fastRefresh: true },
  },
  typescript: {
    check: true,
    checkOptions: {
      typescript: {
        configFile: '.storybook/tsconfig.json',
      },
    },
  },
};

export default config;
