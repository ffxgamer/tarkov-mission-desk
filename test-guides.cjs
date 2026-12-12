const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('dist/app.js','utf8');
const dialog={
  setAttribute(){},showModal(){this.open=true},addEventListener(){},
  querySelector(){return {focus(){}}}
};
const context=vm.createContext({
  window:{}, modal:dialog, el:()=>null,
  document:{body:{append(){}},addEventListener(){},createElement:()=>dialog}
});
vm.runInContext(fs.readFileSync('dist/catalog.js','utf8'),context);
const helpers=app.split('\n').filter(line=>/^const (blank|labels|esc|byId|mapName|merchantNames|merchantName|stockName)\s*=/.test(line));
vm.runInContext(fs.readFileSync('dist/map-data.js','utf8'),context);
const desk=fs.readFileSync('dist/desk.js','utf8');
vm.runInContext(['const {tasks, maps, items}=window.TARKOV;',...helpers,
  'let state=blank(),selected="all";',
  app.slice(app.indexOf('const callouts='),app.indexOf('};',app.indexOf('const callouts='))+2),
  app.slice(app.indexOf('function status('),app.indexOf('function render()')),
  app.slice(app.indexOf('function recordedCount('),app.indexOf('function progress(')),
  desk.slice(desk.indexOf('function completionLinks('),desk.indexOf("el('recommend')")),
  desk.slice(desk.indexOf('function encodeBackup('),desk.indexOf('function mountBackup(')),
  app.slice(app.indexOf('function mapWork('),app.indexOf('function openDialog('))].join('\n'),context);
const tasks=context.window.TARKOV.tasks;
for(const task of tasks){
  context.showGuide(task);
  assert.ok(dialog.open && dialog.innerHTML.includes('https://www.eftarkov.com/task/'+task.id));
  assert.ok(context.links(task).includes('data-guide="'+task.id+'"'));
  assert.ok(!dialog.innerHTML.includes('undefined'),task.name);
  if(task.goals.length) assert.ok(dialog.innerHTML.split('<li class=').length===task.goals.length+1);
}
console.log(tasks.length+' guide renders passed');
const {points,assets,exits}=context.window.TARKOV_MAPS;
let total=0;
for(const [map,rows] of Object.entries(points)){
  assert.ok(assets[map]&&exits[map]);
  for(const [,x,y] of exits[map])assert.ok(x>=0&&x<=100&&y>=0&&y<=100);
  for(const [id,g,x,y,floor] of rows){
    const t=tasks.find(t=>t.id===id);
    assert.ok(t?.maps.includes(map));
    assert.ok(t?.goals.some(goal=>goal.id===g),map);
    assert.ok(x>=0&&x<=100&&y>=0&&y<=100);
    if(floor)assert.ok(assets[map].floors[floor]);
    total++;
  }
}
console.log(total+' map references checked');
const state=vm.runInContext('state',context);
const t=tasks.find(t=>t.name==='药剂师'),id=t.id;
state.manual[id]={status:'accepted',at:Date.now()};
state.notes[id]='测试备注';
assert.equal(context.rankMaps()[0].verify.length,1);
state.stock.dorm114=0;
assert.equal(context.rankMaps()[0].blocked.length,1);
state.stock.dorm114=1;
assert.equal(context.rankMaps()[0].ready.length,1);
state.counts[id]={[t.goals[0].id]:1};
assert.equal(context.rankMaps().length,0);
state.events[id]={status:'accepted',time:'2026-12-01 12:30:00'};
const raw=context.encodeBackup(state);
assert.deepEqual(JSON.parse(JSON.stringify(context.decodeBackup(raw))),JSON.parse(JSON.stringify(state)));
for(const bad of ['{}',raw.replace('"dorm114":1','"dorm114":-1'),raw.replace('"accepted"','"broken"')])
  assert.throws(()=>context.decodeBackup(bad));
console.log('ranking and backup tests passed');

async function testRestore(){
  const controls={};
  const control=id=>controls[id]??={insertAdjacentHTML(){},click(){}};
  let written=null,closed=false;
  Object.assign(context,{
    el:control,modal:{close(){closed=true;}},stopAutoRefresh(){},switchTasks(){},
    storageKey:'test',progressRevision:0,SAVE_ERROR:'failed',
    localStorage:{setItem(key,value){written=value;}}
  });
  vm.runInContext(desk.slice(desk.indexOf('function mountBackup()')),context);
  context.mountBackup();
  const input=control('backup-file'),confirm=control('backup-confirm');
  const load=async text=>{input.files=[{size:text.length,text:async()=>text}];await input.onchange();};
  await load('not json');
  assert.equal(confirm.hidden,true);
  await load(raw);
  assert.equal(confirm.hidden,false);
  assert.equal(written,null);
  control('backup-load').onclick();
  assert.equal(confirm.hidden,true);
  assert.equal(written,null);
  await load(raw);
  const store=context.localStorage;
  context.localStorage={setItem(){throw Error('full');}};
  confirm.onclick();
  assert.equal(closed,false);
  assert.equal(control('backup-info').textContent,'failed');
  context.localStorage=store;
  confirm.onclick();
  assert.equal(closed,true);
  assert.deepEqual(JSON.parse(written),JSON.parse(raw).data);
  console.log('restore preview, cancel, quota and confirmation passed');
}
testRestore().catch(e=>{console.error(e);process.exitCode=1;});
