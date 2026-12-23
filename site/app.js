'use strict'
const $=id=>document.getElementById(id)
const h=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

const key='metal.workspace.1'
let raw=localStorage.getItem(key),db=JSON.parse(raw)||{vendors:[],jobs:[],events:[],messages:[]}
let page=0,project='',draft='',active='',busy=false
const tabs=['Overview','RFQs & follow-ups','Supplier search','Quote comparison','Orders','Activity']
const fmt=t=>new Date(t).toLocaleString('en-AU')
const job=id=>db.jobs.find(j=>j.id===id)
const due=r=>r.sent&&!r.offer&&!r.closed&&r.next<=Date.now()
const cents=v=>Math.round(Number(v)*100)
const total=q=>q.goods+q.delivery+q.gst
const date=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
const rank=j=>j.rows.filter(r=>r.offer&&!r.closed).sort((a,b)=>total(a.offer)-total(b.offer))
function notice(t=''){$('note').textContent=t;$('note').hidden=!t}
function commit(event){
 if(localStorage.getItem(key)!==raw){alert('Another tab changed the workspace. Reload to continue.');location.reload();return}
 db.events.unshift({time:Date.now(),event})
 const next=JSON.stringify(db)
 try{localStorage.setItem(key,next)}catch{alert('Storage unavailable. Change not saved.');location.reload();return}
 raw=next;$('modal').close();render()
}
function link(label,fn,primary=false){return '<button class="'+(primary?'primary':'')+'" onclick="'+fn+'">'+h(label)+'</button>'}
function field(name,label,type='text',value='',extra='required'){
 return '<label>'+h(label)+'<input name="'+name+'" type="'+type+'" value="'+h(value)+'" '+extra+'></label>'
}
function form(title,body,submit,fn){
 const m=$('modal')
 m.innerHTML='<form><h2>'+h(title)+'</h2>'+body+'<button class=primary>'+h(submit)+'</button><button type=button onclick="$(\'modal\').close()">Cancel</button></form>'
 m.querySelector('form').onsubmit=e=>{e.preventDefault();let f=new FormData(e.target);fn(Object.fromEntries(f),f)}
 m.showModal()
}
function go(n){if($('ask'))draft=$('ask').value;page=n;active='';notice();render()}
function render(){
 $('tabs').innerHTML=tabs.map((t,i)=>'<button class="'+(page===i?'active':'')+'" onclick="go('+i+')">'+icon(i)+t+'</button>').join('')
 const all=db.jobs.filter(j=>!project||project===j.project)
 $('locale').textContent='Delivery · '+countryName(homeRegion())
 const filter='<select aria-label="Project" onchange="project=this.value;render()"><option value="">All projects</option>'+[...new Set(db.jobs.map(j=>j.project))].map(n=>'<option '+(project===n?'selected':'')+'>'+h(n)+'</option>').join('')+'</select>'
 const subtitles=['Find suppliers, issue RFQs and compare commercial and compliance details.','Review drafts, record responses and track supplier reminders.','Search across countries or add a supplier to your directory.','Compare delivered costs, lead times, certificates and exclusions.','Approved orders and delivery progress.','Decision history and changes on this device.']
 let body='<div class=row><h1>'+(page===0?'Procurement, with a global view.':tabs[page])+'</h1>'+([1,3,4].includes(page)?filter:'')+'</div><p class=muted>'+subtitles[page]+'</p>'
 if(page===0)body+=overview(db.jobs)+desk()+pipeline(db.jobs)
 if([1,3,4].includes(page)){
 let list=page===4?all.filter(j=>j.po):page===3?all.filter(j=>j.rows.some(r=>r.offer)):all
 body+=link('Create RFQ','go(2)',true)+overview(all)+(list.map(card).join('')||'<article>No records to show yet.</article>')
 }else if(page===2){
 body+=desk()+'<div class=row><h2>Supplier directory</h2>'+link('Add supplier','vendor()',true)+'</div><input placeholder="Search by trade, name or location" oninput="filterV(this.value)"><div id=directory></div>'
 }else if(page===5)body+='<div class=row><h2>Local activity</h2>'+link('Export records','exportData()')+'</div>'+db.events.map(e=>'<article><small>'+fmt(e.time)+'</small><p>'+h(e.event)+'</p></article>').join('')+'<h2>Conversations</h2>'+db.messages.map(m=>'<pre>'+h(m)+'</pre>').join('')
 $('view').innerHTML=body
 if(page===2)filterV('')
 $('tabs').querySelector('.active').scrollIntoView({block:'nearest',inline:'nearest'})
}
function desk(){
 return `<section><span class=tag>Sourcing assistant</span>
 <h2>What materials do you need?</h2>
 <div id=chat>${db.messages.slice(-4).map(m=>'<p>'+h(m)+'</p>').join('')}</div>
 <div class=box><textarea id=ask aria-label="Request" placeholder="I need 240 m² of porcelain tiles in Blacktown by Friday…">${h(draft)}</textarea>
 <div class=row><div>${link('Guided request','requirements()')} ${link('◉ Voice','voice()')} ${link('Import list','$(\'file\').click()')}</div>
 <input hidden type=file id=file accept=".txt,.csv" onchange="loadList(this)">
 <div>${link(busy?'Thinking…':'Ask assistant','assist()')} ${link('Find suppliers →','discovery()',true)}</div></div></div>
 <p>Import CSV with Material, Quantity and Unit columns or enter a request above.</p>
 ${['Show orders','Show suppliers','Compare quotes'].map(t=>'<button class=chip onclick="command(this.textContent)">'+t+'</button>').join('')}</section>`
}
async function loadList(el){const f=el.files[0];if(!f)return;if(f.size>30000)return notice('Choose a text or CSV list under 30 KB.')
 try{schedule(parseList(await f.text()),f.name)}catch(e){notice(e.message)}finally{el.value=''}}
function voice(){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!R)return notice('Dictation unavailable. Type your request.')
 const r=new R(),target=$('ask');r.lang='en-AU';r.onresult=e=>{target.value+=' '+e.results[0][0].transcript};r.onerror=()=>notice('Check microphone access or type instead.');r.onstart=()=>notice('Listening…');r.onend=()=>{if($('note').textContent==='Listening…')notice()};r.start()
}
function command(t){$('ask').value=t;assist()}
async function assist(){
 if(busy)return
 const t=$('ask').value.trim();if(!t)return notice('Enter a question first.')
 if(/^show (orders|suppliers)|^compare quotes/i.test(t)){ $('ask').value='';return go(/order/i.test(t)?4:/suppl/i.test(t)?2:3)}
 draft=t
 if(/^(i need|we need|buy )/i.test(t))return requirements()
 let reply
 if(/\b(find|match|search|source|contact|request|send|get)\b.*\b(suppliers?|quotes?|quotations?|rfqs?)\b/i.test(t))return discovery()
 if(/^(prepare|create|draft) (an? )?(rfq|request for quot)/i.test(t))return discovery()
 if(/^(what|which|show|list).*?(follow.up|overdue)/i.test(t)){
 reply=db.jobs.filter(j=>!j.po&&!j.closed).flatMap(j=>j.rows.filter(due).map(r=>j.id+' · '+r.name)).join('\n')||'No overdue supplier replies recorded.'
 draft=''
 }else{
 busy=true;notice('Checking assistant…')
 try{
 const response=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t,history:db.messages.slice(-4)})})
 if(!response.ok)throw Error()
 reply=(await response.json()).answer
 }catch{reply='Cloud AI unavailable. Check sign-in and Azure configuration. You can still prepare a request, select suppliers and review email drafts.'}
 finally{busy=false;notice()}
 }
 db.messages.push('You · '+t,'MetalMind · '+reply);commit('Assistant question')
}
function filterV(t){
 $('directory').innerHTML=db.vendors.map((v,i)=>Object.values(v).join(' ').toLowerCase().includes(t.toLowerCase())?'<article><h3>'+h(v.name)+'</h3>'+h(v.email)+'<p>'+h(v.trade)+'</p>'+contacts(v)+'<p>'+h(v.country?countryName(v.country)+' · '+v.area:'Location needed')+'</p>'+link('Edit','vendor('+i+')')+'</article>':'').join('')||'<article>Add a supplier or try a different search.</article>'
}
function vendor(i=-1,back=false,entry=null){
 const v=entry||db.vendors[i]||{}
 form('Supplier details',field('name','Business name','text',v.name)+field('email','Quote inbox','email',v.email)+field('phone','Business phone','tel',v.phone,'')+field('website','Website','url',v.website,'')+field('trade','Products supplied','text',v.trade||'')+countryBox('country','Supplier country',v.country||(back?searchState.target:'AU'))+field('area','Cities, suburbs or postcodes served (comma separated)','text',v.area||(back?searchState.area:''),'')+(entry?'<label><input required type=checkbox> I checked this supplier and quote inbox.</label>':'')+'<small>Existing requests retain original contact details.</small><p></p>','Save supplier',x=>{
 if(db.vendors.some((a,k)=>k!==i&&a.email.toLowerCase()===x.email.toLowerCase()))return alert('Email already saved.')
 if(i<0)db.vendors.push(x);else db.vendors[i]=x
 commit('Saved supplier '+x.name);if(back)results()
 })
}
function prepare(selected){
 if(!selected.length)return
 const criteria={...searchState}
 const req=intake?.draft===draft?intake:null
 if(selected.length>Number(criteria.cap||100))return alert('Reduce the number of recipients or edit your search limit.')
 form('3 of 3 · Review request','<label>Materials and specifications<textarea name=text required '+(req?'readonly':'')+'>'+h(draft)+'</textarea></label>'+field('project','Project','text',project)+field('site','Delivery address','text',req?.city||'')+field('deadline','Quote deadline','date','','required min="'+date()+'"')+field('document','Drawing or schedule link (optional, internal only)','url','','')+field('hours','Reminder interval in hours','number',48,'required min=1 max=720')+'<b>Selected recipients</b><p>'+h(locationText(criteria))+'</p>'+selected.map(v=>'<p>'+h(v.name+' · '+v.email)+'</p>').join('')+'<button type=button onclick="results()">Change suppliers</button><p></p>','Create request',(x,f)=>{
 if(req&&criteria.home!==req.delivery)return alert('Use the delivery country in your guided request. Choose International for overseas suppliers.')
 if(req&&x.text!==draft)return alert('Update the guided request first so its quantity and terms stay consistent.')
 if(req&&x.deadline>req.needed)return alert('Quote deadline must be on or before delivery.')
 x.request=req;x.currency=baseCurrency(criteria.home);x.created=date()
 const rows=selected.map(v=>({...v,history:[]}));x.sourcing=criteria
 if(!rows.length)return alert('Choose at least one supplier.')
 delete x.to;const id='RFQ-'+(1001+db.jobs.length)
 db.jobs.unshift({...x,id,rows});draft='';project=x.project;intake=null;page=1;commit(id+' created for '+project)
 })
}
function card(j){
 if(!/^RFQ-[0-9]+$/.test(j.id))return ''
 const id="'"+j.id+"'"
 let body='<article><div class=row><small>'+j.id+' · '+h(j.project)+'</small><span class=pill>'+h(step(j))+'</span></div><small>'+h(j.sourcing?locationText(j.sourcing):'')+'</small><pre>'+h(j.text)+'</pre><p>'+h(j.site)+'</p>'
 body+='<small>Response deadline · '+h(j.deadline)+'</small>'+external(j.document,'Project document')+compare(j)
 if(j.po){
 const p=j.po
 return body+'<h3>'+h(p.name)+' · '+h(amount(p.offer))+'</h3>'+link('View PO','purchase('+id+')')+link('Update delivery','track('+id+')')+'<p>'+h(p.notes)+'</p></article>'
 }
 body+=link(j.closed?'Reopen RFQ':'Close RFQ','toggleRequest('+id+')')
 if(j.closed)return body+'</article>'
 return body+'<div class=grid>'+[...rank(j),...j.rows.filter(r=>!r.offer||r.closed)].map(r=>{
 const i=j.rows.indexOf(r),a=id+','+i,q=r.offer
 let info='<article><h3>'+h(r.name)+'</h3><small>'+h(r.email)+'</small><p></p>'
 if(r.outbox?.length)info+='<details><summary>Sent drafts ('+r.outbox.length+')</summary>'+r.outbox.map(m=>'<small>'+fmt(m.at)+' · '+h(m.subject)+'</small><pre>'+h(m.body)+'</pre>').join('')+'</details>'
 if(r.closed)return info+'Declined</article>'
 if(q)info+='<h3>'+h(amount(q))+'</h3>Supply '+amount(q,q.goods)+'<br>Freight '+amount(q,q.delivery)+'<br>Tax '+amount(q,q.gst)+'<p>'+h(q.days)+' days · valid to '+h(q.expiry)+'</p><b>'+h(q.ref)+'</b><p>'+h(q.scope)+'</p>'+link('Negotiate','mail('+a+',2)')+link('Review order','purchase('+a+')',true)+'<details><summary>Previous offers ('+r.history.length+')</summary>'+r.history.map(o=>'<p>'+h(o.ref)+' · '+h(amount(o))+' · '+h(o.scope)+'</p>').join('')+'</details>'
 else info+=(r.sent?'<p class="pill '+(due(r)?'late':'')+'">Follow up '+fmt(r.next)+'</p>':'')+link(r.sent?'Follow up':'Draft RFQ','mail('+a+','+(r.sent?1:0)+')')+link('Declined','decline('+a+')')
 return info+link(q?'Record revision':'Enter quote','quote('+a+')')+'</article>'
 }).join('')+'</div></article>'
}
function toggleRequest(id){const j=job(id);j.closed=!j.closed;commit(id+(j.closed?' closed':' reopened'))}
function decline(id,i){if(confirm('Mark supplier as declined and stop reminders?')){job(id).rows[i].closed=true;commit(id+' · '+job(id).rows[i].name+' declined')}}
function mail(id,i,type){
 const j=job(id),r=j.rows[i],subject=['Quotation request','Quotation reminder','Request for revised offer'][type]+' · '+id
 const msg='Hello '+r.name+',\n\n'+['Please quote for','Following up on our request for','Please confirm your best revised price and delivery terms for'][type]+':\n'+j.text+'\n\nDelivery to '+j.site+'. Please respond by '+j.deadline+' with supply, currency, freight, taxes, lead time, exclusions, warranty, validity and supporting compliance documents.\n\nThank you.'
 compose(r.email,subject,msg,()=>{r.lastMessage=$('letter').value;r.sentAt=Date.now();(r.outbox??=[]).push({subject,body:r.lastMessage,at:r.sentAt});r.sent=true;r.next=Date.now()+j.hours*3600000;commit(subject+' · marked sent to '+r.email)})
}
function compose(email,subject,msg,fn,locked=false){
 form(subject,'<p>'+h(email)+'</p><textarea style="height:230px" id=letter '+(locked?'readonly':'')+'>'+h(msg)+'</textarea><p><a id=openMail>Open email app ↗</a> · <a href="#" id=download>Save text</a></p><label><input type=checkbox required> I sent this message separately</label>','Record as sent',fn)
 const approve=document.createElement('label')
 approve.innerHTML='<input required type=checkbox> Approve this draft and recipient for email'
 const open=$('openMail')
 open.before(approve)
 const box=approve.querySelector('input')
 const refresh=()=>{const body=$('letter').value;$('openMail').href='mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);$('download').download='MetalMind.txt';$('download').href='data:text/plain;charset=utf-8,'+encodeURIComponent(body)}
 const sent=$('modal').querySelector('form > label input');const reset=()=>{sent.checked=false;box.checked=false;open.removeAttribute('href');open.textContent='Approve to open email app'}
 box.onchange=()=>{if(!box.checked)return reset();refresh();open.textContent='Open email app ↗'}
 $('letter').oninput=()=>{refresh();reset()};refresh();reset()
}
function quote(id,i){
 const r=job(id).rows[i],q=r.offer||{}
 const price=(k,l)=>field(k,l,'number',q[k]===undefined?'':q[k]/100,'required min=0 max=999999999 step=.01')
 form('Offer from '+r.name,field('ref','Quotation number and version')+quoteDetails(job(id),q)+price('goods','Supply total excluding tax')+price('delivery','Freight excluding tax')+price('gst','Tax or GST as quoted')+field('days','Lead time in days','number',q.days,'required min=0')+field('expiry','Valid until','date',q.expiry)+field('scope','Terms, exclusions and compliance evidence','text',q.scope),'Save offer',x=>{
 for(const k of ['goods','delivery','gst'])x[k]=cents(x[k])
 if(!x.goods)return alert('Enter the quoted supply cost.')
 if(r.offer)r.history.push(r.offer);r.offer=x;commit(id+' · '+r.name+' · '+x.ref+' '+amount(x))
 })
}
function purchase(id,i){
 const j=job(id),r=j.po||j.rows[i],q=r.offer,num=id.replace('RFQ','PO')
 const msg=[num,j.project,r.name,r.email,j.text,'Deliver to '+j.site,'Quote '+q.ref+' valid until '+q.expiry,q.scope,q.payment||'Terms unconfirmed',q.cert||'Evidence unconfirmed','Lead time '+q.days+' days','Supply '+amount(q,q.goods),'Freight '+amount(q,q.delivery),'Tax '+amount(q,q.gst),'Total '+amount(q),'Please confirm receipt and delivery date.'].join('\n')
 if(j.po){
 compose(r.email,num,msg,()=>{if(j.po.status==='Approved')j.po.status='Sent';commit(num+' marked sent')},true)
 const print=document.createElement('button');print.type='button';print.textContent='Print / PDF';print.onclick=()=>printOrder(id);$('letter').after(print);return
 }
 if(q.origin!=='Supplier quote'||q.conform==='Mismatch'||+q.minimum>+j.request?.qty)return notice('Confirm the supplier quote and resolve estimates, compliance mismatches or minimum quantities before ordering.')
 if(q.expiry<date())return notice('This quote expired. Record a revised offer first.')
 form('Purchase review','<pre>'+h(msg)+'</pre><label><input required type=checkbox> I reviewed the scope, evidence and price and have authority to approve. This records a local decision only.</label>','Approve and prepare PO',()=>{
 if(j.po||q.expiry<date())return
 j.po={...r,status:'Approved',approved:Date.now()};page=4;commit(num+' approved · '+r.name+' '+h(amount(q)));purchase(id)
 })
}
function track(id){
 const p=job(id).po
 form('Order progress','<select name=status>'+['Approved','Sent','Confirmed','In production','Dispatched','Part delivered','Delayed','Delivered','Disputed','Completed'].map(s=>'<option '+(s===p.status?'selected':'')+'>'+s+'</option>').join('')+'</select>'+field('notes','ETA, tracking reference or delivery notes','text',p.notes,''),'Update',x=>{Object.assign(p,x);commit(id+' · '+x.status+' '+x.notes)})
}
function exportData(){const a=document.createElement('a');a.download='MetalMind-records.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
render()
