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
const helpers=app.split('\n').filter(line=>/^const (esc|byId|mapName|merchantNames|merchantName|stockName)\s*=/.test(line));
vm.runInContext(['const {tasks, maps, items}=window.TARKOV;',...helpers,
  app.slice(app.indexOf('const followups='),app.indexOf('function openDialog('))].join('\n'),context);
const tasks=context.window.TARKOV.tasks;
for(const task of tasks){
  context.showGuide(task);
  assert.ok(dialog.open && dialog.innerHTML.includes('https://www.eftarkov.com/task/'+task.id));
  assert.ok(context.links(task).includes('data-guide="'+task.id+'"'));
  assert.ok(!dialog.innerHTML.includes('undefined'),task.name);
  if(task.goals.length) assert.ok(dialog.innerHTML.includes('<li>'));
}
console.log(tasks.length+' guide renders passed');
