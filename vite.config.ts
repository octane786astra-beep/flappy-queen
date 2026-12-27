import { defineConfig } from 'vite'

// Link previews need a full address. Vercel provides the domain while it builds.
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL
const site = domain ? `https://${domain}` : ''

export default defineConfig({
  build: { target: 'es2022', assetsInlineLimit: 0 },
  plugins: [{ name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE%', site) }],
})
