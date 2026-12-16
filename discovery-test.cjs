const assert=require('node:assert/strict')
const discover=require('./api/discover')
const fs=require('fs')
const data=require('./api/discover/catalog.json')
assert.deepEqual(JSON.parse(fs.readFileSync('site/discover.js','utf8').split('const supplierData=')[1]),data)
;(async()=>{
 const ctx={},req={headers:{'content-type':'application/json'},body:{ids:[0]}}
 global.fetch=async url=>{
 assert.equal(url,data[0].website)
 return new Response(data[0].email+' '+data[0].phone,{headers:{'content-type':'text/html'}})
 }
 await discover(ctx,req);assert.equal(ctx.res.body.checks[0].email,true)
 req.body={ids:[99]};await discover(ctx,req);assert.equal(ctx.res.status,400)
 req.body={product:'tiles',target:'AU',area:'Penrith'}
 await discover(ctx,req);assert.equal(ctx.res.status,401)
 process.env.MM_USER_ID='test';process.env.MM_PLACES_KEY='mock'
 req.headers['x-ms-client-principal']=Buffer.from(JSON.stringify({identityProvider:'github',userId:'test'})).toString('base64')
 const place=(country,formattedAddress)=>({formattedAddress,addressComponents:[{types:['country'],shortText:country}]})
 global.fetch=async()=>Response.json({places:[place('AU','Penrith, NSW'),place('GB','Penrith'),place('AU','Melbourne')]})
 await discover(ctx,req);assert.equal(ctx.res.body.places.length,1)
 req.body.pageToken='next'
 global.fetch=async(url,opt)=>{
 const payload=JSON.parse(opt.body)
 assert.equal(payload.pageSize,20)
 assert.equal(payload.pageToken,'next')
 return Response.json({places:[],nextPageToken:'last'})
 }
 await discover(ctx,req);assert.equal(ctx.res.body.nextPageToken,'last')
 console.log('Directory, lookup and geography tests passed')
})()
