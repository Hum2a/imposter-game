import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores([
    'dist',
    'test-results',
    'playwright-report',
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
    // What may be fetched, and how. docs/SPEED.md
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@supabase/supabase-js', message: 'Use getSupabase() from src/lib/supabase-client.ts, which fetches it when needed.', allowTypeImports: true },
            { name: '@discord/embedded-app-sdk', message: 'Fetch it with import(), and only in Discord.', allowTypeImports: true },
            { name: 'framer-motion', message: "Use 'motion/react', or two copies ship." },
            { name: 'web-vitals', message: 'Fetch it with import() in src/lib/page-speed.ts.', allowTypeImports: true },
          ],
          patterns: [
            { group: ['@radix-ui/*'], message: "Use 'radix-ui', or two copies ship." },
            { group: ['lodash', 'lodash/*', 'lodash-es'], message: 'Plain JavaScript does this now.' },
            { group: ['lucide-react/*'], message: "Name the icons you use: import { Crown } from 'lucide-react'." },
          ],
        },
      ],
    },
  },
  { files: ['src/lib/supabase-open.ts'], rules: { '@typescript-eslint/no-restricted-imports': 'off' } },
  {
    // Colours and layers have names in src/index.css, so every theme can change them. See docs/ART_DIRECTION.md.
    files: ['src/**/*.tsx'],
    ignores: [
      // Drawings: the same in every theme, like a photograph.
      'src/components/SuspectAvatar.tsx',
      'src/components/RuleWheel.tsx',
      'src/components/InviteQr.tsx',
      // Canvas sparks cannot read a token.
      'src/components/fun/GameAtmosphere.tsx',
      // Copied components, with their own defaults.
      'src/components/{ClickSpark,FuzzyText,SpotlightCard,StarBorder}.tsx',
      'src/components/ui/border-beam.tsx',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['Literal[value', 'TemplateElement[value.raw'].flatMap((node) => [
          { selector: `${node}=/(^|[^\\w&])#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\\b/i]`, message: 'Use a colour name from src/index.css, not a hex value.' },
          { selector: `${node}=/-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}\\b/]`, message: 'Use a colour name such as text-good, text-warn or text-stamp.' },
          { selector: `${node}=/(^|\\s)-?z-(\\d|\\[)/]`, message: 'Use z-raised, z-lifted, z-bar, z-dialog or z-cover.' },
        ]),
      ],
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
