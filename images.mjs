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
