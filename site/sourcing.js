const countries='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ')
const region=new Intl.DisplayNames(['en-AU'],{type:'region'})
const countryName=code=>countries.includes(code)?region.of(code):''
countries.sort((a,b)=>countryName(a).localeCompare(countryName(b)))
let searchState
function optionsFor(current,term='',except=''){
 const q=term.trim().toLowerCase()
 return '<option value="">Select country</option>'+countries.filter(c=>c!==except&&(!q||countryName(c).toLowerCase().includes(q)||c.toLowerCase()===q)).map(c=>'<option value="'+c+'" '+(c===current?'selected':'')+'>'+h(countryName(c))+'</option>').join('')
}
function countryBox(key,title,current){
 return '<div class=country><small>'+title+'</small><input type=search aria-label="Filter '+title+'" placeholder="Type to filter countries" oninput="filterCountry(this)"><select required name="'+key+'" aria-label="'+title+'">'+optionsFor(current)+'</select></div>'
}
function filterCountry(input){
 const s=input.nextElementSibling
 s.innerHTML=optionsFor(s.value,input.value,s.name==='target'?$('modal').querySelector('[name=home]').value:'')
 if(s.options.length===2)s.selectedIndex=1
 s.dispatchEvent(new Event('change'))
}
function locationText(s){return s.scope==='Global'?'Global · delivery in '+countryName(s.home):s.scope+' · '+[s.area,countryName(s.target)].filter(Boolean).join(', ')}
function discovery(prior){
 draft=$('ask').value.trim()
 if(!draft)return notice('Describe the materials and quantity first.')
 const initial=prior||{home:intake?.draft===draft?intake.delivery:homeRegion(),scope:'Global',area:'',target:'',product:draft.split('\n')[0].replace(/^(please )?(find|search|match) (me )?(suppliers? )(for )?/i,'').split(/\s+(?:delivered to|for delivery|to|in|by)\s+/i)[0].slice(0,100)}
 const choices=[['Global','All directory countries, with nearby options first'],['Local','Search a city, suburb or postcode'],['National','Anywhere in the project country'],['International','Choose a different supplier country']]
 form('Where should we look for suppliers?', '<small>1 of 3 · Sourcing preferences</small>'+field('product','Product search terms','text',initial.product,'required maxlength=100')+field('cap','Maximum suppliers to contact','number',initial.cap||20,'required min=1 max=100')+countryBox('home','Project country',initial.home)+choices.map(([scope,desc])=>'<label class=scope><input required type=radio name=scope value="'+scope+'" '+(initial.scope===scope?'checked':'')+'><span><b>'+scope+'</b><br>'+desc+'</span></label>').join('')+'<div id=locality>'+field('area','City, suburb or postcode','text',initial.area)+'</div><div id=foreign>'+countryBox('target','Supplier country',initial.target)+'</div>','Search suppliers',x=>{
 if(!x.product.trim()||x.scope==='Local'&&!x.area.trim())return alert('Complete the search details.')
 localStorage.mmCountry=x.home;searchState={...x,area:x.scope==='Local'?x.area.trim():'',target:x.scope==='International'?x.target:x.home}
 results()
 })
 const f=$('modal').querySelector('form'),fields=f.elements
 if(intake?.draft===draft){
 fields.home.querySelectorAll('option').forEach(o=>o.disabled=o.value!==intake.delivery)
 fields.home.previousElementSibling.disabled=true
 }
 function change(){
 const mode=fields.scope.value
 $('locality').hidden=fields.area.disabled=mode!=='Local'
 $('foreign').hidden=fields.target.disabled=mode!=='International'
 fields.target.innerHTML=optionsFor(fields.target.value,$('foreign').querySelector('input').value,fields.home.value)
 }
 fields.home.onchange=change
 f.querySelectorAll('input[type=radio]').forEach(el=>el.onchange=change)
 change()
}
function norm(t){return String(t||'').trim().toLowerCase().replace(/\s+/g,' ')}
function queryWords(s){return [...new Set(norm(s.product).match(/[\p{L}\d]+/gu)||[])].filter(w=>w.length>1&&!/^\d+$/.test(w)&&!['for','the','of','and','need','with','please','sheets','boxes','units','kg','to'].includes(w))
}
function shortlist(s,source=db.vendors){
 const words=queryWords(s)
 return source.map((v,i)=>{
 const terms=norm(v.trade).split(/[^\p{L}\d]+/u).map(k=>k.replace(/s$/,''))
 const hit=words.filter(w=>terms.includes(w.replace(/s$/,'')))
 return {v,i,hit}
 }).filter(({v})=>(s.scope==='Global'?countries.includes(v.country):v.country===s.target)&&(s.scope!=='Local'||norm(v.area).split(/[,;]+/).map(norm).includes(norm(s.area)))).sort((a,b)=>b.hit.length-a.hit.length)
}
function results(){
 const s=searchState,rows=shortlist(s),query=s.product+' suppliers '+s.area+' '+countryName(s.target)
 const pick=({v,i,hit})=>'<label class=pick><input type=checkbox name=to value="'+i+'"> <b>'+h(v.name)+'</b><br>'+h(v.trade+' · '+v.email)+'<small>'+h(v.area||countryName(v.country))+' · '+h(hit.length?'matched '+hit.join(', '):'Confirm product availability')+'</small></label>'
 const matched=rows.filter(x=>x.hit.length),other=rows.filter(x=>!x.hit.length)
 const edit=db.vendors.map((v,i)=>!v.country||s.scope==='Local'&&(s.scope==='Global'?countries.includes(v.country):v.country===s.target)&&!v.area?'<button type=button onclick="vendor('+i+',true)">Update '+h(v.name)+'</button>':'').join('')
 form('Choose suppliers','<small>2 of 3 · '+h(locationText(s))+'</small><h3>'+h(s.product)+'</h3><button type=button onclick="discovery(searchState)">Edit search</button><p>'+matched.length+' saved product matches</p><div id=online></div>'+(other.length?'<details><summary>Other suppliers in this area ('+other.length+')</summary>'+other.map(pick).join('')+'</details>':'')+(edit?'<details><summary>Missing location details</summary>'+edit+'</details>':'')+'<hr><b>Search outside MetalMind</b><small>Opens an external search with the product terms and sourcing location. Confirm contact details before adding a supplier.</small><a target=_blank rel=noreferrer href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query)+'">Search Google Maps ↗</a><a target=_blank rel=noreferrer href="https://www.google.com/search?q='+encodeURIComponent(query)+'">Google ↗</a><a target=_blank rel=noreferrer href="https://www.bing.com/search?q='+encodeURIComponent(query)+'">Bing ↗</a><a target=_blank rel=noreferrer href="https://duckduckgo.com/?q='+encodeURIComponent(query)+'">DuckDuckGo ↗</a><a target=_blank rel=noreferrer href="https://www.alibaba.com/trade/search?SearchText='+encodeURIComponent(s.product)+'">Alibaba ↗</a><p><button type=button onclick="vendor(-1,true)">Add supplier</button></p><small>Choose 1 to '+h(s.cap)+' recipients. No email will be sent.</small>', 'Prepare RFQ →',(_,f)=>{
 const selected=rows.filter(({i})=>f.getAll('to').includes(String(i))).map(x=>x.v)
 if(selected.length>+s.cap)return alert('Choose no more than '+s.cap+' suppliers.');if(selected.length)prepare(selected)
 })
 const m=$('modal'),btn=m.querySelector('button.primary')
 directory(s,matched,pick)
 const selectedEmails=s.chosen||[]
 for(const box of m.querySelectorAll('[name=to]'))box.checked=selectedEmails.includes(db.vendors[box.value].email)
 btn.disabled=!m.querySelector('[name=to]:checked')
 m.querySelector('form').onchange=()=>{s.chosen=Array.from(m.querySelectorAll('[name=to]:checked'),box=>db.vendors[box.value].email);btn.disabled=!m.querySelector('[name=to]:checked')}
}
