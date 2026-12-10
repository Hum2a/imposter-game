import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores([
    'dist',
    'server/node_modules',
    'server/public/dist',
    '.wrangler',
    'scripts',
    'playwright.config.ts',
    'e2e',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    files: [
      'src/components/Aurora.tsx',
      'src/components/BlurText.tsx',
      'src/components/BounceCards.tsx',
      'src/components/ClickSpark.tsx',
      'src/components/CountUp.tsx',
      'src/components/DecryptedText.tsx',
      'src/components/FadeContent.tsx',
      'src/components/FuzzyText.tsx',
      'src/components/GlareHover.tsx',
      'src/components/GradientText.tsx',
      'src/components/GridMotion.tsx',
      'src/components/LetterGlitch.tsx',
      'src/components/Magnet.tsx',
      'src/components/Particles.tsx',
      'src/components/PixelCard.tsx',
      'src/components/ShinyText.tsx',
      'src/components/SplashCursor.tsx',
      'src/components/SplitText.tsx',
      'src/components/SpotlightCard.tsx',
      'src/components/StarBorder.tsx',
      'src/components/TextPressure.tsx',
      'src/components/TiltedCard.tsx',
      'src/components/TrueFocus.tsx',
      'src/components/ui/magic-card.tsx',
      'src/components/ui/border-beam.tsx',
      'src/components/ui/number-ticker.tsx',
    ],
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/rules-of-hooks': 'off',
      'react-hooks/exhaustive-deps': 'off',
      'react-hooks/purity': 'off',
      'react-refresh/only-export-components': 'off',
      'no-useless-assignment': 'off',
    },
  },
])
