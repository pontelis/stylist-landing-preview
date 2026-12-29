// The site map: every address and its versions in other languages
import type { APIRoute } from 'astro'
import { LANGS } from '../lib/canvas/i18n'
import { url } from '../lib/canvas/addr'
import { ADDRS } from '../lib/addrs'

export const GET: APIRoute = ({ site }) => {
  const full = (p: string) => new URL(p, site).href
  const alt = (work: number) => [...LANGS.map(l => [l, l] as const), ['x-default', 'en'] as const]
    .map(([name, l]) => `<xhtml:link rel="alternate" hreflang="${name}" href="${full(url(l, work))}"/>`).join('')
  const rows = ADDRS.map(a => `<url><loc>${full(url(a.lang, a.work))}</loc>${alt(a.work)}</url>`).join('\n')
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rows}
</urlset>
`, { headers: { 'Content-Type': 'application/xml' } })
}
