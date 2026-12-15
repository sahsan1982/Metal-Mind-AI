function parseList(text){
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(s=>s.trim())
 if(!lines.length)throw Error('No materials found.')
 if(lines.length>201)throw Error('Import up to 200 items at a time.')
 const sep=lines[0].includes('\t')?'\t':lines[0].includes(';')?';':','
 const split=line=>{
 let cells=[''],quoted=false
 for(let i=0;i<line.length;i++){
 const c=line[i]
 if(c==='"'&&quoted&&line[i+1]==='"'){cells[cells.length-1]+='"';i++}
 else if(c==='"')quoted=!quoted
 else if(c===sep&&!quoted)cells.push('')
 else cells[cells.length-1]+=c
 }
 if(quoted)throw Error('Check quotation marks. Use one line per item.')
 return cells.map(s=>s.trim())
 }
 const keys=split(lines[0]).map(k=>k.toLowerCase())
 const idx=re=>keys.findIndex(k=>re.test(k))
 const title=idx(/^(product|description|material|item|name|product name)$/),qty=idx(/^(qty|quantity|amount)$/),unit=idx(/^(unit|uom|units)$/)
 return lines.slice(title>=0?1:0).map((line,i)=>{
 if(title<0){
 const m=line.match(/^([\d.]+)\s*(m²|m³|kg|tonnes?|sheets?|each|pcs|units?|mm|m)\s+(.*)$/i)
 return m?[m[3],m[1],m[2],'']:[line,'','','']
 }
 const values=split(line)
 return [values[title],values[qty],values[unit],values.map((s,k)=>[title,qty,unit].includes(k)||!s?'':(keys[k]||'Detail')+' '+s).filter(Boolean).join(' · ')]
 })
}
function schedule(rows,source){
 if(!rows.length)return notice('No rows found. Add items under the header.')
 form('Review material schedule','<small>'+h(source)+' · Confirm quantities and specifications. Uncheck items to exclude them.</small>'+rows.map(([name,q,u,s],i)=>'<article><label><input type=checkbox checked name=use value="'+i+'" onchange="this.closest(\'article\').querySelectorAll(\'input:not([type=checkbox])\').forEach(e=>e.disabled=!this.checked)"> Item '+(i+1)+'</label>'+field('n'+i,'Material','text',name)+field('q'+i,'Quantity','number',q,'required step=any min=0.000001')+field('u'+i,'Unit','text',u)+field('s'+i,'Code, dimensions and specifications','text',s,'')+'</article>').join(''),'Use selected items',(x,f)=>{
 const ids=f.getAll('use')
 if(!ids.length)return alert('Select at least one material.')
 draft=[$('ask').value,...ids.map(i=>x['q'+i]+' '+x['u'+i]+' '+x['n'+i]+' '+x['s'+i])].join('\n').trim()
 $('modal').close();$('ask').value=draft;notice('Schedule reviewed. Choose Prepare RFQ to select recipients.')
 })
}
function matches(query){
 const terms=[...new Set(query.toLowerCase().match(/[a-z]{3,}/g)||[])].filter(t=>!['and','for','the','from','need','with','please'].includes(t))
 return db.vendors.map((v,i)=>({v,i,hit:terms.filter(t=>(v.trade+' '+v.name).toLowerCase().includes(t.replace(/s$/,'')))})).sort((a,b)=>b.hit.length-a.hit.length)
}
function discovery(){
 const t=$('ask').value.trim()
 if(!t)return notice('Enter a material or location to match against saved suppliers.')
 const rows=matches(t).filter(m=>m.hit.length)
 $('chat').innerHTML='<p>'+ (rows.length?'Directory matches · check availability and compliance':'No directory matches. Add suppliers under Suppliers.')+'</p>'+rows.map(m=>'<p>'+h(m.v.name)+' · '+h(m.v.trade)+'<br>Matched '+h(m.hit.join(', '))+'</p>').join('')
}
async function backup(){
 const url='/api/workspace'
 async function request(opt){
 const res=await fetch(url,opt)
 if([401,403].includes(res.status))throw Error('Sign in with GitHub first using the footer.')
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Backup unavailable.')
 return data
 }
 try{
 const prior=await request()
 form('Account backup','<p>'+(prior.data?'Existing snapshot · '+prior.data.jobs.length+' requests. Saving replaces this account snapshot.':'No snapshot yet.')+'</p><p>This device has '+db.jobs.length+' requests. Includes local supplier details, prices and conversation history. Device records remain after logout.</p>'+(prior.data?'<button type=button id=restore>Restore to device</button>':'')+'<label><input type=checkbox required> Save these records to my signed-in account</label>','Save backup',async()=>{
 try{await request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:prior.version,data:db})});$('modal').close();notice('Account backup saved.')}catch(e){alert(e.message)}
 })
 if(prior.data)$('restore').onclick=()=>{
 if(!confirm('Replace local records with the saved snapshot? Export current records from Activity first if needed.'))return
 db=prior.data;project='';page=0;draft='';commit('Restored account backup')
 }
 }catch(e){notice(e.message)}
}
function printOrder(id){
 const p=job(id).po
 if(!p)return
 const win=window.open('','_blank')
 if(!win)return alert('Allow popups to print.')
 win.opener=null;win.document.title=id.replace('RFQ','PO')
 const title=win.document.createElement('h1');title.textContent='MetalMind  /  Purchase order'
 const body=win.document.createElement('pre');body.style='font:16px/1.8 system-ui;white-space:pre-wrap'
 body.textContent=$('letter').value+'\n\nApproved on this device '+fmt(p.approved)
 win.document.body.append(title,body);win.print()
}
