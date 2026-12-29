import { defineConfig } from 'astro/config'

// site: your domain. canonical, hreflang, the sitemap and the link picture are built from it
export default defineConfig({
  site: 'https://example.com',
  output: 'static',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'auto' },
})
