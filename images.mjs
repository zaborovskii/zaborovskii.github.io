import sharp from 'sharp'
import {readdir,readFile,writeFile,mkdir,rm} from 'node:fs/promises'
import path from 'node:path'
const root=path.resolve('dist'), dir=path.join(root,'uploads')
const done=new Map()
for(const file of await readdir(root,{recursive:true})){
 if(!file.endsWith('/index.html')&&file!=='index.html')continue
 const target=path.join(root,file),html=await readFile(target,'utf8')
 // Withhold the screenshot pending a privacy review.
 let out=html.replace(/<img\b[^>]*src="\/uploads\/1000274202\.png"[^>]*>/gi,'')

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
