'use strict';
function pendingTasks(){
  return tasks.filter(t=>activeMap(t)&&status(t)==='accepted'&&(filter!=='raid'||raidTask(t,selected)));
}
el('priority').onclick=()=>{
  const rows=pendingTasks().map(t=>({t,next:completionLinks(t).length}));
  rows.sort((a,b)=>b.next-a.next || b.t.xp-a.t.xp);
  openDialog('任务优先级','<p class="sub">按当前范围内的待办排序，优先显示关联未追踪后续较多的任务，再按经验排序。后续可能另有条件。</p>'+
    (rows.map(({t,next})=>'<div class="stock-row">'+questButton(t)+'<small>'+next+' 项后续 · '+t.xp.toLocaleString()+' 经验 · '+labels[availability(t)]+'</small></div>').join('')||'当前范围没有待办。'));
};
el('plan').onclick=()=>{
  const pending=pendingTasks().filter(t=>!maps[selected]||mapWork(t,selected).length), needs=new Map();
  for(const task of pending) for(const r of requirements(task,selected,true)){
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
    if(!nearby(selected,x,y,level)) continue;
    const distance=([px,py])=>Math.hypot((px-x)*asset.ratio,py-y);
    const place=[...locations].sort((a,b)=>distance(a)-distance(b))[0];
    if(!place) continue;
    if(!stops.has(place)) stops.set(place,new Set());
    stops.get(place).add(task);
  }
  const name=label=>callouts[selected]?.[label]||label;
  openDialog('出发清单 · '+(maps[selected]||'当前范围'),'<p class="sub">'+pending.length+' 项待办 · 仅列局内物资，商人交付物不计入。共用钥匙只计一次。</p>'+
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
  openDialog('截图核对','<p>粘贴或选择带中文名称的任务列表、钥匙或物资截图。识别后勾选要保存的结果，数量请自行核对。</p>'+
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

function completionLinks(t){
  return followups.get(t.id).filter(u=>status(u)==='unknown'&&
    (!u.conditions?.[t.id]||u.conditions[t.id].includes('complete')));
}
function rankMaps(){
  const accepted=tasks.filter(t=>status(t)==='accepted');
  return Object.keys(maps).map(map=>{
    const pending=accepted.filter(t=>raidTask(t,map));
    const group=kind=>pending.filter(t=>availability(t,map,true)===kind);
    const ready=group('ready'), verify=group('verify'), blocked=group('blocked');
    const next=new Set(ready.flatMap(completionLinks));
    return {map,ready,verify,blocked,next:next.size};
  }).filter(r=>r.ready.length+r.verify.length+r.blocked.length)
    .sort((a,b)=>b.ready.length-a.ready.length||b.next-a.next||b.verify.length-a.verify.length||a.blocked.length-b.blocked.length);
}
el('recommend').onclick=()=>{
  const rows=rankMaps();
  openDialog('下一局去哪儿','<p class="sub">按可推进任务数、关联后续数排序。只看已接取的必做目标，不计已完成的地图步骤。仅核对局内物资，按单个任务计算，出发前请查看合并清单。</p>'+
    (rows.map(({map,ready,verify,blocked,next},i)=>
      '<section class="ranking"><div class="rank-head"><strong>'+(i===0&&ready.length?'推荐 · ':'')+esc(mapName(map))+'</strong>'+
      '<button data-trip="'+map+'">查看地图 →</button></div>'+
      '<div class="rank-count"><b>可推进 '+ready.length+'</b>待核对 '+verify.length+'　缺物资 '+blocked.length+'　关联后续 '+next+'</div>'+
      '<details><summary>查看任务与缺口</summary>'+[...ready,...verify,...blocked].map(t=>{
        const missing=requirements(t,map,true).filter(r=>r.have===undefined||r.have<r.count)
          .map(r=>stockName(r.key)+(r.have===undefined?' 待核对':' 缺 '+(r.count-r.have)));
        return '<div class="stock-row">'+questButton(t)+'<small>'+esc(missing.join('、')||labels[availability(t,map,true)])+'</small></div>';
      }).join('')+'</details></section>').join('')||'<p>没有已记录的地图待办，请先同步日志或手动追踪任务。</p>'));
  for(const button of modal.querySelectorAll('[data-trip]'))button.onclick=()=>{
    modal.close();
    filter='raid';showTaskPins=true;el('search').value='';
    el('maps').querySelector('[data-map="'+button.dataset.trip+'"]').click();
  };
};

function encodeBackup(data){
  return JSON.stringify({format:'tarkov-desk-v1',saved:new Date().toISOString(),data});
}
function decodeBackup(raw){
  const {format,data:d}=JSON.parse(raw);
  const check=ok=>{if(!ok)throw Error('备份格式或内容不正确，原进度保持不变。');};
  const id=k=>/^[a-f0-9]{24}$/.test(k);
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  const dict=(obj,test)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.entries(obj).every(([k,v])=>test(k,v));
  const validDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const states=['accepted','handed_in','failed'];
  check(format==='tarkov-desk-v1'&&d&&typeof d.autoSync==='boolean'&&(d.since===''||validDate(d.since)));
  check(typeof d.confirmed==='string'&&d.confirmed.length<=16);
  check(dict(d.notes,(k,v)=>id(k)&&typeof v==='string'&&v.length<=3000));
  check(dict(d.stock,(k,v)=>Object.hasOwn(items,k)&&count(v)));
  check(dict(d.counts,(k,v)=>id(k)&&dict(v,(g,n)=>id(g)&&count(n))));
  check(dict(d.manual,(k,v)=>id(k)&&v&&count(v.at)&&[...states,'unknown'].includes(v.status)));
  check(dict(d.events,(k,v)=>id(k)&&v&&states.includes(v.status)&&typeof v.time==='string'&&
    /^\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(v.time)&&validDate(v.time.slice(0,10))));
  return Object.fromEntries(Object.keys(blank()).map(k=>[k,d[k]]));
}
function mountBackup(){
  el('modal-body').insertAdjacentHTML('beforeend','<hr><h3>个人备份</h3><p class="sub">包含任务记录、进度、备注、库存和统计起点。文件仅保存在本机，不包含日志目录权限。</p>'+
    '<div class="backup-actions"><button id="backup-save">下载备份</button><button id="backup-load">恢复备份</button></div>'+
    '<input hidden type="file" id="backup-file" accept=".json,application/json"><p id="backup-info" role="status"></p><button id="backup-confirm" hidden>确认覆盖当前进度</button>');
  const input=el('backup-file'), info=el('backup-info'), confirmButton=el('backup-confirm');
  el('backup-save').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([encodeBackup(state)],{type:'application/json'}));
    a.download='塔科夫任务备份-'+Date.now()+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  el('backup-load').onclick=()=>{confirmButton.hidden=true;input.click();};
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    input.value='';confirmButton.hidden=true;
    try{
      if(file.size>10*1024*1024)throw Error();
      const next=decodeBackup(await file.text());
      const size=k=>Object.keys(next[k]).length;
      info.textContent='日志记录 '+size('events')+' 项，手动状态 '+size('manual')+' 项，目标进度涉及 '+size('counts')+' 个任务，库存 '+size('stock')+' 项。统计起点 '+(next.since||'不限')+'。恢复将替换当前数据，建议先下载备份。';
      confirmButton.hidden=false;
      confirmButton.onclick=()=>{
        try{localStorage.setItem(storageKey,JSON.stringify(next));}
        catch{info.textContent=SAVE_ERROR;return;}
        progressRevision++;state=next;stopAutoRefresh();modal.close();
        el('search').value='';switchTasks(tasks.some(t=>status(t)==='accepted')?'open':'all');
        el('sync-info').textContent='已恢复个人备份，本次定时刷新已暂停。';
      };
    }catch{info.textContent='无法识别此备份，原进度保持不变。日志 JSON 请用上方的选择进度功能。';}
  };
}

function selectProfile(id,addition){
  const list=addition?[...profiles.list,addition]:profiles.list;
  const latest=readProfiles();
  if(JSON.stringify(latest)!==JSON.stringify(profiles))throw Error('档案已在其他标签页更新，请刷新后重试。');
  if(!list.some(p=>p.id===id))throw Error('未找到档案。');
  if(addition){
    const key=keyFor(id);
    if(localStorage.getItem(key)!==null)throw Error('档案编号已存在，请重试。');
    localStorage.setItem(key,JSON.stringify({...blank(),since:addition.since}));
  }
  localStorage.setItem(profileKey,JSON.stringify({active:id,list}));
  progressRevision++;
  stopAutoRefresh();
  location.reload();
}
el('profiles').onclick=()=>{
  const today=new Date(Date.now()+28800000).toISOString().slice(0,10);
  openDialog('转生档案','<p class="sub">每个档案单独保存任务、备注、库存和定时刷新设置。只有最新档案读取游戏日志。切换后会重新载入页面。</p>'+
    [...profiles.list].reverse().map(p=>{
      const data=p.id===profiles.active?state:JSON.parse(localStorage.getItem(keyFor(p.id))||'{}');
      return '<div class="profile-row"><div><strong>'+esc(p.name)+'</strong><small class="step-info">'+
        (p.id===profiles.list.at(-1).id?'最新档案':'历史档案')+' · 从 '+esc(data.since||'不限日期')+' · '+Object.keys(data.events||{}).length+' 条任务记录</small></div>'+
        (p.id===profiles.active?'<b>使用中</b>':'<button data-profile="'+esc(p.id)+'">切换</button>')+'</div>';
    }).join('')+
    '<details id="new-profile"><summary>＋ 新建转生档案</summary><form id="profile-form">'+
    '<label class="form-field">档案名称<input name="name" required maxlength="24" placeholder="例如：二转"></label>'+
    '<label class="form-field">日志起点（北京时间，含当天）<input name="since" type="date" required value="'+today+'" max="'+today+'"></label>'+
    '<p class="sub">新档从空白开始，旧档仍可切换查看。同一天转生前的日志也可能计入，建议核对。导入与备份只作用于当前档案。</p>'+
    '<button class="primary">创建并切换</button></form></details><p role="alert" id="profile-error"></p>');
  function change(id,addition){
    try{selectProfile(id,addition);}
    catch(error){el('profile-error').textContent=error.message||SAVE_ERROR;}
  }
  for(const b of modal.querySelectorAll('[data-profile]'))b.onclick=()=>change(b.dataset.profile);
  el('profile-form').onsubmit=event=>{
    event.preventDefault();
    const form=new FormData(event.target);
    const name=form.get('name').trim(),since=form.get('since');
    if(!name||profiles.list.some(p=>p.name===name)){
      el('profile-error').textContent='请输入未使用的档案名称。';return;
    }
    const id=crypto.randomUUID?.()||String(Date.now());
    change(id,{id,name,since});
  };
};
