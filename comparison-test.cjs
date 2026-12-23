const assert=require('node:assert/strict')
const fs=require('fs'),vm=require('vm')
const read=n=>fs.readFileSync('site/'+n+'.js','utf8')
const context=vm.createContext({external:()=>'',localStorage:{getItem:()=>null},Intl})
vm.runInContext(read('workspace')+'\n'+read('app').trim().replace(/render\(\)$/,''),context)
const offer={currency:'AUD',goods:5000,delivery:1000,gst:600,origin:'Supplier quote',expiry:'2099-01-01',days:'5'}
const rows=[['Estimate',{goods:10,origin:'Estimate'}],['Expired',{expiry:'2021-01-01'}],['Too large',{minimum:11}],['Mismatch',{conform:'Mismatch'}],['Australia',{}],['Faster',{days:3,goods:7500}],['Overseas',{currency:'USD'}]]
const result=context.compare({rows:rows.map(([name,q])=>({name,offer:{...offer,...q}})),request:{qty:10,unit:'box'}})
assert.match(result,/Lowest delivered in AUD · <b>Australia<\/b> AUD 66.00/)
assert.match(result,/Lowest delivered in USD · <b>Overseas/)
assert.match(result,/Shortest lead time · Faster/)
assert.match(result,/AUD 5.00 per box/)
assert.match(result,/Below minimum/)
console.log('Quote comparisons passed')
