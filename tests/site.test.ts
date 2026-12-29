// The build for your own domain (site in astro.config.mjs). Reads dist, so run npm run build first.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {registerHooks} from 'node:module'
import {fileURLToPath} from 'node:url'
import config from '../astro.config.mjs'
registerHooks({resolve:(id,ctx,next)=>next(/^\.\/[\w-]+$/.test(id)?id+'.ts':id,ctx)})
const {PAGES}=await import('../src/lib/canvas/addr.ts'),{WORKS}=await import('../src/lib/canvas/works.ts')
const root=fileURLToPath(new URL('../dist/',import.meta.url)),HOST=new URL(config.site!).origin,skip=!existsSync(root)
const slugs=['',...WORKS.flatMap(w=>PAGES[w.id]?[PAGES[w.id].slug+'/']:[])]
const pages=['/','/ru/','/ja/'].flatMap(l=>slugs.map(s=>l+s))
const read=(p:string)=>readFileSync(join(root,p),'utf8')
const file=(p:string)=>existsSync(join(root,p,p.endsWith('/')?'index.html':''))

test('every page has its own real address, versions in three languages and a picture for the link',{skip},()=>{
  for(const p of pages){
    const html=read(p+'index.html')
    assert.ok(html.includes(`<link rel="canonical" href="${HOST}${p}">`),p)
    const own=(u='')=>u.startsWith(HOST+'/')&&file(u.slice(HOST.length)),langs=[...html.matchAll(/<link rel="alternate" hreflang="(?:ru|en|ja|x-default)" href="([^"]+)"/g)].map(m=>m[1])
    assert.equal(langs.length,4,p)
    for(const u of langs)assert.ok(own(u),u)
    const og=html.match(/property="og:image" content="([^"]+)"/)?.[1]
    assert.ok(own(og),p+' '+og)
  }
})
test('internal links, scripts, styles and photos are in place',{skip},()=>{
  for(const p of [...pages.map(p=>p+'index.html'),'404.html'])
    for(const [,u] of read(p).matchAll(/(?:href|src)="(\/[^"#?]*)/g))assert.ok(file(u),`${p}: ${u}`)
})
test('the site map has every address',{skip},()=>{
  const loc=[...read('sitemap.xml').matchAll(/<loc>([^<]+)/g)].map(m=>m[1])
  assert.deepEqual(loc.sort(),pages.map(p=>HOST+p).sort())
  assert.ok(read('robots.txt').includes(HOST+'/sitemap.xml'))
})
test('the rule that makes Safari 27 report the scroll every frame has survived the minification of the styles',{skip},()=>{
  const css=readdirSync(join(root,'_astro')).filter(f=>f.endsWith('.css')).map(f=>read('_astro/'+f)).join('')+read('index.html')
  // the build could fold the properties into one animation: Safari drops such a line with scroll(), and the rail would jump again
  assert.match(css,/#c\{[^}]*animation-timeline:scroll\(root\)/)
  assert.match(css,/@keyframes every-frame/)
})
test('every file from the list of placeholders is in place: your own photo goes under the same name',{skip},()=>{
  const sizes=JSON.parse(readFileSync(new URL('../scripts/placeholders/sizes.json',import.meta.url),'utf8')) as Record<string,Record<string,string>>
  for(const [dir,by] of Object.entries(sizes))for(const names of Object.values(by))for(const n of names.split(' '))assert.ok(file(`/canvas/${dir}/${n}`),`${dir}/${n}`)
})
