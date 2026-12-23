// Only these fixed merchant domains can be queried. No URL from the buyer is fetched.
const stores=[
 ['AU','Beaumont Tiles Penrith','beaumont-tiles.com.au','Sydney,Penrith,2750'],
 ['AU','Amber Tiles','www.ambertiles.com.au','Sydney,Penrith,2750'],
 ['AU','Tile Power Penrith','tilepowerpenrith.com.au','Sydney,Penrith,2750'],
 ['AU','Sydney Timber Supply','sydneytimbersupply.com.au','Sydney,West Gosford,2250'],
 ['AU','Pipe Online','pipeonline.com.au',''],
 ['AU','PLC Direct Australia','plcdirectaustralia.com.au',''],
 ['NZ','TotalSafe Building Supplies','www.totalsafe.co.nz','Auckland,Hobsonville'],
 ['GB','Roofing Outlet','www.roofingoutlet.co.uk',''],
 ['GB','Builders Merchant','www.buildersmerchant.com',''],
 ['US','Fasteners Plus','www.fastenersplus.com','']
]
const cache=new Map()
const words=s=>s.toLowerCase().match(/[\p{L}\d]+/gu)||[]
const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').trim().slice(0,230)
async function products(host,q){
 const key=host+'|'+q,old=cache.get(key)
 if(old?.until>Date.now())return old.promise
 if(cache.size>=300)cache.delete(cache.keys().next().value)
 const promise=(async()=>{
 const origin='https://'+host
 const url=new URL('/search/suggest.json',origin)
 url.search=new URLSearchParams({q,'resources[type]':'product','resources[limit]':'3'})
 const r=await fetch(url,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(9500)})
 if(!r.ok)throw Error()
 const rows=(await r.json()).resources.results.products
 return rows.slice(0,3).flatMap(p=>{
 if(!p.url||!p.title)return []
 const link=new URL(p.url,origin)
 if(link.origin!==origin||!link.pathname.startsWith('/products/'))return []
 return [{title:clean(p.title),url:link.origin+link.pathname}]
 })
 })()
 cache.set(key,{promise,until:Date.now()+600000})
 try{return await promise}catch(e){cache.delete(key);throw e}
}
async function catalogues({product,target,area,global=false}){
 const q=words(product).filter(t=>t.length>1&&!/^\d+$/.test(t)&&!['please','need','for','of','sheets','boxes','pcs','units','kg','and','the','quote','suppliers','find'].includes(t)).join(' ')
 const eligible=stores.filter(([country,,,places])=> (global||country===target)&&(!area||places.toLowerCase().split(',').includes(area.trim().toLowerCase())))
 if(!q||!eligible.length)return {searched:0,failed:0,places:[]}
 const responses=await Promise.allSettled(eligible.map(async([country,name,host,locations])=>{
 const links=await products(host,q)
 return links.length?{country,name,website:'https://'+host,links,address:locations.split(',').filter(Boolean).join(', ')||country,trade:links.map(p=>p.title).join(' · ')}:null
 }))
 return {searched:eligible.length,failed:responses.filter(r=>r.status==='rejected').length,places:responses.map(r=>r.value).filter(Boolean)}
}
async function web({product,area,target,offset=0,global=false}){
 if(!Number.isInteger(offset)||offset<0||offset>9)throw Error()
 const country=new Intl.DisplayNames(['en'],{type:'region'}).of(target)
 const params=new URLSearchParams({q:[product,'supplier manufacturer distributor',area,global?'':country].join(' '),count:20,offset,safesearch:'moderate'})
 const r=await fetch('https://api.search.brave.com/res/v1/web/search?'+params,{headers:{Accept:'application/json','X-Subscription-Token':process.env.MM_BRAVE_KEY},redirect:'error',signal:AbortSignal.timeout(9500)})
 if(!r.ok)throw Error()
 const page=await r.json()
 const places=(page.web?.results||[]).flatMap(row=>{
 let u
 try{u=new URL(row.url)}catch{return []}
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return []
 return [{name:u.hostname.replace(/^www\./,''),website:u.href,trade:clean(row.title),address:'Web lead · verify location and product range'}]
 })
 return {places,more:offset<9&&!!page.query?.more_results_available}
}
module.exports={catalogues,web}
