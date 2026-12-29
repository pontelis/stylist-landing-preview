// The canvas in HTML: three languages, addresses of works and the layer without WebGL. Reads the built dist, so run npm run build first.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {registerHooks} from 'node:module'
import {fileURLToPath} from 'node:url'
// modules of the page import each other without .ts
registerHooks({resolve:(id,ctx,next)=>next(/^\.\/[\w-]+$/.test(id)?id+'.ts':id,ctx)})
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const {WORKS,SECTIONS}=await import('../src/lib/canvas/works.ts'),{PAGES}=await import('../src/lib/canvas/addr.ts')
const slugs=['',...WORKS.flatMap(w=>PAGES[w.id]?[PAGES[w.id].slug+'/']:[])]
const pages=['','ru/','ja/'].flatMap(l=>slugs.map(s=>({lang:l.slice(0,2)||'en',slug:s,url:`/${l}${s}`})))
const read=(url:string)=>readFileSync(join(root,url,'index.html'),'utf8')
const one=(html:string,re:RegExp)=>html.match(re)?.[1]??''

test('every language and every work with its own address has a page with its own language, title and description',()=>{
  const titles=new Set<string>(),descs=new Set<string>()
  for(const p of pages){
    const html=read(p.url)
    assert.equal(one(html,/<html lang="(\w+)"/),p.lang,p.url)
    titles.add(one(html,/<title>([^<]+)/));descs.add(one(html,/name="description" content="([^"]+)/))
    assert.equal(html.match(/<h1/g)?.length,1,p.url)
    const ld=JSON.parse(one(html,/<script type="application\/ld\+json">(.*?)<\/script>/s))
    assert.equal(ld.mainEntity['@type'],'Person',p.url)
  }
  assert.equal(titles.size,pages.length);assert.equal(descs.size,pages.length)
})
test('no page has text in a language of another page',()=>{
  const cyrillic=/\p{Script=Cyrillic}[^<"]*/gu,kana=/[\p{Script=Hiragana}\p{Script=Katakana}][^<"]*/gu
  for(const p of pages){
    // the links to the other languages carry the names of those languages
    const body=read(p.url).replace(/<script.*?<\/script>/gs,'').replace(/<nav class="lang".*?<\/nav>/gs,'')
    if(p.lang!=='ru')assert.deepEqual(body.match(cyrillic),null,p.url)
    if(p.lang!=='ja')assert.deepEqual(body.match(kana),null,p.url)
  }
})
test('every string of the page has a translation',async()=>{
  const {T}=await import('../src/lib/canvas/i18n.ts'),[{STORIES},{THINGS}]=await Promise.all([import('../src/lib/canvas/story-data.ts'),import('../src/lib/canvas/things.ts')])
  const src=(f:string)=>readFileSync(fileURLToPath(new URL('../src/lib/canvas/'+f,import.meta.url)),'utf8')
  // strings written right in the code as T('…') and t('…'), and the data
  const said=readdirSync(fileURLToPath(new URL('../src/lib/canvas/',import.meta.url))).filter(f=>f!=='i18n.ts').flatMap(f=>[...src(f).matchAll(/\b[Tt]\('([^']+)'\)/g)].map(m=>m[1]))
  const data=[...SECTIONS,...WORKS.flatMap(w=>[w.t,...w.d.split(' · '),...w.bd?[...w.bd.note.split(' · '),...w.bd.layers.map(l=>l.label.n)]:[]]),...THINGS.flatMap(t=>[t.t,t.d,t.q]),
    ...STORIES.flatMap(s=>[...(s.team??[]).map(m=>m[0]),...s.credits.map(c=>c[0]),...s.cap?[s.cap]:[],...s.note?[s.note]:[],...(s.rows??[]).flatMap(r=>r.c?[r.c]:[])])]
  assert.ok(said.length>20);assert.ok(data.length>100)
  for(const s of new Set([...said,...data]))for(const lang of ['ru','ja'] as const)if(/[A-Za-z]{2}/.test(s.replaceAll(/@\w+/g,'')))assert.notEqual(T(s,lang),s,`${lang}: ${s}`)
})
test('the main page has all works with two described photos each, links between pages lead to real addresses',()=>{
  for(const p of pages){
    const html=read(p.url),plain=html.split('<main id="plain">')[1].split('</main>')[0]
    if(!p.slug)assert.equal(plain.match(/<article id="\d\d">/g)?.length,WORKS.length)
    for(const img of plain.match(/<img[^>]*>/g)??[])assert.match(img,/alt="[^"]+"/)
    for(const [,href] of html.matchAll(/<a [^>]*href="(\/(?:[^"#]*\/)?)[^"]*"/g))assert.ok(existsSync(join(root,href,'index.html')),href)
  }
})
test('every photo the layer refers to is in public',{skip:!existsSync(join(root,'canvas/img'))},()=>{
  const have=new Set(['img','story','rental'].flatMap(d=>readdirSync(join(root,'canvas',d)).map(f=>`/canvas/${d}/${f}`)))
  for(const p of pages)for(const [,src] of read(p.url).matchAll(/<img[^>]*src="(\/canvas\/(?:img|story|rental)\/[^"]+)"/g))assert.ok(have.has(src),src)
})
test('every frame of the rail has a file for a large screen and for a phone',{skip:!existsSync(join(root,'canvas/img'))},async()=>{
  const {photo}=await import('../src/lib/canvas/mid.ts')
  for(const f of readdirSync(join(root,'canvas/img')).filter(f=>f.endsWith('.webp')))for(const small of [false,true])assert.ok(existsSync(join(root,photo(f.slice(0,-5),small))),f)
})
test('every clip has its first frame next to it: the frame stands in place of the video while it loads',{skip:!existsSync(join(root,'canvas/img'))},async()=>{
  const [{STORIES},{SER},{THINGS}]=await Promise.all([import('../src/lib/canvas/story-data.ts'),import('../src/lib/canvas/ser-data.ts'),import('../src/lib/canvas/things.ts')])
  const clips=[...STORIES.flatMap(s=>[...s.items,...s.extra.flatMap(e=>e.items)]),...Object.values(SER).flat()].filter(i=>i.v).map(i=>'story/clip/'+i.f)
  const names=new Set([...clips,...THINGS.flatMap(t=>t.pics).filter(p=>p.v).map(p=>'rental/'+p.f)])
  assert.ok(names.size>10)
  for(const n of names)for(const e of ['.mp4','.webp'])assert.ok(existsSync(join(root,'canvas',n+e)),n+e)
})
test('every “Piece and look” spread has two frames and a name of the piece in three languages, the spreads go one after another',{skip:!existsSync(join(root,'canvas/img'))},async()=>{
  const at=WORKS.flatMap((w,i)=>w.spread?[i]:[])
  assert.ok(at.length>1);assert.deepEqual(at,at.map((_,k)=>at[0]+k))
  const src=readFileSync(fileURLToPath(new URL('../src/lib/canvas/piece.ts',import.meta.url)),'utf8'),dict=readFileSync(fileURLToPath(new URL('../src/lib/canvas/i18n.ts',import.meta.url)),'utf8')
  for(const i of at){
    const row=src.split('\n').find(l=>l.includes(`'${WORKS[i].id}': {`))??'',files=[...row.matchAll(/f: '(\w+)'/g)].map(m=>m[1]),name=one(row,/ n: '([^']+)'/)
    assert.equal(files.length,2,WORKS[i].t);for(const f of files)assert.ok(existsSync(join(root,'canvas/piece',f+'.webp')),f)
    assert.ok(/^Piece \d+$/.test(name)||(name&&dict.includes(`['${name}', '`)),name)      // names with a number are translated by the row with # in i18n.ts
  }
})
test('every work has its own id, and everything tied to it finds it',async()=>{
  const ids=WORKS.map(w=>w.id),[{STORIES},{FIGS}]=await Promise.all([import('../src/lib/canvas/story-data.ts'),import('../src/lib/canvas/fig.ts')])
  assert.equal(new Set(ids).size,ids.length)
  const src=(f:string)=>readFileSync(fileURLToPath(new URL(`../src/lib/canvas/${f}.ts`,import.meta.url)),'utf8'),keys=(f:string)=>[...src(f).matchAll(/^  '(\w+)': \{/gm)].map(m=>m[1])
  const used={'addr.ts':Object.keys(PAGES),'story-data.ts':STORIES.map(s=>s.id),'fig.ts':Object.keys(FIGS),'xl.ts':keys('xl'),'piece.ts':keys('piece')}
  for(const [f,k] of Object.entries(used)){assert.ok(k.length,f);for(const id of k)assert.ok(ids.includes(id),`${f}: works.ts has no work ${id}`)}
  for(const w of WORKS){if(w.xl)assert.ok(used['xl.ts'].includes(w.id),`xl.ts: no work ${w.id}`);if(w.spread)assert.ok(used['piece.ts'].includes(w.id),`piece.ts: no work ${w.id}`)}
})
test('the cards of the rail turn into the figures of the Show and back in the open, and after that the rail of the section is ordinary',async()=>{
  // timeline.ts is written for a browser: it asks the page about the screen (view.ts). Here it is a large screen with a mouse
  Object.assign(globalThis,{location:{search:''},matchMedia:()=>({matches:false}),document:{documentElement:{classList:{contains:()=>false}}}})
  const {showAt,spreadEdge,SHOW_STOP,SPREADS,SHOW_OUT,STOPS}=await import('../src/lib/canvas/timeline.ts')
  const [st]=[...SHOW_STOP.keys()]
  assert.equal(showAt(st-0.99)[1],0);assert.equal(showAt(st)[1],1)
  let z=0
  for(let s=st-1;s<=st;s+=0.01){const v=showAt(s)[1];assert.ok(v>=z-1e-9);z=v}                          // towards the stop only forwards, never back
  for(let s=st;s<=st+1;s+=0.01){const v=showAt(s)[1];assert.ok(v<=z+1e-9);z=v
    if(v>1e-6)for(const o of SPREADS)assert.equal(spreadEdge(s,o)[0],0,`the block covers the change at ${s.toFixed(2)}`)}
  // the rail with the cards of the next works is visible at every stop after the Show
  for(let s=st+SHOW_OUT;s<STOPS;s+=0.05)assert.equal(showAt(s)[1],0)
})
test('at rest the canvas is drawn frame after frame only while the governor tries to bring the quality back',async()=>{
  const {createGovernor}=await import('../src/lib/canvas/quality.ts'),g=createGovernor(),run=(n:number,dt:number)=>{let up=-1;for(let i=0;i<n;i++){const l=g.tick(dt);if(l>=0)up=l}return up}
  assert.equal(g.eager(),false)
  assert.equal(run(30,1/30),1); assert.equal(g.eager(),true)       // too slow: one step down, then a try
  assert.equal(run(300,1/60),0); assert.equal(g.eager(),false)      // calm: the quality is back, at rest there is no need to draw again
})
test('a photo that did not arrive is asked for again: Safari does not go to the server if the same address is just set once more',async t=>{
  // as in WebKit: a failed address is remembered, and the same one fails again without a request until it is removed
  let asked=0,failed='';const on:Record<string,(e:object)=>void>={}
  class Img{
    isConnected=true;complete=true;naturalWidth=0;now:string|null=null
    getAttribute(){return this.now}
    removeAttribute(){this.now=null;failed=''}
    set src(v:string){this.now=v;if(v!==failed&&++asked===3){this.naturalWidth=1200;on.load({target:this})}else{failed=v;on.error({target:this})}}
  }
  Object.assign(globalThis,{HTMLImageElement:Img,addEventListener:(k:string,f:(e:object)=>void)=>{on[k]=f}})
  t.mock.timers.enable({apis:['setTimeout']})
  const {retryImages}=await import('../src/lib/canvas/load.ts');retryImages()
  const im=new Img();im.src='/canvas/story/p0002-1.webp'
  for(let s=0;s<120;s++)t.mock.timers.tick(1000)
  assert.equal(asked,3);assert.equal(im.naturalWidth,1200)
})
test('the page of a work asks for the photos of its pair at once, the start screen is asked for only where it is visible',()=>{
  for(const p of pages){
    const pre=[...read(p.url).matchAll(/<link rel="preload" as="fetch"[^>]*href="([^"]+)"[^>]*>/g)].map(m=>m[1])
    if(!p.slug)assert.deepEqual(pre,['/canvas/start/pearls.webp','/canvas/start/start.bin'],p.url)
    else{assert.equal(pre.filter(s=>s.includes('/thumb/')).length,2,p.url);assert.ok(pre.length===6&&!pre.some(s=>s.includes('/start/')),p.url)}
    if(existsSync(join(root,'canvas/thumb')))for(const s of pre)assert.ok(existsSync(join(root,s)),s)
  }
})
test('spare files load one at a time and only when the network is free, and on the start screen they do not load at all',async()=>{
  const {createLoader}=await import('../src/lib/canvas/load.ts'),asked:string[]=[],free:(()=>void)[]=[],was=globalThis.fetch
  globalThis.fetch=((src:string)=>new Promise(ok=>{asked.push(src);free.push(()=>ok(new Response(null,{status:404})))})) as typeof fetch
  try{
    let mode:'now'|'idle'|'wait'='wait';const l=createLoader(4,0,false),next=async()=>{free.shift()!();await new Promise(r=>setTimeout(r))}
    for(const n of [1,2,3,4,5,6])l.add({src:'far'+n,near:()=>n,limit:Infinity,wide:0,spare:()=>mode,done:()=>{}})
    l.pump();assert.deepEqual(asked,[])
    mode='idle';l.pump();l.pump();assert.deepEqual(asked,['far1'])      // one, until it arrives
    l.add({src:'near',near:()=>9,limit:Infinity,wide:0,done:()=>{}});l.pump();assert.deepEqual(asked,['far1','near'])      // a file that is needed does not wait for it
    await next();assert.equal(asked.length,2);await next();assert.deepEqual(asked.slice(2),['far2'])
    mode='now';l.pump();assert.equal(asked.length,6)      // all are needed now: they load as usual, four at a time
  }finally{globalThis.fetch=was}
})
