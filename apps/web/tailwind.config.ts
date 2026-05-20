import type { Config } from 'tailwindcss';
import { kidpenUiPreset } from '@kidpen/ui/tailwind';

const config: Config = {
  presets: [kidpenUiPreset],
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
};

export default config;