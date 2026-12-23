function external(url,label){
 try{const u=new URL(url);if(['https:','http:'].includes(u.protocol))return '<a rel="noopener noreferrer" target="_blank" href="'+h(u.href)+'">'+h(label)+' ↗</a>'}catch{}
 return ''
}
function contacts(v){
 return '<div>'+external(v.website,'Website')+(v.phone?'<a href="tel:'+h(v.phone.replace(/[^0-9+]/g,''))+'">'+h(v.phone)+'</a>':'')+'</div>'
}
async function lookup(body){
 const res=await fetch('/api/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(14000)})
 if(!res.ok)throw Error(({401:'Sign in with GitHub for wider search.',403:'Wider search is restricted to the configured buyer.',429:'Search quota reached.'})[res.status]||'Search service unavailable.')
 return res.json()
}
function ranked(items){
 const seen=new Set()
 return items.map(x=>{
 const v=x.v
 const contact=Number(Boolean(v.email))+Number(Boolean(v.phone))+Number(Boolean(v.website))
 return {...x,contact}
 }).sort((a,b)=>b.hit.length-a.hit.length||Number(b.local||0)-Number(a.local||0)||b.contact-a.contact||a.v.name.localeCompare(b.v.name))
 .filter(({v})=>{
 const keys=[v.email&&'mail:'+norm(v.email),v.phone&&'tel:'+v.phone.replace(/\D/g,''),'name:'+norm(v.name).replace(/[^\p{L}\d]/gu,''),v.id&&'place:'+v.id].filter(Boolean)
 if(keys.some(k=>seen.has(k)))return false
 keys.forEach(k=>seen.add(k));return true
 })
}
async function directory(s,matched,pick){
 const panel=$('online'),words=queryWords(s),searchTime=fmt(Date.now())
 const saved=new Set(db.vendors.map(v=>norm(v.email)))
 const entries=matched.map(x=>({...x,source:'Saved'}))
 for(const x of shortlist(s,supplierData))if(x.hit.length&&!saved.has(norm(x.v.email)))entries.push({...x,source:'Directory'})
 let limit=20
 const checks=new Map()
 panel.innerHTML='<section class=analysis aria-live=polite></section><div id=multi><button type=button id=across>Search across sources</button><small id=disclosure></small><div role=status id=coverage></div></div><div id=profiles></div><button id=expand type=button>Show 20 more</button><div id=wider>Checking wider search availability…</div>'
 const profiles=$('profiles'),expand=$('expand'),wider=$('wider'),summary=panel.querySelector('section')
 function draw(){
 const list=ranked(entries.map(x=>({...x,local:x.v.country===s.home}))),shown=list.slice(0,limit),best=list[0]
 const full=list.filter(x=>words.length&&x.hit.length===words.length).length
 const inbox=list.filter(x=>x.v.email).length
 summary.innerHTML='<span class=tag>SUPPLIER ANALYSIS</span><small>Search started '+h(searchTime)+' · Verify public listings before use</small><h3>Showing '+shown.length+' of '+list.length+' candidates</h3>'+
 (best?'<p>'+full+' match all search terms · '+inbox+' have a listed email</p><b>'+h(best.v.name)+'</b> '+(best.hit.length?'matches '+h(best.hit.join(', '))+'.':'needs a product check.')+
 (words.some(w=>!best.hit.includes(w))?' Confirm '+h(words.filter(w=>!best.hit.includes(w)).join(', '))+'.':''):'<p>No product matches in this area.</p>')+
 (list.length<20?'<p>Fewer than 20 found. Try a wider area or fewer product terms.</p>':'')+
 '<details><summary>How ranking works</summary>Within your selected geography, more matching product terms rank first. Ties favour the delivery country, then contact details available, then alphabetical order. Confirm actual products, pricing, delivery and compliance. Product links come from merchant catalogues. Web pages are leads and require location checks.</details>'
 profiles.replaceChildren()
 const pending=[]
 shown.forEach(({v,hit,source,i},k)=>{
 const card=document.createElement('article')
 const missing=words.filter(w=>!hit.includes(w))
 card.innerHTML='<div class=row><b>#'+(k+1)+' · '+h(v.name)+'</b><span class=pill>'+source+'</span></div><small>'+h([v.area||v.address,countryName(v.country)].filter(Boolean).join(', '))+'</small><p>'+h(v.trade||'Product range unconfirmed')+'</p><small>'+hit.length+' of '+words.length+' product terms'+(hit.length?' · matched '+h(hit.join(', ')):'')+'</small>'+(missing.length?'<small>Check '+h(missing.join(', '))+'</small>':'')+contacts(v)
 if(v.links?.length)card.insertAdjacentHTML('beforeend','<details open><summary>Catalogue products</summary>'+v.links.map(x=>external(x.url,x.title)).join('<br>')+'</details>')
 if(source==='Saved'){
 card.insertAdjacentHTML('beforeend',pick({v,i,hit}))
 card.querySelector('input').checked=(s.chosen||[]).includes(v.email)
 }else if(source==='Directory'){
 card.insertAdjacentHTML('beforeend','<div>'+h(v.email)+'</div><small class=check></small><button type=button>Review supplier</button>')
 card.querySelector('button').onclick=()=>{s.visible=limit;vendor(-1,true,v)}
 const label=card.querySelector('.check')
 label.textContent=checks.get(i)||'Checking published contact page…'
 if(!checks.has(i))pending.push({i,label})
 }else{
 card.insertAdjacentHTML('beforeend',external(v.map,'Google Maps')+(v.credits||[]).map(c=>external(c.providerUri,c.provider||'Source')||h(c.provider)).join(' ')+'<button type=button>Add verified details</button>')
 card.querySelector('button').onclick=()=>vendor(-1,true,source==='Catalogue'?{...v,trade:s.product,area:s.area,country:v.country||s.target}:null)
 }
 profiles.append(card)
 })
 expand.hidden=shown.length>=list.length
 expand.textContent='Show '+Math.min(20,list.length-shown.length)+' more'
 const submit=$('modal').querySelector('button.primary')
 submit.disabled=!$('modal').querySelector('[name=to]:checked')
 return pending
 }
 async function check(pending){
 let data
 for(let j=0;j<Math.max(1,pending.length);j+=20){
 const batch=pending.slice(j,j+20)
 try{data=await lookup({ids:batch.map(x=>x.i)})}catch{data=null}
 batch.forEach(({i,label},idx)=>{
 const c=data?.checks?.[idx]
 const msg=c?.state==='checked'?'Page checked '+fmt(c.checked)+' · '+(c.email?'Email found':'Confirm email')+(supplierData[i].phone?(c.phone?' · Phone found':' · Confirm phone'):''):'Saved listing · verify details on website.'
 checks.set(i,msg);label.textContent=msg
 })
 }
 return data
 }
 limit=s.visible||20
 expand.onclick=()=>{limit+=20;check(draw())}
 const across=$('across'),coverage=$('coverage'),disclosure=$('disclosure')
 const options=lookup({ids:[]}).catch(()=>null)
 const base={product:s.product,target:s.target,area:s.area,global:s.scope==='Global'}
 const siteKey=url=>{try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}}
 const providers=[
 {name:'Catalogue',source:'catalogues',can:true},
 {name:'Brave Search',source:'web',offset:0},
 {name:'Google Maps',source:'maps'}
 ]
 function add(v,provider){
 if(!v.name)return
 const host=siteKey(v.website)
 const found=entries.find(x=>norm(x.v.name)===norm(v.name)||(host&&host===siteKey(x.v.website)))
 if(found){
 if(v.links){
 found.v={...found.v,links:v.links}
 const extra=shortlist(s,[{trade:v.trade,country:s.target,area:s.area}])[0]?.hit||[]
 found.hit=[...new Set([...found.hit,...extra])]
 }
 return
 }
 const hit=shortlist(s,[{trade:[v.name,v.trade].join(' '),country:s.target,area:s.area}])[0]?.hit||[]
 entries.push({v,hit,source:provider.name})
 }
 async function search(p){
 try{
 const response=await lookup({...base,source:p.source,offset:p.offset,pageToken:p.token})
 p.more=!!(response.more||response.nextPageToken)
 p.token=response.nextPageToken
 if(p.source==='web')p.offset++
 return {p,response}
 }catch{ return {p,error:true} }
 }
 function configure(data){
 providers[1].can=!!data?.web
 providers[2].can=!!data?.enabled
 disclosure.textContent=(base.global?'Global directory and catalogue search. Google Maps focuses on the delivery country. ':'')+'Searches '+providers.filter(p=>p.can).map(p=>p.name).join(' + ')+'. Only product terms go to merchant sites. Wider search engines also receive the selected location. Remove confidential details first.'
 wider.textContent='';const unavailable=providers.filter(p=>!p.can).map(p=>p.name)
 if(unavailable.length)wider.textContent=unavailable.join(' and ')+' unavailable. External search links are below.'
 }
 function refresh(){
 const available=providers.filter(p=>p.can&&p.more)
 across.hidden=!available.length
 across.textContent='Search more sources and pages'
 }
 across.disabled=true
 options.then(data=>{configure(data);across.disabled=false})
 check(draw())
 across.onclick=async()=>{
 across.disabled=true
 const first=!providers.some(p=>p.done)
 const queue=providers.filter(p=>p.can&&(first||p.more))
 coverage.textContent='Searching '+queue.map(p=>p.name).join(', ')+'…'
 const batches=await Promise.all(queue.map(search))
 if(!panel.isConnected)return
 const reports=[]
 for(const {p,response,error} of batches){
 p.done=true
 if(error){p.more=true;reports.push(p.name+' unavailable. Retry or check sign-in.');continue}
 for(const v of response.places)add(v,p)
 reports.push(p.source==='catalogues'?
 (response.searched?response.places.length+' matching catalogues out of '+response.searched+' searched · '+response.failed+' unavailable':'No catalogue coverage for these terms and area'):
 p.name+' · '+response.places.length+' results before deduplication')
 }
 if(!first)limit+=20
 coverage.textContent=reports.join(' / ')
 check(draw());refresh();across.disabled=false
 }
}
const supplierData=[
 {
  "name": "Beaumont Tiles Penrith",
  "country": "AU",
  "area": "Penrith, 2750, Sydney",
  "trade": "Tiles, bathroomware, flooring, adhesives, grout",
  "phone": "02 4721 5212",
  "email": "penrith@tile.com.au",
  "website": "https://beaumont-tiles.com.au/pages/stores/penrith"
 },
 {
  "name": "Abbey Aluminium",
  "country": "AU",
  "area": "Milperra, 2214, Sydney",
  "trade": "Aluminium windows and doors",
  "phone": "02 9771 2800",
  "email": "sales@abbeyaluminium.com.au",
  "website": "https://www.abbeyaluminium.com.au/contact-us/"
 },
 {
  "name": "Sydney Timber Supply",
  "country": "AU",
  "area": "West Gosford, 2250, Sydney",
  "trade": "Timber",
  "phone": "0440 137 068",
  "email": "info@sydneytimbersupply.com.au",
  "website": "https://sydneytimbersupply.com.au/pages/contact"
 },
 {
  "name": "BM Sydney",
  "country": "AU",
  "area": "Lidcombe, 2141, Sydney",
  "trade": "Building materials and construction supplies",
  "phone": "02 8488 1898",
  "email": "sales@bmsydney.com",
  "website": "https://www.bmsydney.com.au/contact"
 },
 {
  "name": "WBS Henderson",
  "country": "NZ",
  "area": "Henderson, Auckland, 0612",
  "trade": "Timber, hardware and building supplies",
  "phone": "09 952 6118",
  "email": "sales@wbshenderson.co.nz",
  "website": "https://wbshenderson.co.nz/contact-us"
 },
 {
  "name": "Sydney Aluminium Windows Doors",
  "country": "AU",
  "area": "Sefton, Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://ozwindow.com.au/contact-us/",
  "email": "sales@aluminiumwindowsuppliers.com.au",
  "phone": "02 8385 4553"
 },
 {
  "name": "Winlux",
  "country": "AU",
  "area": "Smithfield, 2164, Sydney",
  "trade": "Aluminium windows doors installation",
  "website": "https://winlux.com.au/",
  "email": "sales@winlux.com.au",
  "phone": "(02) 9729 1522"
 },
 {
  "name": "BetaView",
  "country": "AU",
  "area": "Brookvale, Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://betaview.com.au/",
  "email": "sales@betaview.com.au",
  "phone": "(02) 9623 5091"
 },
 {
  "name": "B&W Windows and Doors",
  "country": "AU",
  "area": "Caringbah, 2229, Sydney",
  "trade": "Aluminium windows doors installation",
  "website": "https://www.bwwindows.com.au/contact/",
  "email": "info@bwwindows.com.au",
  "phone": "(02) 9540 2500"
 },
 {
  "name": "Oriental Door & Window",
  "country": "AU",
  "area": "Regents Park, 2143, Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://www.orientaldoorwindow.com.au/contact/",
  "email": "info@orientdoorwindow.com",
  "phone": "0406 475 678"
 },
 {
  "name": "BGS Aluminium",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://www.bgsaluminium.com.au/contact",
  "email": "info@bgsaluminium.com.au",
  "phone": "0402 392 392"
 },
 {
  "name": "T&K Aluminium",
  "country": "AU",
  "area": "Yennora, 2161, Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://tkwindows.com.au/contact/",
  "email": "info@tkwindows.com.au",
  "phone": "02 8747 1461"
 },
 {
  "name": "GR Aluminium",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows",
  "website": "https://www.graluminium.com.au/contact",
  "email": "info@graluminium.com.au",
  "phone": "0420 700 700"
 },
 {
  "name": "Iwindow Glazing",
  "country": "AU",
  "area": "South Hurstville, 2221, Sydney",
  "trade": "Aluminium windows commercial residential",
  "website": "https://iwindowglazing.com.au/",
  "email": "Info@iwindowglazing.com.au",
  "phone": "0434402085"
 },
 {
  "name": "Prime Aluminium Solution",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows doors glass",
  "website": "https://primealuminiumsolution.com/contact-us/",
  "email": "info@primealuminiumsolution.com",
  "phone": "0485 756 168"
 },
 {
  "name": "HR Glass & Aluminium",
  "country": "AU",
  "area": "Liverpool, Sydney",
  "trade": "Aluminium windows doors shopfronts installation",
  "website": "https://www.hrglassaluminium.com.au/about",
  "email": "info@hrglassaluminium.com.au",
  "phone": "0478 837 494"
 },
 {
  "name": "Sydney Aluminium",
  "country": "AU",
  "area": "Wetherill Park, 2164, Sydney",
  "trade": "Aluminium windows custom",
  "website": "https://sydneyaluminium.com.au/aluminium-windows/",
  "email": "info@sydneyaluminium.com.au",
  "phone": ""
 },
 {
  "name": "Aluverse",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://www.aluverse.com.au/quote",
  "email": "Info@aluverse.com.au",
  "phone": ""
 },
 {
  "name": "MAC Windows",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://www.macwindows.com.au/",
  "email": "info@macwindows.com.au",
  "phone": ""
 },
 {
  "name": "Sydney Windows",
  "country": "AU",
  "area": "Western Sydney, Sydney",
  "trade": "Aluminium windows installation",
  "website": "https://www.sydneywindows.com.au/contact-us",
  "email": "windowsnsw@gmail.com",
  "phone": "02 96267835"
 },
 {
  "name": "New Age Window Supplier",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://newagewindowsupplier.com.au/",
  "email": "sales@newagewindowsupplier.com.au",
  "phone": ""
 },
 {
  "name": "Architectural Aluminium",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://architecturalaluminium.com.au/",
  "email": "enquiries@aasydney.com.au",
  "phone": "(02) 9625 3955"
 },
 {
  "name": "A-Tech Australia",
  "country": "AU",
  "area": "Condell Park, 2200, Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://atechaustralia.com.au/",
  "email": "sales@atechaustralia.com.au",
  "phone": ""
 },
 {
  "name": "TK Aluminium",
  "country": "AU",
  "area": "Sydney",
  "trade": "Aluminium windows doors glazing installation",
  "website": "https://www.tkaluminium.com/",
  "email": "info@tkaluminium.com",
  "phone": "0435 936 162"
 },
 {
  "name": "Tamar Windows",
  "country": "AU",
  "area": "Wetherill Park, 2164, Sydney",
  "trade": "Aluminium windows",
  "website": "https://tamarwindows.com.au/",
  "email": "sales@tamarwindows.com.au",
  "phone": "02 9729 0061"
 },
 {
  "name": "PAS Windows",
  "country": "AU",
  "area": "Penrith, Sydney",
  "trade": "Aluminium windows doors",
  "website": "https://paswindows.com.au/",
  "email": "sam@paswindows.com.au",
  "phone": "02 4732 1569"
 },
 {
  "name": "Windview Australia",
  "country": "AU",
  "area": "Penrith, 2750, Sydney",
  "trade": "Aluminium windows",
  "website": "https://www.windviewaustralia.com/",
  "email": "sales@windviewaustralia.com",
  "phone": "02 4722 3104"
 },
 {
  "name": "Penrith Glass",
  "country": "AU",
  "area": "Penrith, Sydney",
  "trade": "Aluminium windows doors glass",
  "website": "https://www.penrithglass.com.au/aluminium-doors-windows-penrith",
  "email": "info@penrithglass.com.au",
  "phone": "0430 130 130"
 }
]
