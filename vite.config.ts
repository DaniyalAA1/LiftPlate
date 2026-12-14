/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * On the laptop, answers /api/clark, /api/estimate-food, and /api/brand-foods with the same code Vercel runs,
 * so Clark and "Describe it" work with `npm run dev`. The keys come from .env.local and stay in this server, not the browser.
 */
function clarkOnLaptop(): Plugin {
  return {
    name: 'clark-on-laptop',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      const keys = { groq: env.GROQ_API_KEY?.trim(), gemini: env.GEMINI_API_KEY?.trim() }
      const usdaKey = env.USDA_API_KEY?.trim()
      // Each address runs its server function's module and export, as Vercel would.
      const routes: [string, string, string, unknown][] = [
        ['/api/clark', '/src/clark/clarkServer.ts', 'answerClark', keys],
        ['/api/estimate-food', '/src/tracker/foodEstimateServer.ts', 'answerEstimate', keys],
        ['/api/brand-foods', '/src/foods/brandFoodsServer.ts', 'answerBrandSearch', usdaKey],
      ]
      for (const [path, modulePath, exportName, secrets] of routes) {
        server.middlewares.use(path, (request, response) => {
          const chunks: Buffer[] = []
          request.on('data', (chunk: Buffer) => chunks.push(chunk))
          request.on('end', async () => {
            const module = await server.ssrLoadModule(modulePath)
            let body: unknown = null
            try {
              body = JSON.parse(Buffer.concat(chunks).toString())
            } catch {
              // The server function turns an unreadable body into a 400 answer.
            }
            const reply = await module[exportName](body, secrets)
            response.statusCode = reply.status
            response.setHeader('content-type', 'application/json')
            response.end(JSON.stringify(reply.body))
          })
        })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    clarkOnLaptop(),
    // Makes the app installable, and saves it on the phone so it opens with a weak signal.
    VitePWA({
      registerType: 'autoUpdate',
      // src/install/useAppUpdate.ts registers it, so the app can say when an update is ready.
      injectRegister: false,
      manifest: {
        name: 'LiftPlate',
        short_name: 'LiftPlate',
        description: 'What to get at UIUC dining halls, picked for your own goals.',
        start_url: '/',
        display: 'standalone',
        background_color: '#fff6e5',
        theme_color: '#fff6e5',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/^\/api\//],
        // The last menu seen stays available when there is no signal. This address is the
        // hosted menu store named in src/MenuScreen.tsx.
        runtimeCaching: [
          {
            // The food database. Its address changes whenever its contents do.
            urlPattern: /\/assets\/\w+Foods-[\w-]+\.json$/,
            handler: 'CacheFirst',
            options: { cacheName: 'foods', expiration: { maxEntries: 4 } },
          },
          {
            urlPattern: /^https:\/\/zqpejy4xfs0kjpky\.public\.blob\.vercel-storage\.com\/.*\.json$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'menus',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 8 },
            },
          },
        ],
      },
    }),
  ],
  // Tests never reach the real accounts service, even with its settings on this computer.
  test: {
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    // Screen tests that walk through many taps need longer when every test runs at once.
    testTimeout: 15_000,
  },
})
