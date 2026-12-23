import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {readdir,readFile,writeFile,mkdir,rm} from 'node:fs/promises'
import path from 'node:path'
const root=path.resolve('dist'), dir=path.join(root,'uploads')
// Only include the exact replacement confirmed by the author.
const reviewed=await readFile(path.join(dir,'1000274202.png')).then(
 bytes=>createHash('sha256').update(bytes).digest('hex')==='1dfa33a7449c5223354c69b478d34fb8d8ba096224f829f77e01783beb429e23',
 error=>{if(error.code==='ENOENT') return false; throw error}
)
const done=new Map()
for(const file of await readdir(root,{recursive:true})){
 if(!file.endsWith('/index.html')&&file!=='index.html')continue
 const target=path.join(root,file),html=await readFile(target,'utf8')
 let out=reviewed ? html : html.replace(/<img\b[^>]*src="\/uploads\/1000274202\.png"[^>]*>/gi,'')

 for(const [,src] of out.matchAll(/<img\b[^>]*?\bsrc="(\/uploads\/[^"]+)"/gi)){
  if(!done.has(src)){
   const input=path.resolve(root,'.'+decodeURIComponent(src).replaceAll('&amp;','&'))
   if(!input.startsWith(dir+path.sep)||!/[.](png|jpe?g|webp)$/i.test(input))throw Error('Invalid upload '+src)
   const image=sharp(input,{failOn:'error'})
   const meta=await image.metadata()
   if(meta.pages>1||meta.depth!=='uchar')throw Error('Use a static 8-bit image '+src)
   const dest=path.join(root,'web-images',path.relative(dir,input)+'.webp')
   await mkdir(path.dirname(dest),{recursive:true})
   await image.rotate().webp({lossless:true}).toFile(dest)
   done.set(src,'/'+path.relative(root,dest).split(path.sep).map(encodeURIComponent).join('/'))
  }
  out=out.replaceAll('src="'+src+'"','src="'+done.get(src)+'"')
 }
 if(out!==html)await writeFile(target,out)
}
await rm(dir,{recursive:true,force:true})
console.log('WebP:',done.size)
const urls=(await readdir(root,{recursive:true}))
 .filter(f=>f.endsWith('index.html')&&!f.startsWith('spine-surgery-book/'))
 .map(f=>'https://zaborovskii.github.io/'+f.slice(0,-10).split('/').map(encodeURIComponent).join('/')).sort()
await writeFile(path.join(root,'sitemap.xml'),[
 '<?xml version="1.0" encoding="UTF-8"?>',
 '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
 ...urls.map(url=>'  <url><loc>'+url+'</loc></url>'),'</urlset>'
].join('\n'))

// Generate discovery files from the same public HTML that readers receive.
const pages=[]
for(const url of urls){
 const source=await readFile(path.join(root,decodeURIComponent(new URL(url).pathname),'index.html'),'utf8')
 const json=source.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)
 if(!json)throw Error('Missing structured data: '+url)
 const page=JSON.parse(json[1])
 if(page.url!==url)throw Error('Canonical mismatch: '+url)
 pages.push(page)
}
const site='https://zaborovskii.github.io'
const notes=pages.filter(p=>p.datePublished&&/^\/(post\/|read\/(?!p-))/.test(new URL(p.url).pathname))
 .sort((a,b)=>b.datePublished.localeCompare(a.datePublished)||b.url.localeCompare(a.url))
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const list=notes.map(p=>'<item><title>'+xml(p.name)+'</title><link>'+xml(p.url)+'</link><guid>'+xml(p.url)+'</guid><description>'+xml(p.description)+'</description><pubDate>'+new Date(p.datePublished).toUTCString()+'</pubDate></item>')
await writeFile(path.join(root,'index.xml'),[
 '<?xml version="1.0" encoding="UTF-8"?>','<rss version="2.0"><channel>',
 '<title>'+xml(pages[0].name)+' — Заметки</title><link>'+site+'/post/</link>',
 '<description>Хирургия позвоночника и исследования</description><language>ru</language>',
 ...list,'</channel></rss>'
].join('\n'))
const link=p=>'- ['+p.name.replace(/[\[\]\n]/g,' ')+']('+p.url+')'
await writeFile(path.join(root,'llms.txt'),[
 '# '+pages[0].name,'','> '+pages[0].description,'',
 '## Разделы','',...['authors/admin','post','patients','book','talk','project'].map(k=>link(pages.find(p=>p.url===site+'/'+k+'/'))),
 '','## Последние заметки','',...notes.slice(0,10).map(link),
 '','## Обновления','', '- [Лента RSS]('+site+'/index.xml)','- [Карта сайта]('+site+'/sitemap.xml)',''
].join('\n'))

// GitHub Pages supports static redirect documents rather than HTTP redirect rules.
const legacy={
 authors:'authors/admin',categories:'post',courses:'book',english:'',
 publication:'authors/admin',publication_types:'authors/admin',tags:'post',
 'tags/degenerative':'post/lumbar-degenerative-disc-disease','tags/osteochondrosis':'post/lumbar-degenerative-disc-disease',
 'tags/3d':'post/peek_series','tags/oncology':'post/spinal-tumors-basics',
 'tags/implants':'post/psi_advantages_n_disadvantages','tags/trauma':'post',
 'tags/deformity':'book','tags/metastasis':'post/tomita-prognosis',
 'tags/procedure':'project/procedures','tags/diagnosis':'patients',
 'tags/survival':'post/breast-cancer-survival','tags/testimonials':'project/testimonials',
 'tags/form':'project/patient-portal-and-forms','tags/classification':'project/classifications',
 'tags/after-procedure':'project/after-procedure','tags/condition':'project/conditions'
}
for(const [old,key] of Object.entries(legacy)){
 const dest=site+'/'+(key?key+'/':'')
 const page=pages.find(p=>p.url===dest)
 if(!page)throw Error('Missing redirect target '+dest)
 await mkdir(path.join(root,old),{recursive:true})
 await writeFile(path.join(root,old,'index.html'),'<!doctype html><html lang="ru"><meta charset="utf-8"><title>'+xml(page.name)+'</title><link rel="canonical" href="'+dest+'"><meta http-equiv="refresh" content="0;url='+dest+'"><a href="'+dest+'">'+xml(page.name)+'</a></html>')
}

 // Static social cards use only published page titles, never uploaded clinical images.
const draw=(w,h,body)=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`))
const mark='<rect width="96" height="96" rx="20" fill="#354253"/><path fill="#fffaf0" transform="translate(55 20) rotate(13) scale(0.88 1)" d="M-20 -7 Q-21 -12 -15 -10 Q0 -6 15 -10 Q21 -12 20 -7 Q18 0 21 7 Q22 12 16 10 Q0 7 -16 10 Q-22 12 -21 7 Q-18 0 -20 -7Z"/><path fill="#e1a171" transform="translate(42 47) rotate(5) scale(0.96 1)" d="M-20 -7 Q-21 -12 -15 -10 Q0 -6 15 -10 Q21 -12 20 -7 Q18 0 21 7 Q22 12 16 10 Q0 7 -16 10 Q-22 12 -21 7 Q-18 0 -20 -7Z"/><path fill="#fffaf0" transform="translate(38 75) rotate(-9) scale(1.08 1)" d="M-20 -7 Q-21 -12 -15 -10 Q0 -6 15 -10 Q21 -12 20 -7 Q18 0 21 7 Q22 12 16 10 Q0 7 -16 10 Q-22 12 -21 7 Q-18 0 -20 -7Z"/>'
for(const [file,size] of [['favicon.png',96],['apple-touch-icon.png',180]]){
 await draw(384,384,`<g transform="scale(4)">${mark}</g>`).resize(size).png().toFile(path.join(root,file))
}
for(const page of pages){
 const target=path.join(root,decodeURIComponent(new URL(page.url).pathname))
 const book=(await readFile(path.join(target,'index.html'),'utf8')).includes('<body class="book ')
 const ink=book?'#302620':'#fffaf0',accent=book?'#902e2c':'#f3d9b4'
 const text=(x,y,n,value,color=ink,font='DejaVu Serif')=>`<text x="${x}" y="${y}" font-family="${font}" font-size="${n}" fill="${color}">${xml(value)}</text>`
 const name=page.name.trim()
 // The homepage uses the approved static public/share.png.
 if(page.url===site+'/')continue
 const lines=['']
 for(const word of name.split(/\s+/)){
  const i=lines.length-1
  if(lines[i] && lines[i].length+word.length>29)lines.push(word)
  else lines[i]+=(lines[i]?' ':'')+word
 }
 if(lines.length>5){lines.length=5;lines[4]+='…'}
 let size=Math.min(82,Math.floor(310/lines.length),Math.floor(1480/Math.max(...lines.map(l=>l.length))))
 const title=page.url===site+'/book/'?'<text x="76" y="350" font-family="DejaVu Serif" font-size="98" fill="#302620">Open <tspan font-style="italic" fill="#902e2c">Spine</tspan> Book</text>':lines.map((l,i)=>text(76,335+(i-(lines.length-1)/2)*size*1.16,size,l)).join('')
 const body=`<defs><linearGradient id="slate" x2="1" y2="0.5"><stop stop-color="#596c7a"/><stop offset="1" stop-color="#354253"/></linearGradient></defs>
 <rect width="1200" height="630" fill="${book?'#faf6ed':'url(#slate)'}"/>
 ${text(80,87,30,book && page.url!==site+'/book/'?'OPEN SPINE BOOK':'ХИРУРГИЯ ПОЗВОНОЧНИКА',accent,'DejaVu Sans')}
 <path d="M80 119H1120 M80 125H1120 M80 514H1120" stroke="${accent}" stroke-width="2"/>
 ${title}${text(80,576,31,'Никита Сергеевич Заборовский')}
 ${text(836,575,24,'zaborovskii.github.io',accent,'DejaVu Sans')}`
 await draw(1200,630,body).png().toFile(path.join(target,'share.png'))
}

const osbIcon=`<rect width="96" height="96" rx="16" fill="#faf6ed"/>
<g fill="#30363b" fill-rule="evenodd">
<path d="M18 26C-1 26 -1 70 18 70S37 26 18 26ZM18 32C10 32 10 64 18 64S26 32 18 32Z"/>
<path fill="#902e2c" d="M60 29L58 41H54Q54 30 47 33C40 37 48 43 53 47C66 59 53 77 34 67L36 55H40Q40 67 48 63C55 58 45 52 41 48C29 36 42 20 60 29Z"/>
<path d="M63 27H78C93 27 94 43 85 47C97 51 94 69 79 69H63V65L66 64V32L63 31ZM74 33V44H77C84 44 84 33 77 33ZM74 50V63H78C86 63 86 50 78 50Z"/>
</g>`
for(const [file,size] of [['osb-icon.png',96],['osb-touch.png',180]]){
 await draw(384,384,`<g transform="scale(4)">${osbIcon}</g>`).resize(size).png().toFile(path.join(root,file))
}
