'use strict';
const {tasks, maps, items} = window.TARKOV;
const questPhotos = {
  '66b38e144f2ab7cc530c3fe7': [
    ['customs','海关三层宿舍 · 窗边楼梯平台','f6683dad-1eed-407e-bf51-7605858afc1e.webp','every-hunter-knows'],
    ['factory','工厂办公区三楼 · 可踹门房间','3efa4ae7-17de-4d6c-b827-ab9439f4b7ec.webp','every-hunter-knows'],
  ],
  '5936da9e86f7742d65037edf': [
    ['customs','三层宿舍 205 · 衣柜旁的夹克','phpLGWB93.webp','background-check'],
    ['customs','工地油罐车 · 踏板旁的铜怀表','chasy-na-polu-mezhdu-pedalyami-i-sidenem.webp','background-check'],
  ],
  '5969f9e986f7741dde183a50': [
    ['customs','两层宿舍 114 · 保险柜上的设备箱','karbonovyj-kejs-na-sejfe-v-komnate-114.webp','pharmacist'],
  ],
  '675c15fbf7da9792a4059871': [
    ['customs','海关工业厂区 · 摄像机与击杀范围地图','https://kappapath.com/img/q/provide-viewership.webp','https://kappapath.com/quests/provide-viewership'],
  ],
};
const byId = new Map(tasks.map(task => [task.id, task]));
const storageKey = 'tarkov-pve-mission-desk-v1';
const labels = {accepted:'已接取候选', handed_in:'已交付', failed:'已失败', ready:'可推进', blocked:'缺少物资', verify:'待核对', done:'已完成', unknown:'未追踪'};
const blank = () => ({manual:{}, notes:{}, counts:{}, stock:{}, events:{}, confirmed:'', since:'2026-11-23'});
function load() {
  try { return {...blank(), ...JSON.parse(localStorage.getItem(storageKey) || '{}')}; }
  catch { return blank(); }
}
let state = load();
let selected = 'customs';
let filter = 'open';
const el = id => document.getElementById(id);
const modal = el('modal');
const localMode = ['localhost','127.0.0.1'].includes(location.hostname);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const textMatch = (value, query) => value.toLocaleLowerCase().includes(query.toLocaleLowerCase());
const qty = value => Math.min(99999, Math.max(0, Math.trunc(Number(value) || 0)));
const mapName = map => maps[map] || map;
const activeMap = task => selected === 'all' || task.maps.includes(selected) || (selected === 'other' && !task.maps.length);
const stockName = key => items[key] || key;
const SAVE_ERROR = '浏览器无法保存本地数据，请检查存储权限。';
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); }
  catch { el('sync-info').textContent = SAVE_ERROR; }
}
function status(task) {
  const manual = state.manual[task.id];
  const event = state.events[task.id];
  if (manual && (!event || Date.parse(event.time.replace(' ','T') + '+08:00') <= manual.at)) return manual.status;
  if (event && (!state.since || event.time.slice(0,10) >= state.since)) return event.status;
  return manual?.status || 'unknown';
}
function objectivesFor(task, map = selected) {
  return task.goals.filter(goal => map === 'all' || map === 'other' || !goal.maps.length || goal.maps.includes(map));
}
function requirements(task, map = selected) {
  const totals = {};
  for (const goal of objectivesFor(task, map)) {
    if (goal.optional) continue;
    const done = Math.min(goal.count, state.counts[task.id]?.[goal.id] || 0);
    if (done >= goal.count) continue;
    for (const req of goal.requires) {
      if (req.reusable) totals[req.item] = Math.max(totals[req.item] || 0, req.count);
      else totals[req.item] = (totals[req.item] || 0) + Math.max(0, req.count - done);
    }
  }
  return Object.entries(totals).map(([key, count]) => ({key,count,have:state.stock[key] || 0}));
}
function availability(task, map = selected) {
  const current = status(task);
  if (current === 'handed_in') return 'done';
  if (current !== 'accepted') return current;
  if (requirements(task, map).some(req => req.have < req.count)) return 'blocked';
  if (objectivesFor(task,map).some(goal => !goal.known && !goal.optional && (state.counts[task.id]?.[goal.id] || 0) < goal.count)) return 'verify';
  return 'ready';
}
function render() {
  const active = tasks.filter(task => status(task) === 'accepted');
  const availableMaps = ['all', ...Object.keys(maps), 'other'];
  el('maps').innerHTML = availableMaps.map(map => {
    const count = active.filter(task => map === 'all' || task.maps.includes(map) || (map === 'other' && !task.maps.length)).length;
    return '<button data-map="'+esc(map)+'" class="'+(map===selected?'active':'')+'" aria-pressed="'+(map===selected)+'">'+esc(map==='all'?'全部地图':map==='other'?'商人交付 / 其他':mapName(map))+'<span>'+count+'</span></button>';
  }).join('');
  const pool = tasks.filter(activeMap);
  const counts = {open:pool.filter(t => status(t)==='accepted').length};
  for (const key of ['ready','blocked','done']) counts[key] = pool.filter(t => availability(t)===key).length;
  for (const [key,value] of Object.entries(counts)) el('num-'+key).textContent=value;
  document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed',button.dataset.filter===filter));
  el('title').textContent=selected==='all'?'任务概览':selected==='other'?'商人交付 / 其他':mapName(selected);
  el('stock-count').textContent=Object.values(state.stock).filter(Boolean).length+' 项';
  const query=el('search').value.trim();
  const matches= pool.filter(t => (filter==='all' || (filter==='open' ? status(t)==='accepted' : availability(t)===filter)) &&
    textMatch([t.name,t.en,t.trader,...t.maps.map(mapName)].join(' '),query));
  matches.sort((a,b) => (state.events[b.id]?.time || '').localeCompare(state.events[a.id]?.time || '') || a.name.localeCompare(b.name,'zh'));
  el('scope').textContent=matches.length+' 项 · 日志提供接取和交付线索，目标进度可在任务中手动修正。';
  el('tasks').innerHTML=matches.length ? matches.map(card).join('') : '<div class="empty">这里没有符合条件的任务。试试切换筛选，或添加你游戏里正在做的任务。</div>';
}
function card(task) {
  const reqs=requirements(task);
  const outcome=availability(task);
  const comment=state.notes[task.id];
  const supply=reqs.map(r => stockName(r.key)+' '+r.have+'/'+r.count).join(' · ');
  return '<article class="card"><div class="card-head"><div><h2>'+esc(task.name)+'</h2><div class="sub">'+esc([task.en===task.name?'':task.en,task.trader,...task.maps.map(mapName)].filter(Boolean).join(' · '))+'</div></div><span class="badge '+outcome+'">'+(labels[outcome]||'待核对')+'</span></div>'+
   (task.guide?'<p>'+esc(task.guide)+'</p>':'')+
   (supply && status(task)==='accepted'?'<span class="reqlist">物资 '+esc(supply)+'</span>':'')+
   progress(task)+photos(task)+(comment?'<p class="note">'+esc(comment)+'</p>':'')+
   '<div class="card-actions"><button data-edit="'+task.id+'">进度与备注</button>'+links(task)+'</div></article>';
}
function recordedCount(task,goal) {
  if (status(task)==='handed_in' && !goal.optional) return goal.count;
  return state.counts[task.id]?.[goal.id];
}
function progress(task) {
  if (!task.goals.length) return '';
  const required=task.goals.filter(goal=>!goal.optional);
  const done=required.filter(goal=>(recordedCount(task,goal)??-1)>=goal.count).length;
  const known=required.some(goal=>recordedCount(task,goal)!==undefined);
  const here=goal=> selected==='all' || selected==='other' || !goal.maps.length || goal.maps.includes(selected);
  const ordered=[...task.goals].sort((a,b)=>Number(here(b))-Number(here(a)));
  return '<section class="task-progress" aria-label="任务目标进度"><div class="progress-head"><strong>目标进度</strong><span>'+
    (known ? '已完成 '+done+' / '+required.length+' 项' : '尚未记录')+'</span></div><ul>'+
    ordered.map(goal=>{
      const count=recordedCount(task,goal);
      const mapList=goal.maps.length>4?'多图':goal.maps.map(mapName).join('、');
      return '<li class="'+(here(goal)?'':'other-map')+'"><span>'+esc(goal.text)+
        ((mapList||goal.optional)?'<small>'+esc([mapList,goal.optional?'可选':''].filter(Boolean).join(' · '))+'</small>':'')+
        '</span><span class="goal-count '+(count>=goal.count?'complete':'')+'">'+(count===undefined?'未记录':count)+' / '+goal.count+'</span></li>';
    }).join('')+'</ul></section>';
}
function photos(task) {
  const list=questPhotos[task.id];
  if (!list) return '';
  const matching=list.filter(([map])=>selected==='all' || map===selected || (selected==='night-factory' && map==='factory'));
  if (!matching.length) return '';
  return '<div class="spot-gallery" aria-label="任务地点图片">'+matching.map(([,caption,file,source])=>{
    const url=file.startsWith('https:')?file:'https://minio.tarkov.help/production/img/articles/'+file;
    const page=source.startsWith('https:')?source:'https://tarkov.help/en/quest/'+source;
    return '<figure><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer"><img loading="lazy" referrerpolicy="no-referrer" src="'+esc(url)+'" alt="'+esc(caption)+'"></a>'+
      '<figcaption>'+esc(caption)+' · <a href="'+esc(page)+'" target="_blank" rel="noopener noreferrer">图源</a></figcaption></figure>';
  }).join('')+'</div>';
}
function links(task) {
  const map = selected==='all' || !task.maps.includes(selected) ? task.maps[0] : selected;
  const mapLink = map ? '<a href="https://tarkovtaskmap.github.io/zh/tasks/map/'+encodeURIComponent(map)+'/" target="_blank" rel="noopener">地图攻略</a>' : '';
  return '<a href="https://www.eftarkov.com/task/'+task.id+'" target="_blank" rel="noopener">中文攻略</a>'+
    mapLink+(task.wiki?'<a href="'+esc(task.wiki)+'" target="_blank" rel="noopener">Wiki</a>':'');
}
function open(title, body) {
  el('modal-body').innerHTML='<div class="dialog-title"><h2>'+esc(title)+'</h2><button type="button" data-close aria-label="关闭">×</button></div>'+body;
  if (!modal.open) modal.showModal();
}
function edit(task) {
  const choices=['unknown','accepted','handed_in','failed'].map(key => '<option value="'+key+'" '+(status(task)===key?'selected':'')+'>'+({unknown:'未追踪',accepted:'进行中',handed_in:'已交付',failed:'失败'}[key])+'</option>').join('');
  open(task.name,'<div class="detail-actions">'+links(task)+'</div><form id="edit-form"><label class="form-field">任务状态<select name="status">'+choices+'</select></label><div>'+task.goals.map(goal => '<label class="objective"><span>'+esc(goal.text)+(goal.maps.length?'<small class="sub"> · '+esc(goal.maps.map(mapName).join('、'))+'</small>':'')+'</span><span><input type="number" min="0" max="'+goal.count+'" value="'+(recordedCount(task,goal)??'')+'" placeholder="未记录" name="'+goal.id+'"> / '+goal.count+'</span></label>').join('')+'</div><label class="form-field">备注<textarea name="note" maxlength="3000" placeholder="例如：宿舍点已踩，下次只去厂区。">'+esc(state.notes[task.id])+'</textarea></label><div class="dialog-actions"><button type="button" data-close>取消</button><button class="primary">保存</button></div></form>');
  el('edit-form').onsubmit=event => {
    event.preventDefault();
    const data=new FormData(event.target);
    if (data.get('status')!==status(task)) state.manual[task.id]={status:data.get('status'),at:Date.now()};
    state.notes[task.id]=data.get('note').trim();
    state.counts[task.id]=Object.fromEntries(task.goals.filter(goal=>data.get(goal.id)!=='').map(goal=>[goal.id,Math.min(goal.count,qty(data.get(goal.id)))]));
    save(); modal.close(); render();
  };
}
function inventory() {
  const relevant = new Set(tasks.filter(t=>status(t)==='accepted').flatMap(t=>t.goals.flatMap(g=>g.requires.map(r=>r.item))));
  const sorted=Object.keys(items).sort((a,b)=>Number(relevant.has(b))-Number(relevant.has(a))||stockName(a).localeCompare(stockName(b),'zh'));
  open('钥匙与道具','<p class="sub">填写你手头的数量。列表优先显示已接任务所需物资。</p><label class="form-field">日志统计起点（请按实际转生日调整）<input type="date" id="since" value="'+esc(state.since)+'"></label><label class="form-field">搜索物资<input type="search" id="item-search" placeholder="钥匙、MS2000、摄像机"></label><form id="stock-form"><div id="stock-list" class="catalog-results"></div><div class="dialog-actions"><button type="button" data-close>取消</button><button class="primary">保存</button></div></form>');
  const draft={...state.stock};
  const draw=()=>{const query=el('item-search').value.trim();el('stock-list').innerHTML=sorted.filter(key=>textMatch(stockName(key),query)).slice(0,80).map(key=>'<label class="stock-row"><span>'+esc(stockName(key))+(relevant.has(key)?'<small>待办任务所需</small>':'')+'</span><input type="number" data-stock="'+esc(key)+'" min="0" max="99999" value="'+(draft[key]||0)+'"></label>').join('') || '<p>没有找到该道具。</p>';};
  el('item-search').oninput=draw;
  el('stock-list').oninput=event=>{if(event.target.dataset.stock)draft[event.target.dataset.stock]=qty(event.target.value);};
  el('stock-form').onsubmit=event=>{event.preventDefault();state.stock=draft;state.since=el('since').value;save();modal.close();render();};
  draw();
}
function add() {
  open('从任务目录添加','<label class="form-field">搜索任务<input id="catalog-search" type="search" placeholder="输入任务名称"></label><div id="catalog-results" class="catalog-results"></div>');
  const draw=()=>{const query=el('catalog-search').value.trim();el('catalog-results').innerHTML=tasks.filter(t=>(query || activeMap(t))&&textMatch(t.name+' '+t.en,query)).slice(0,35).map(t=>'<button data-track="'+t.id+'">'+esc(t.name)+' <small class="sub">'+esc(t.trader)+'</small></button>').join('')||'<p>没有找到任务。</p>';};
  el('catalog-search').oninput=draw; draw();
}
function acceptReport(report) {
  if (report?.source!=='pve_quest_notifications_only' || !Array.isArray(report.latest_events_by_quest)) throw Error('请选择 PvE 助手导出的进度 JSON。');
  for (const e of report.latest_events_by_quest) {
    if (!byId.has(e.quest_id) || !['accepted','handed_in','failed'].includes(e.last_observed_event) || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(e.event_time)) continue;
    if ((state.events[e.quest_id]?.time || '')<=e.event_time) state.events[e.quest_id]={status:e.last_observed_event,time:e.event_time};
  }
  if (localMode && report.local_observations) {
    for (const [questId, counts] of Object.entries(report.local_observations)) {
      const task = byId.get(questId);
      if (!task) continue;
      state.counts[questId] = {...Object.fromEntries(task.goals.filter(g => Object.hasOwn(counts,g.id)).map(g => [g.id,Math.min(g.count,qty(counts[g.id]))])), ...state.counts[questId]};
    }
  }
  state.confirmed=typeof report.last_pve_profile_confirmation==='string'?report.last_pve_profile_confirmation.slice(0,16):'';
  save(); render(); el('sync-info').textContent='日志已更新'+(state.confirmed?' · '+state.confirmed:'');
}
async function sync() {
  if (!localMode) {el('sync-info').textContent='导入助手导出的进度 JSON 载入任务。备注和物资保存在当前浏览器。';return;}
  el('sync').disabled=true;
  el('sync-info').textContent='正在扫描本机 PvE 日志…';
  try{const response=await fetch('/api/events',{cache:'no-store'});if(!response.ok)throw Error();acceptReport(await response.json());}
  catch{el('sync-info').textContent='暂时无法读取本机日志，可重试或导入进度。';}
  finally{el('sync').disabled=false;}
}
el('maps').onclick=event=>{const button=event.target.closest('[data-map]');if(button){selected=button.dataset.map;render();}};
document.querySelector('.stats').onclick=event=>{const button=event.target.closest('[data-filter]');if(button){filter=button.dataset.filter;el('filter').value=filter;render();}};
el('filter').onchange=event=>{filter=event.target.value;render();};
el('search').oninput=render;
el('inventory').onclick=inventory;
el('add').onclick=add;
el('tasks').onclick=event=>{const button=event.target.closest('[data-edit]');if(button)edit(byId.get(button.dataset.edit));};
modal.onclick=event=>{
  if(event.target.closest('[data-close]')) modal.close();
  const button=event.target.closest('[data-track]');
  if(button)edit(byId.get(button.dataset.track));
};
el('sync').onclick=sync;
el('import').onclick=()=>el('file').click();
el('file').onchange=async event=>{
  const file=event.target.files[0]; if(!file)return;
  try{acceptReport(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));}
  catch(error){el('sync-info').textContent=error.message||'无法导入进度。';}
  event.target.value='';
};
if (!localMode) el('sync').hidden=true;
render();sync();