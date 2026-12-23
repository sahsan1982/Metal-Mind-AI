const sources=require('./sources')
const catalog=require('./catalog.json')
const cache=new Map()
async function check(item){
 const old=cache.get(item.website)
 if(old&&Date.now()-old.time<900000)return old.value
 const value=read(item).catch(()=>({state:'unavailable'}))
 cache.set(item.website,{time:Date.now(),value})
 return value
}
async function read(item){
 const r=await fetch(item.website,{redirect:'error',signal:AbortSignal.timeout(5000),headers:{accept:'text/html'}})
 if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error()
 let html=''
 for await(const chunk of r.body){
 html+=Buffer.from(chunk).toString()
 if(html.length>1500000)break
 }
 const lower=html.toLowerCase().replace(/&#64;|%40/g,'@')
 return {checked:new Date().toISOString(),state:'checked',email:lower.includes(item.email),phone:!!item.phone&&lower.replace(/\D/g,'').includes(item.phone.replace(/\D/g,''))}
}
module.exports=async function(ctx,req){
 const send=(status,body)=>{ctx.res={status,body,headers:{'Cache-Control':'no-store','Content-Type':'application/json'}}}
 if(!req.headers['content-type']?.startsWith('application/json'))return send(400,{})
 const {ids,product,target,area}=req.body||{}
 if(Array.isArray(ids)){
 if(ids.length>20||!ids.every(n=>Number.isInteger(n)&&catalog[n]))return send(400,{})
 return send(200,{checks:await Promise.all(ids.map(i=>check(catalog[i]))),enabled:!!process.env.MM_PLACES_KEY,web:!!process.env.MM_BRAVE_KEY})
 }
 if(typeof product!=='string'||!product.trim()||product.length>100||typeof area!=='string'||area.length>100||typeof target!=='string'||!/^[A-Z]{2}$/.test(target))return send(400,{})
 if(req.body.source==='catalogues')return send(200,await sources.catalogues({product,target,area,global:req.body.global===true}))
 let user
 try{user=JSON.parse(Buffer.from(req.headers['x-ms-client-principal'],'base64').toString())}catch{return send(401,{})}
 if(!process.env.MM_USER_ID||user?.userId!==process.env.MM_USER_ID||user.identityProvider!=='github')return send(403,{})
 if(req.body.source==='web'){
 if(!process.env.MM_BRAVE_KEY)return send(503,{})
 try{return send(200,await sources.web(req.body))}catch{return send(502,{})}
 }
 if(!process.env.MM_PLACES_KEY)return send(503,{})
 const token=req.body.pageToken
 if(token!==undefined&&(typeof token!=='string'||token.length>4096))return send(400,{})
 const region=new Intl.DisplayNames(['en'],{type:'region'})
 try{
 const res=await fetch('https://places.googleapis.com/v1/places:searchText',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9500),headers:{'Content-Type':'application/json','X-Goog-Api-Key':process.env.MM_PLACES_KEY,'X-Goog-FieldMask':'nextPageToken,places.id,places.displayName,places.formattedAddress,places.addressComponents,places.websiteUri,places.internationalPhoneNumber,places.googleMapsUri,places.primaryTypeDisplayName,places.attributions'},body:JSON.stringify({textQuery:[product,'suppliers',area,region.of(target)].join(' '),languageCode:'en',pageSize:20,...(token?{pageToken:token}:{})})})
 if(!res.ok)return send(res.status===429?429:502,{})
 const {places:items=[],nextPageToken}=await res.json()
 const clean=s=>s.toLowerCase().replace(/[^\p{L}\d]/gu,' ')
 const matches=items.filter(p=>p.addressComponents?.some(a=>a.types.includes('country')&&a.shortText===target)&&(!area||(' '+clean(p.formattedAddress||'')+' ').includes(' '+clean(area)+' ')))
 return send(200,{nextPageToken,places:matches.map(p=>({id:p.id,name:p.displayName?.text,address:p.formattedAddress,phone:p.internationalPhoneNumber,website:p.websiteUri,map:p.googleMapsUri,trade:p.primaryTypeDisplayName?.text,credits:p.attributions}))})
 }catch{return send(502,{})}
}
