/* Open Spine Book. Display only. Credits and license in the chapter. */
(()=>{
const stages=['U','U J','U J Переход','L','L Z','Края_дуги Пластинка','Остистый_отросток Пластинки','Остистый_отросток Пластинки Двусторонняя_фасетэктомия','I-track Удаление','Дуга C']
const cache=new Map()
function getPack(key){
 if(!cache.has(key))cache.set(key,fetch('/book/quick/'+key+'.dat').then(r=>{
  if(!r.ok)throw Error()
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
 }).catch(e=>{cache.delete(key);throw e}))
 return cache.get(key)
}
function svgURL(source){return URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}))}
async function fetchViews(key){
 const [base,[local,parts]]=await Promise.all([getPack('base'),getPack(/^d[127]_/.test(key)?'r2-'+key:key)])
 const tokens=base.concat(local),urls={}
 function frame(name){
  return urls[name]??=svgURL(parts[name].replace(/~(\d+)~/g,(_,n)=>tokens[n]))
 }
 frame.release=()=>Object.values(urls).forEach(url=>URL.revokeObjectURL(url))
 return frame
}
const views=['Вид сзади','Аксиальный срез','Сагиттальный срез','Хирургический вид']
const css=`
:host{display:block;color:#47596b;font:15px/1.35 Arial,sans-serif;margin:26px 0 32px;--wine:#74345f}
*{box-sizing:border-box}
header{display:flex;justify-content:space-between;align-items:baseline;gap:6px 15px;flex-wrap:wrap;border-top:1px solid #d5ccbd;padding:12px 0 4px}strong{color:var(--wine)}small{font-size:14px}
select,button{color:inherit;font:inherit;cursor:pointer;background:white;border-radius:26px;border:1px solid #d5d9de;padding:7px 12px;min-height:38px}
button:hover{border-color:var(--wine)}button:focus-visible{outline:3px solid #3266b1}
button[aria-pressed=true]{color:white;background:var(--wine);border-color:var(--wine)}button:disabled{color:#827d77;background:#f4f2ee;cursor:default}
select{max-width:100%}nav{display:flex;gap:5px;flex-wrap:wrap;padding:9px 0;background:#faf6ed;position:sticky;top:0;z-index:2}
.waiting{min-height:630px}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.tile{border-radius:14px;padding:10px;text-align:left;overflow:hidden;font-size:14px;font-weight:600}
.tile span{float:right}img{display:block;width:100%;margin-top:7px;aspect-ratio:760/584;object-fit:contain}
dialog{background:white;border:0;border-radius:16px;max-width:96vw;width:950px;padding:12px;color:inherit}dialog::backdrop{background:#211b18cc}
dialog img{max-height:68vh}dialog nav{background:white}dialog header{border:0}
@media(max-width:670px){.waiting{min-height:1120px}section{grid-template-columns:1fr}nav button{font-size:13px;flex:auto;padding:6px 8px}nav{gap:4px}header{font-size:14px}}
@media print{nav,dialog{display:none}section{grid-template-columns:1fr 1fr}}
`
function init(host){
 const i=Number(host.id.split('-').pop()),steps=['Исходно','План',...stages[i].split(' ').map(s=>s.replaceAll('_',' ')),'Флавэктомия']
 const box=host.attachShadow({mode:'open'}),name=host.textContent
 const both=[6,7,8,9].includes(i)
 const choices=i===8?['45_47','47_49','45_47_49']:i===9?['45','47']:both?['45','47','49']:['-45','-47','-49','45','47','49']
 const unit=v=>['L3','L4','L5','S1'][(Math.abs(v)-45)/2]
 const label=v=>i===8?v.split('_').map(unit).join(', '):unit(v)+(i<5?'–'+unit(Math.abs(v)+2):i===9?' · верхний край '+unit(+v+2):'')+(both?'':v<0?' справа':' слева')
 box.innerHTML='<style>'+css+'</style><header><strong></strong><select aria-label="Вариант резекции"></select></header><div class="waiting" role="status">Загрузка иллюстрации…</div>'
 box.querySelector('strong').textContent=name
 const picker=box.querySelector('select');if(i===7)picker.setAttribute('aria-label','Уровень ламинэктомии')
 picker.replaceChildren(...choices.map(v=>new Option(label(v),v)))
 picker.value=i===8?choices[0]:both?'47':'-47'
 let release,active='',current=i===1?3:2,focus=0,ticket=0,obs
 const status=document.createElement('small')
 status.setAttribute('role','status')
 box.querySelector('header').append(status)
 status.hidden=true
 picker.onchange=()=>{obs.disconnect();load()}
 async function load(){
 const id=++ticket,key='d'+i+'_'+picker.value,caption=label(picker.value)+(i===7?' · с обеих сторон':'')
 const body=box.querySelector('div')
 if(active){
  status.hidden=false;status.textContent='Загрузка · '+caption
  body.inert=true
 }
 let frames
 try{frames=await fetchViews(key)}catch{if(id===ticket && active){picker.value=active;body.inert=false;status.textContent='Не удалось сменить уровень. Повторите выбор.'}
 else if(id===ticket){body.innerHTML='<button>Загрузить ещё раз</button>';body.querySelector('button').onclick=load}return}
 if(id!==ticket)return
 const urls=views.map((_,k)=>frames(key+'-'+current+'-'+k))
 await Promise.all(urls.map(url=>{let img=new Image();img.src=url;return img.decode()}))
 if(id!==ticket){frames.release();return}
 if(release)release()
 release=frames.release;active=picker.value;body.inert=false;status.hidden=true
 body.className=''
 const buttons=steps.map((s,j)=>'<button data-step="'+j+'">'+s+'</button>').join('')
 body.removeAttribute('role')
 body.innerHTML='<nav aria-label="Этап операции">'+buttons+'</nav><section>'+views.map((v,k)=>'<button class="tile" data-view="'+k+'"><span aria-hidden="true">⤢</span>'+v+'<img width="760" height="584" style="height:auto"><small style="display:flex;justify-content:space-between;font-weight:400">'+['L · слева|справа · R','R · справа|слева · L','Спереди|Сзади','Каудально|Краниально'][k].split('|').map(t=>'<span>'+t+'</span>').join('')+'</small></button>').join('')+'</section><dialog><header><strong></strong><button>Закрыть ×</button></header><nav>'+buttons+'</nav><img></dialog>'
 const modal=body.querySelector('dialog'),images=body.querySelectorAll('section img')
 function show(j){
 if(j===steps.length-1&&current<j-1)return
 current=j
 body.querySelectorAll('[data-step]').forEach(b=>{let k=Number(b.dataset.step);b.disabled=k===steps.length-1&&j<k-1;b.setAttribute('aria-pressed',j===k)})
 images.forEach((v,k)=>{v.src=frames(key+'-'+j+'-'+k);v.alt=views[k]+', '+caption+', '+steps[j]})
 if(modal.open)enlarge()
 }
 function enlarge(){
 const pic=modal.querySelector('img');pic.src=images[focus].src;pic.alt=images[focus].alt
 modal.querySelector('strong').textContent=views[focus]+' · '+caption
 }
 body.onclick=e=>{const b=e.target.closest('button');if(!b)return
 if(b.hasAttribute('data-step'))show(Number(b.dataset.step))
 else if(b.hasAttribute('data-view')){focus=Number(b.dataset.view);enlarge();modal.showModal()}
 else modal.close()}
 show(current)
 }
 obs=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){obs.disconnect();load()}},{rootMargin:'1200px'})
 if(i===0)load();else obs.observe(host)
}
document.querySelectorAll('[id^="osb-fig-"]').forEach(init)
})()
