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
async function directory(s){
 const panel=$('online')
 const saved=new Set(db.vendors.map(v=>v.email.toLowerCase()))
 const hits=shortlist(s,supplierData).filter(({v,hit})=>hit.length&&!saved.has(v.email))
 panel.innerHTML='<h3>Supplier directory</h3><small>'+hits.length+' new matches from '+supplierData.length+' published profiles. Check products and delivery coverage with each supplier.</small><div id=profiles></div><div id=wider>Checking wider search availability…</div>'
 const more=$('wider')
 for(const {v,i} of hits){
 const card=document.createElement('article')
 card.innerHTML='<b>'+h(v.name)+'</b><small>'+h(v.area)+'</small><p>'+h(v.trade)+'</p>'+contacts(v)+'<div>'+h(v.email)+'</div><small id="check'+i+'">Checking published contact page…</small><button type=button>Review supplier</button>'
 card.querySelector('button').onclick=()=>vendor(-1,true,v)
 $('profiles').append(card)
 }
 let data
 try{data=await lookup({ids:hits.map(x=>x.i)})}catch{}
 if(!panel.isConnected)return
 hits.forEach(({i},k)=>{
 const c=data?.checks?.[k]
 $('check'+i).textContent=c?.state==='checked'?'Page checked '+fmt(c.checked)+' · '+(c.email?'Email found':'Confirm email')+' · '+(c.phone?'Phone found':'Confirm phone'):'Saved listing · live check unavailable. Verify details on the website.'
 })
 if(!data?.enabled){more.innerHTML='<small>'+(data?'Wider live search requires Azure setting MM_PLACES_KEY.':'Wider search unavailable.')+'</small>';return}
 more.innerHTML='<button type=button>Search Google Maps here</button><small>Shares search terms and location with Google Maps. Check supplier suitability independently.</small><div aria-live=polite></div>'
 const b=more.querySelector('button'),list=more.querySelector('div')
 b.onclick=async()=>{
 b.disabled=true;list.textContent='Searching…'
 try{
 const {places}=await lookup({product:s.product,target:s.target,area:s.area})
 list.innerHTML='<p><b>Google Maps</b> · '+places.length+' results</p>'
 for(const p of places){
 const card=document.createElement('article')
 card.innerHTML='<b>'+h(p.name)+'</b><p>'+h(p.address)+'</p><small>'+h(p.trade||'Confirm product range')+'</small>'+contacts(p)+external(p.map,'Google Maps')+(p.credits||[]).map(c=>external(c.providerUri,c.provider||'Source')||h(c.provider)).join(' ')+'<small>Confirm the quote inbox on the supplier website. Enter independently checked details.</small><button type=button>Add verified details</button>'
 card.querySelector('button').onclick=()=>vendor(-1,true)
 list.append(card)
 }
 }catch(e){list.textContent=e.message}
 finally{b.disabled=false}
 }
}
const supplierData=[
{"name":"Beaumont Tiles Penrith","country":"AU","area":"Penrith, 2750, Sydney","trade":"Tiles, bathroomware, flooring, adhesives, grout","phone":"02 4721 5212","email":"penrith@tile.com.au","website":"https://beaumont-tiles.com.au/pages/stores/penrith"},
{"name":"Abbey Aluminium","country":"AU","area":"Milperra, 2214, Sydney","trade":"Aluminium windows and doors","phone":"02 9771 2800","email":"sales@abbeyaluminium.com.au","website":"https://www.abbeyaluminium.com.au/contact-us/"},
{"name":"Sydney Timber Supply","country":"AU","area":"West Gosford, 2250, Sydney","trade":"Timber","phone":"0440 137 068","email":"info@sydneytimbersupply.com.au","website":"https://sydneytimbersupply.com.au/pages/contact"},
{"name":"BM Sydney","country":"AU","area":"Lidcombe, 2141, Sydney","trade":"Building materials and construction supplies","phone":"02 8488 1898","email":"sales@bmsydney.com","website":"https://www.bmsydney.com.au/contact"},
{"name":"WBS Henderson","country":"NZ","area":"Henderson, Auckland, 0612","trade":"Timber, hardware and building supplies","phone":"09 952 6118","email":"sales@wbshenderson.co.nz","website":"https://wbshenderson.co.nz/contact-us"}
]
