'use strict';
const followups=new Map(tasks.map(task=>[task.id,[]]));
for(const task of tasks) {
  for(const id of task.previous||[]) followups.get(id)?.push(task);
}
function questButton(task) {
  return '<button data-guide="'+task.id+'">'+esc(task.name)+'</button>';
}
function showGuide(task) {
  const source='https://www.eftarkov.com/task/'+task.id;
  const before=(task.previous||[]).map(id=>byId.get(id)).filter(Boolean);
  const after=followups.get(task.id);
  const chain=(title,list)=>list.length?'<div class="chain"><strong>'+title+'</strong>'+list.map(questButton).join('')+'</div>':'';
  const places=task.maps.filter(key=>maps[key]);
  const steps=task.goals.map(goal=>'<li>'+esc(goal.text)+(goal.count>1?' × '+goal.count:'')+
    (goal.optional?'（可选）':'')+'</li>').join('');
  const keys=(task.keys||[]).map(k=>stockName(k.item));
  open(task.name,'<section class="guide"><div class="guide-summary"><div class="sub">'+esc(merchantName(task))+
    ' · '+task.xp.toLocaleString()+' 经验'+(task.level?' · 等级 '+task.level:'')+(task.kappa?' · 安全箱前置':'')+'</div>'+
    (task.guide?'<p>'+esc(task.guide)+'</p>':'')+
    (keys.length?'<p>相关钥匙 · '+esc(keys.join('、'))+'</p>':'')+
    '<ol>'+steps+'</ol><div class="chain">'+places.map(key=>'<button data-locate="'+key+'" data-quest="'+task.id+'">'+esc(mapName(key))+'定位</button>').join('')+'</div>'+
    chain('前置',before)+chain('后续',after)+'</div>'+
    '<div class="reader"><div class="pane-heading"><strong>中文百科 · 原站内容</strong><a target="_blank" rel="noopener noreferrer" href="'+source+'">单独打开 ↗</a></div>'+
    '<iframe title="中文任务攻略" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin" src="'+source+'"></iframe></div></section>');
}
document.addEventListener('click',event=>{
  const guide=event.target.closest('[data-guide]');
  if(guide) showGuide(byId.get(guide.dataset.guide));
  const locate=event.target.closest('[data-locate]');
  if(locate) {
    selected=locate.dataset.locate;
    const task=byId.get(locate.dataset.quest);
    const point=window.TARKOV_MAPS.points[selected]?.find(p=>p[0]===task.id);
    if(point?.[4]) labFloor=point[4];
    modal.close();
    selectedPin=null;
    filter='all';
    el('search').value=task.name;
    mapView=true;
    resetCamera();
    syncMapAddress();
    render();
  }
});
modal.addEventListener('close',()=>{if(!modal.open) el('modal-body').replaceChildren();});
function pendingTasks(){
  return tasks.filter(t=>activeMap(t)&&status(t)==='accepted');
}
el('priority').onclick=()=>{
  const rows=pendingTasks().map(t=>({t,next:followups.get(t.id).filter(u=>status(u)==='unknown').length}));
  rows.sort((a,b)=>b.next-a.next || b.t.xp-a.t.xp);
  open('任务优先级','<p class="sub">按当前范围内的待办排序，优先显示关联未追踪后续较多的任务，再按经验排序。后续可能另有条件。</p>'+
    (rows.map(({t,next})=>'<div class="stock-row">'+questButton(t)+'<small>'+next+' 项后续 · '+t.xp.toLocaleString()+' 经验 · '+labels[availability(t)]+'</small></div>').join('')||'当前范围没有待办。'));
};
el('plan').onclick=()=>{
  const pending=pendingTasks(), needs=new Map();
  for(const task of pending) for(const r of requirements(task)){
    const reusable=task.keys.some(k=>k.item===r.key)||task.goals.some(g=>g.requires.some(q=>q.item===r.key&&q.reusable));
    const previous=needs.get(r.key)||0;
    needs.set(r.key,reusable?Math.max(previous,r.count):previous+r.count);
  }
  const list=[...needs].map(([key,n])=>{
    const have=state.stock[key];
    const message=have===undefined?'待核对':have<n?'缺 '+(n-have):'已备齐';
    return '<div class="stock-row"><span>'+esc(stockName(key))+' × '+n+'</span><strong>'+message+'</strong></div>';
  }).join('');
  const asset=window.TARKOV_MAPS.assets[selected];
  const locations=asset?.floors?.[labFloor]?.labels || asset?.labels || [];
  const stops=new Map();
  for(const [id,goalId,x,y,level] of window.TARKOV_MAPS.points[selected]||[]){
    const task=byId.get(id),goal=task?.goals.find(g=>g.id===goalId);
    if(!pending.includes(task)||!goal||goal.optional||recordedCount(task,goal)>=goal.count||level&&level!==labFloor)continue;
    const distance=([px,py])=>Math.hypot((px-x)*asset.ratio,py-y);
    const place=[...locations].sort((a,b)=>distance(a)-distance(b))[0];
    if(!place) continue;
    if(!stops.has(place)) stops.set(place,new Set());
    stops.get(place).add(task);
  }
  const name=label=>callouts[selected]?.[label]||label;
  open('出发清单 · '+(maps[selected]||'当前范围'),'<p class="sub">'+pending.length+' 项待办 · 汇总已知物资，包含交付物。共用钥匙只计一次。</p>'+
    (list||'暂无已知物资需求。')+
    (stops.size?'<h3>按附近地标规划</h3><p class="sub">以当前楼层的直线距离排序，多个可能刷新点会分别列出。路线未考虑围墙和通行条件。</p><label>起点 <select id="route-origin">'+locations.map((p,i)=>'<option value="'+i+'">'+esc(name(p[2]))+'</option>').join('')+'</select></label><ol id="route-list"></ol>':'<p>在单张地图上查看有坐标的待办路线。</p>'));
  if(!stops.size)return;
  const origin=el('route-origin');
  origin.onchange=()=>{
    let current=locations[origin.value];
    const remaining=[...stops.keys()],rows=[];
    while(remaining.length){
      const distance=p=>Math.hypot((p[0]-current[0])*asset.ratio,p[1]-current[1]);
      remaining.sort((a,b)=>distance(a)-distance(b));
      current=remaining.shift();
      rows.push('<li><strong>'+esc(name(current[2]))+'附近</strong><div class="chain">'+[...stops.get(current)].map(questButton).join('')+'</div></li>');
    }
    el('route-list').innerHTML=rows.join('');
  };
  origin.onchange();
};
let scanGeneration=0;
el('scan').onclick=()=>{
  open('截图核对','<p>粘贴或选择带中文名称的任务列表、钥匙或物资截图。识别后勾选要保存的结果，数量请自行核对。</p>'+
    '<input id="scan-file" type="file" accept="image/*"><p id="scan-status" role="status">首次识别会加载中文识别组件，截图在浏览器内处理。</p>'+
    '<textarea id="scan-text" rows="3" placeholder="也可粘贴中文任务名或物品名，每行一项"></textarea><div id="scan-list"></div><div class="dialog-actions"><button id="scan-save" class="primary" disabled>保存勾选项</button></div>');
  const text=el('scan-text'),list=el('scan-list'),saveButton=el('scan-save');
  const normalize=value=>value.toLowerCase().replace(/[^a-z0-9一-龥]/g,'');
  const draw=()=>{
    const lines=text.value.split(/\r?\n/).map(normalize).filter(Boolean);
    const matches=name=>{
      const key=normalize(name.split('（')[0]);
      return key.length>=2&&lines.some(line=>line===key||key.length>=3&&line.includes(key));
    };
    const quests=tasks.filter(t=>matches(t.name)&&status(t)==='unknown');
    const supplies=Object.keys(items).filter(key=>matches(items[key]));
    list.innerHTML=quests.map(t=>'<label class="stock-row"><span>加入待办 · '+esc(t.name)+'</span><input type="checkbox" data-match="'+t.id+'"></label>').join('')+
      supplies.map(key=>'<div class="stock-row"><label><input type="checkbox" data-item="'+key+'"> '+esc(items[key])+'</label>'+stockInput(key,state.stock[key])+'</div>').join('');
    saveButton.disabled=!list.children.length;
    el('scan-status').textContent=list.children.length?'找到 '+list.children.length+' 个候选，请核对后勾选。':'未匹配到新任务或物资，请核对识别文字。';
  };
  text.oninput=draw;
  saveButton.onclick=()=>{
    for(const input of list.querySelectorAll(':checked')){
      if(input.dataset.match)state.manual[input.dataset.match]={status:'accepted',at:Date.now()};
      else {
        const field=input.closest('.stock-row').querySelector('[data-stock]');
        if(field.value!=='')setStock(state.stock,field);
      }
    }
    if(save()){modal.close();render();}
  };
  async function recognize(file){
    if(!file)return;
    const generation=++scanGeneration;
    const statusLine=el('scan-status');
    statusLine.textContent='正在识别截图…';
    let worker;
    try {
      if(!window.Tesseract) await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
        script.onload=resolve;script.onerror=reject;document.head.append(script);
      });
      worker=await window.Tesseract.createWorker('chi_sim');
      const result=await worker.recognize(file);
      if(generation!==scanGeneration || !text.isConnected)return;
      text.value=result.data.text;draw();
    } catch {statusLine.textContent='识别组件加载或读取失败，可手动粘贴名称。';}
    finally {if(worker)await worker.terminate();}
  }
  el('scan-file').onchange=event=>recognize(event.target.files[0]);
  el('modal-body').onpaste=event=>{
    if(text.isConnected && event.clipboardData.files.length) recognize(event.clipboardData.files[0]);
  };
};
