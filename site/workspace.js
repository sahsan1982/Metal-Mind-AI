const paths=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M6 3h9l4 4v14H6zM9 11h7M9 15h7','M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6','M4 20V9M11 20V4M18 20v-7','M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10','M2 12h5l4-9 4 18 3-9h4']
function icon(i){return '<svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>'}
function homeRegion(){
 const lang=new Intl.Locale(navigator.language).region
 return localStorage.mmCountry||(countries.includes(lang)?lang:'AU')
}
function baseCurrency(country){
 return ({AU:'AUD',NZ:'NZD',GB:'GBP',US:'USD',IN:'INR',CN:'CNY',CA:'CAD',JP:'JPY',BD:'BDT',SG:'SGD',AE:'AED',HK:'HKD',ZA:'ZAR',MY:'MYR',CH:'CHF',PH:'PHP',PK:'PKR'})[country]||('AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ').includes(country)?'EUR':'USD')
}
function amount(q,n=total(q)){return String(q.currency||'AUD').replace(/[^A-Z]/g,'').slice(0,3)+' '+(n/100).toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2})}
function step(j){
 if(j.po)return j.po.status
 if(j.closed)return 'Closed'
 if(j.rows.some(due))return 'Follow-up due'
 if(j.rows.some(r=>r.offer))return 'Quotes received'
 if(j.rows.every(r=>r.closed))return 'Declined'
 return j.rows.some(r=>r.sent)?'Awaiting reply':'Draft'
}
function overview(all){
 const labels=['Open RFQs','Saved suppliers','Quote responses','Follow-ups due']
 const pending=all.filter(j=>!j.po&&!j.closed)
 const values=[pending.filter(j=>j.rows.some(r=>!r.closed)).length,db.vendors.length,all.flatMap(j=>j.rows).filter(r=>r.offer).length,pending.flatMap(j=>j.rows).filter(due).length]
 return '<div class="grid stats">'+labels.map((x,i)=>'<article><small>'+x+'</small><div class=metric>'+values[i]+'</div></article>').join('')+'</div>'
}
function pipeline(all){
 return '<div class=row><h2>Recent RFQs</h2>'+link('Manage requests','go(1)')+'</div><div class=tablebox><table><thead><tr><th>RFQ</th><th>Material</th><th>Delivery</th><th>Responses</th><th>Status</th></tr></thead><tbody>'+(
 all.slice(0,5).map(j=>'<tr><td>'+h(j.id)+'<small>'+h(j.project)+'</small></td><td>'+h(j.text.slice(0,95))+'</td><td>'+h(j.site)+'<small>'+h(countryName(j.sourcing?.home))+'</small></td><td>'+j.rows.filter(r=>r.offer).length+' / '+j.rows.length+'</td><td><span class=pill>'+h(step(j))+'</span></td></tr>').join('')||'<tr><td colspan=5 class=muted>No RFQs yet. Describe a material above to start sourcing.</td></tr>')+'</tbody></table></div>'
}
function requirements(){
 draft=$('ask').value.trim()
 const m=draft.match(/([\d.]+)\s*(tonnes?|kg|m³|m²|sheets?|pieces?|units?|boxes|coils?)\b/i)
 form('What do you need delivered?',field('material','Material or product','text',draft)+
 '<div class=formgrid>'+field('qty','Quantity','number',m?.[1]||'','required min=".000001" step=any')+field('unit','Unit','text',m?.[2]||'')+'</div>'+
 field('grade','Grade, size or specification','text','','placeholder="Enter flexible if alternatives are acceptable" required')+
 countryBox('delivery','Delivery country',homeRegion())+field('city','City or site')+field('needed','Required by','date','','required min="'+date()+'"')+
 field('standards','Certifications and standards','text','','required placeholder="Enter none if not applicable"')+field('terms','Budget, alternatives or payment preferences','text','',''),'Find suppliers',x=>{
 const q=x.qty+' '+x.unit
 draft=[x.material,(m&&m[0]===q?'':'Quantity '+q),'Specification '+x.grade,'Deliver to '+x.city+', '+countryName(x.delivery)+' by '+x.needed,'Standards '+x.standards,x.terms].filter(Boolean).join('\n')
 $('ask').value=draft
 intake={...x,draft}
 discovery()
 })
}
let intake
function compare(j){
 const rows=rank(j)
 if(!rows.length)return ''
 const allowed=r=>r.offer.expiry>=date()&&r.offer.origin==='Supplier quote'&&r.offer.conform!=='Mismatch'&&!(+r.offer.minimum>+j.request?.qty)
 const eligible=rows.filter(allowed)
 const groups=[...new Set(eligible.map(r=>r.offer.currency||'AUD'))]
 const reviewed=eligible.filter(r=>r.offer.conform==='Reviewed'&&r.offer.cert)
 const evidence=reviewed.length?'<p>Buyer-reviewed evidence · '+reviewed.map(r=>h(r.name)).join(', ')+'</p>':'<p>No eligible offer has a buyer-reviewed evidence reference.</p>'
 const notes=groups.map(c=>{
 const a=eligible.filter(r=>(r.offer.currency||'AUD')===c)
 const fastest=[...a].sort((x,y)=>x.offer.days-y.offer.days)[0]
 return '<p>Lowest delivered in '+c+' · <b>'+h(a[0].name)+'</b> '+h(amount(a[0].offer))+'<br>Shortest lead time · '+h(fastest.name)+' ('+h(fastest.offer.days)+' days)</p>'
 }).join('')
 return '<h3>Offer analysis</h3>'+evidence+(notes||'<p>No current comparable offers.</p>')+'<small>Totals include freight and quoted tax. Each currency is compared separately. Check all exclusions, lead times and evidence.</small><div class=tablebox><table><thead><tr>'+['Supplier','Supply / unit','Freight + tax','Delivered','Lead time','Evidence','Terms / MOQ','Check before ordering'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>{
 const q=r.offer
 const flags=[q.expiry<date()?'Expired':'',q.origin!=='Supplier quote'?'Unconfirmed price':'',q.conform==='Mismatch'?'Mismatch':'',!q.payment?'Missing terms':'',!q.cert?'Missing evidence':'',!q.minimum?'Minimum unknown':'',+q.minimum>+j.request?.qty?'Below minimum':'',/100%|prepaid|upfront/i.test(q.payment||'')?'Advance payment':'',q.conform!=='Reviewed'?'Compliance unverified':''].filter(Boolean)
 return '<tr><td>'+h(r.name)+'<small>'+h(q.origin||'Unverified entry')+' · '+h(q.received||'Date unknown')+'</small></td><td>'+h(amount(q,q.goods))+'<small>'+(j.request?h(amount(q,q.goods/j.request.qty))+' per '+h(j.request.unit):'Quantity unspecified')+'</small></td><td>'+h(amount(q,q.delivery))+' + '+h(amount(q,q.gst))+'</td><td>'+h(amount(q))+'</td><td>'+h(q.days)+' days</td><td>'+h(q.conform||'Unverified')+'<small>'+h(q.cert)+'</small>'+external(q.source,'Source')+'</td><td>'+h(q.payment||'—')+'<small>MOQ '+h(q.minimum||'—')+'</small></td><td>'+h(flags.join(' · ')||'Review scope')+'</td></tr>'
 }).join('')+'</tbody></table></div>'
}
function quoteDetails(j,q){
 const select=(name,label,choices,val)=>'<label>'+label+'<select name="'+name+'">'+choices.map(t=>'<option '+(t===val?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'
 return select('currency','Quote currency',Intl.supportedValuesOf('currency'),q.currency||j.currency||'AUD')+
 select('origin','Price source',['Unverified entry','Supplier quote','Estimate'],q.origin)+field('received','Source date','date',date(),'required max="'+date()+'"')+field('source','Link to quote or supporting document','url',q.source,'')+
 field('minimum','Minimum order in requested units','number',q.minimum,'step=any min=0')+field('payment','Payment terms','text',q.payment,'')+field('cert','Certifications or evidence reference','text',q.cert,'')+select('conform','Compliance assessment',['Unverified','Supplier claim','Reviewed','Mismatch'],q.conform)
}
