const assert=require('node:assert/strict')
const {catalogues,web}=require('./api/discover/sources')
;(async()=>{
 let calls=0
 global.fetch=async url=>{
 calls++
 assert.equal(url.searchParams.get('q'),'porcelain tiles')
 if(url.hostname==='www.ambertiles.com.au')throw Error()
 return Response.json({resources:{results:{products:[{url:'/products/tile',title:'Porcelain tile'},{url:'https://example.org/products/x',title:'ignore'}]}}})
 }
 const req={target:'AU',area:'Penrith',product:'30 boxes porcelain tiles'}
 const r=await catalogues(req)
 assert.deepEqual([r.searched,r.failed,r.places.length],[3,1,2])
 assert.equal(r.places[0].links.length,1)
 await catalogues(req);assert.equal(calls,4)
 assert.equal((await catalogues({...req,target:'NZ'})).searched,0)
 global.fetch=async url=>{
 assert.equal(new URL(url).searchParams.get('offset'),'1')
 return Response.json({web:{results:[{url:'https://example.org/supplier',title:'Trade'},{url:'javascript:x'}]},query:{more_results_available:true}})
 }
 const page=await web({...req,offset:1})
 assert.equal(page.places.length,1);assert.equal(page.more,true)
 console.log('Source tests passed')
})()
