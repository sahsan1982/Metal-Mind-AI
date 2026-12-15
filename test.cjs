const assert=require('node:assert/strict'),vm=require('node:vm')
const src=require('fs').readFileSync('site/index.html','utf8').split('<script>')[1].split('</script>')[0]
const elements={},ctx={localStorage:{},setInterval(){},document:{getElementById(id){return elements[id]??={value:'',close(){},showModal(){},checkValidity(){return true},append(){}}},createElement(){return {}},querySelectorAll(){return [{value:'A'},{value:'B'}]}}}
vm.runInNewContext(src,ctx)
const run=s=>vm.runInNewContext(s,ctx)
run("$('ask').value='25 tonnes of sand';review();$('proj').value='Sydney';$('hrs').value=48;send();jobs[0].due=0;tick();tick()")
assert.equal(run('jobs[0].events.length'),2)
run('receive(0);order(0,0)')
assert.equal(run('jobs[0].po'),undefined)
run('approve(0,0);approve(0,1)')
assert.equal(run('jobs[0].win.total'),2794)
assert.equal(JSON.parse(ctx.localStorage.mmDemo3)[0].events.length,4)
console.log('Workflow checks passed')
