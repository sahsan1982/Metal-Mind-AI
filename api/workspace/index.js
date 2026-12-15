const {createHash}=require('node:crypto')
module.exports=async function(ctx,req){
 const end=(status,body)=>{ctx.res={status,body,headers:{'Cache-Control':'no-store','Content-Type':'application/json'}}}
 let user
 try{user=JSON.parse(Buffer.from(req.headers['x-ms-client-principal'],'base64').toString())}catch{return end(401,{})}
 if(!user?.userId||!user.userRoles?.includes('authenticated'))return end(403,{})
 const connection=process.env.MM_STORAGE
 if(!connection)return end(503,{error:'Cloud storage requires MM_STORAGE.'})
 const pk=createHash('sha256').update(user.identityProvider+':'+user.userId).digest('hex')
 try{
 const table=require('@azure/data-tables').TableClient.fromConnectionString(connection,'MetalMindBuyers')
 if(req.method==='GET'){
 const item=await table.getEntity(pk,'workspace')
 return end(200,{version:item.etag,data:JSON.parse(item.snapshot)})
 }
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return end(400,{})
 const {version,data}=req.body||{}
 if(!data||!['vendors','events','jobs','messages'].every(k=>Array.isArray(data[k])))return end(400,{})
 const snapshot=JSON.stringify(data)
 if(snapshot.length>30000)return end(413,{error:'Snapshot exceeds 30,000 characters. Export your records instead.'})
 const entity={partitionKey:pk,rowKey:'workspace',snapshot}
 if(version===null)await table.createEntity(entity)
 else if(typeof version==='string'&&version.startsWith('W/"')&&!version.includes('*'))await table.updateEntity(entity,'Replace',{etag:version})
 else return end(400,{})
 return end(200,{saved:true})
 }catch(e){
 if(e.statusCode===404&&e.code==='ResourceNotFound'&&req.method==='GET')return end(200,{version:null})
 if([409,412].includes(e.statusCode))return end(409,{error:'Backup changed. Review it before saving again.'})
 return end(503,{error:'Check the Azure storage connection and MetalMindBuyers table.'})
 }
}
