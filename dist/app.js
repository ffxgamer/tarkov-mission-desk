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
const initialMap = new URLSearchParams(location.hash.slice(1)).get('map');
let selected = Object.hasOwn(maps,initialMap) ? initialMap : 'customs';
let filter = 'open';
let mapView = selected === initialMap;
let mapZoom = 1;
let selectedPin = null;
let showExits = true;
const merchantNames={Prapor:'俄商',Therapist:'医生',Fence:'黑商',Skier:'滑雪者',Peacekeeper:'美商',Mechanic:'机械师',Ragman:'服装商',Jaeger:'猎人',Lightkeeper:'灯塔守护者',Ref:'裁判'};
const merchantName=task=>merchantNames[task.trader]||'其他商人';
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
  updateStats(pool);
  document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed',button.dataset.filter===filter));
  el('title').textContent=selected==='all'?'任务概览':selected==='other'?'商人交付 / 其他':mapName(selected);
  el('stock-count').textContent=Object.values(state.stock).filter(Boolean).length+' 项';
  const query=el('search').value.trim();
  const matches= pool.filter(t => (filter==='all' || (filter==='open' ? status(t)==='accepted' : availability(t)===filter)) &&
    textMatch([t.name,t.en,t.trader,merchantName(t),...t.maps.map(mapName)].join(' '),query));
  matches.sort((a,b) => (state.events[b.id]?.time || '').localeCompare(state.events[a.id]?.time || '') || a.name.localeCompare(b.name,'zh'));
  el('scope').textContent=matches.length+' 项 · 日志提供接取和交付线索，目标进度可在任务中手动修正。';
  visibleTasks=matches;
  renderMap(matches);
  el('tasks').innerHTML=matches.length ? matches.map(card).join('') : '<div class="empty">这里没有符合条件的任务。试试切换筛选，或添加你游戏里正在做的任务。</div>';
}
let visibleTasks=[];
function updateStats(pool) {
  const counts={open:pool.filter(t=>status(t)==='accepted').length};
  for (const key of ['ready','blocked','done']) counts[key]=pool.filter(t=>availability(t)===key).length;
  for (const [key,value] of Object.entries(counts)) el('num-'+key).textContent=value;
}
function card(task) {
  const outcome=availability(task);
  const comment=state.notes[task.id];
  return '<article class="card" id="task-'+task.id+'"><div class="card-head"><div><h2 tabindex="-1">'+esc(task.name)+'</h2><div class="sub">'+esc([merchantName(task),...task.maps.map(mapName)].filter(Boolean).join(' · '))+'</div></div><span class="badge '+outcome+'">'+(labels[outcome]||'待核对')+'</span></div>'+
   (task.guide?'<p>'+esc(task.guide)+'</p>':'')+
   '<span class="reqlist" data-supply>'+esc(supplyLabel(task))+'</span>'+
   progress(task)+photos(task)+(comment?'<p class="note">'+esc(comment)+'</p>':'')+
   '<div class="card-actions"><button data-edit="'+task.id+'">进度与备注</button>'+links(task)+'</div></article>';
}
function supplyLabel(task) {
  const reqs = status(task)==='accepted' ? requirements(task) : [];
  return reqs.length ? '物资 '+reqs.map(r=>stockName(r.key)+' '+r.have+'/'+r.count).join(' · ') : '';
}
function recordedCount(task,goal) {
  if (status(task)==='handed_in' && !goal.optional) return goal.count;
  return state.counts[task.id]?.[goal.id];
}
function progress(task) {
  if (!task.goals.length) return '';
  const required=task.goals.filter(goal=>!goal.optional);
  const here=goal=> selected==='all' || selected==='other' || !goal.maps.length || goal.maps.includes(selected);
  const ordered=[...task.goals].sort((a,b)=>Number(here(b))-Number(here(a)));
  return '<section class="task-progress" aria-label="任务目标进度"><div class="progress-head"><strong>目标进度</strong><span data-summary>'+esc(progressLabel(task, required))+'</span></div><ul>'+
    ordered.map(goal=>{
      const count=recordedCount(task,goal);
      const mapList=goal.maps.length>4?'多图':goal.maps.map(mapName).join('、');
      return '<li class="'+(here(goal)?'':'other-map')+'"><span>'+esc(goal.text)+
        ((mapList||goal.optional)?'<small>'+esc([mapList,goal.optional?'可选':''].filter(Boolean).join(' · '))+'</small>':'')+
        '</span>'+goalControl(task,goal,count)+'</li>';
    }).join('')+'</ul></section>';
}
function progressLabel(task, required = task.goals.filter(goal=>!goal.optional)) {
  if (!required.some(goal=>recordedCount(task,goal)!==undefined)) return '尚未记录';
  const done=required.filter(goal=>(recordedCount(task,goal)??-1)>=goal.count).length;
  return '已完成 '+done+' / '+required.length+' 项';
}
function goalControl(task,goal,count) {
  const label=esc(goal.text);
  const locked=status(task)==='handed_in' ? ' disabled' : '';
  const data=' data-quest="'+task.id+'" data-goal="'+goal.id+'"';
  if(goal.count===1) {
    return '<label class="goal-count goal-check"><span data-value>'+(count===undefined?'未记录':count)+' / 1</span><input type="checkbox"'+data+' aria-label="完成：'+label+'"'+(count===1?' checked':'')+locked+'></label>';
  }
  return '<label class="goal-count goal-number"><input type="number" inputmode="numeric" min="0" max="'+goal.count+'" value="'+(count??'')+'" placeholder="未记录" aria-label="数量：'+label+'"'+data+locked+'> / '+goal.count+'</label>';
}
function updateGoal(input) {
  const task=byId.get(input.dataset.quest);
  const goal=task.goals.find(g=>g.id===input.dataset.goal);
  if(status(task)==='handed_in' || !goal) return;
  const counts=state.counts[task.id] ??= {};
  if(input.type==='checkbox') counts[goal.id]=Number(input.checked);
  else if(input.value.trim()) {
    counts[goal.id]=Math.min(goal.count,qty(input.value));
    input.value=counts[goal.id];
  } else delete counts[goal.id];
  save();
  const card=el('task-'+task.id);
  card.querySelector('[data-summary]').textContent=progressLabel(task);
  const label=input.closest('label').querySelector('[data-value]');
  if(label) label.textContent=counts[goal.id]+' / 1';
  const badge=card.querySelector('.badge');
  const result=availability(task);
  badge.className='badge '+result;
  badge.textContent=labels[result]||'待核对';
  card.querySelector('[data-supply]').textContent=supplyLabel(task);
  updateStats(tasks.filter(activeMap));
  if(mapView) renderMap(visibleTasks);
}
function photos(task) {
  const list=questPhotos[task.id];
  if (!list) return '';
  const matching=list.filter(([map])=>selected==='all' || map===selected || (selected==='night-factory' && map==='factory'));
  if (!matching.length) return '';
  return '<div class="spot-gallery" aria-label="任务地点图片">'+matching.map(([,caption,file,source])=>{
    const url=file.startsWith('https:')?file:'https://minio.tarkov.help/production/img/articles/'+file;
    const page=source.startsWith('https:')?source:'https://tarkov.help/en/quest/'+source;
    return '<figure><button class="photo-button" type="button" data-image="'+esc(url)+'" data-caption="'+esc(caption)+'" data-credit="'+esc(page)+'" aria-label="放大：'+esc(caption)+'"><img loading="lazy" referrerpolicy="no-referrer" src="'+esc(url)+'" alt="'+esc(caption)+'"></button>'+
      '<figcaption>'+esc(caption)+' · <a href="'+esc(page)+'" target="_blank" rel="noopener noreferrer">图源</a></figcaption></figure>';
  }).join('')+'</div>';
}
function syncMapAddress() {
  history.replaceState(null,'',mapView && Object.hasOwn(maps,selected) ? '#map='+encodeURIComponent(selected) : location.pathname+location.search);
}
function renderMap(matches) {
  const panel=el('map-panel');
  panel.hidden=!mapView;
  el('map-view').setAttribute('aria-pressed',String(mapView));
  if(!mapView) return;
  const asset=window.TARKOV_MAPS?.assets[selected];
  if(!asset) {
    panel.innerHTML='<div class="empty">这张图暂缺可叠加点位的底图。下方可以查看该地图的任务、进度和攻略。</div>';
    return;
  }
  const shown=new Set(matches.map(task=>task.id));
  const groups=[];
  for(const [taskId,goalId,x,y] of window.TARKOV_MAPS.points[selected]||[]) {
    if(!shown.has(taskId)) continue;
    const goal=byId.get(taskId).goals.find(g=>g.id===goalId);
    if(!goal) continue;
    const group=groups.find(g=>Math.hypot((g.x-x)*asset.ratio,g.y-y)<2.9);
    const point={taskId,goalId,goal};
    if(group) {
      if(!group.points.some(p=>p.taskId===taskId&&p.goalId===goalId)) group.points.push(point);
    } else groups.push({key:taskId+'-'+goalId+'-'+x+'-'+y,x,y,points:[point]});
  }
  const placed=new Set(groups.flatMap(group=>group.points.map(point=>point.taskId)));
  const markers=groups.map((group,index)=>{
    const done=group.points.every(p=>recordedCount(byId.get(p.taskId),p.goal)>=p.goal.count);
    const title=[...new Set(group.points.map(p=>byId.get(p.taskId).name))].join('、');
    return '<button type="button" class="map-pin'+(done?' pin-done':'')+'" style="left:'+group.x+'%;top:'+group.y+'%" data-pin="'+group.key+'" aria-pressed="'+(selectedPin===group.key)+'" aria-label="点位 '+(index+1)+' '+esc(title)+'" title="'+esc(title)+'">'+(index+1)+'</button>';
  }).join('');
  const active=groups.find(group=>group.key===selectedPin);
  const byTask=new Map();
  for(const point of active?.points||[]) {
    if(!byTask.has(point.taskId)) byTask.set(point.taskId,[]);
    byTask.get(point.taskId).push(point.goal);
  }
  const exits=showExits?(window.TARKOV_MAPS.exits?.[selected]||[]):[];
  const exitMarkers=exits.map(([id,x,y,name])=>'<button class="exit-pin" style="left:'+x+'%;top:'+y+'%" data-exit="'+esc(id)+'" aria-label="撤离点：'+esc(name)+'" title="'+esc(name)+'" aria-pressed="'+(selectedPin===id)+'">撤</button>').join('');
  const activeExit=exits.find(([id])=>id===selectedPin);
  let detail='';
  if(active) detail='<section class="point-details" tabindex="-1" aria-label="选中的任务点">'+[...byTask].map(([taskId,goals])=>{
    const task=byId.get(taskId);
    return '<div><strong>'+esc(task.name)+'</strong>'+goals.map(goal=>'<p>'+esc(goal.text)+' · '+(recordedCount(task,goal)??'未记录')+' / '+goal.count+'</p>').join('')+
      '<div class="card-actions"><button data-jump="'+task.id+'">查看任务卡</button>'+links(task)+'</div></div>';
  }).join('')+'</section>';
  if(activeExit) detail='<section class="point-details" tabindex="-1" aria-label="撤离点详情"><div><strong>'+esc(activeExit[3])+'</strong><p>'+esc(activeExit[4])+'</p></div></section>';
  const previous=panel.querySelector('.map-scroll');
  const scroll=[previous?.scrollLeft||0,previous?.scrollTop||0];
  panel.innerHTML='<section class="map-box" aria-label="'+esc(mapName(selected))+'的任务地图"><header class="map-heading"><div><strong>'+esc(mapName(selected))+'任务地图</strong><p class="sub">'+groups.length+' 个点位 · '+placed.size+' / '+matches.length+' 项有坐标</p></div><div class="map-zoom"><label class="exit-toggle"><input type="checkbox" id="show-exits" '+(showExits?'checked':'')+'> PMC 撤离点</label><button data-zoom="-0.5" aria-label="缩小地图">−</button><span class="map-zoom-value">'+mapZoom+'×</span><button data-zoom="0.5" aria-label="放大地图">＋</button></div></header>'+
    '<div class="map-scroll" tabindex="0" aria-label="可滚动地图"><div class="mission-map" style="--ratio:'+asset.ratio+';--zoom:'+mapZoom+'"><img class="basemap" alt="'+esc(mapName(selected))+'平面图" src="'+esc(asset.src)+'">'+
    asset.labels.map(([x,y,label])=>'<span class="landmark" style="left:'+x+'%;top:'+y+'%">'+esc(label)+'</span>').join('')+markers+exitMarkers+'</div></div>'+detail+
    '<p class="sub map-credit">底图 <a href="https://github.com/the-hideout/tarkov-dev-svg-maps" target="_blank" rel="noopener">'+esc(asset.author)+' 绘制的社区底图</a>（按地面层展示，<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>）。无精确坐标的任务仍列在下方。</p></section>';
  const viewport=panel.querySelector('.map-scroll');
  viewport.scrollLeft=scroll[0];viewport.scrollTop=scroll[1];
}
function links(task) {
  const map = selected==='all' || !task.maps.includes(selected) ? task.maps[0] : selected;
  const mapLink = map ? '<a href="https://tarkovtaskmap.github.io/zh/tasks/map/'+encodeURIComponent(map)+'/" target="_blank" rel="noopener">地图攻略</a>' : '';
  return '<a href="https://www.eftarkov.com/task/'+task.id+'" target="_blank" rel="noopener">中文攻略</a>'+
    mapLink+(task.wiki?'<a href="'+esc(task.wiki)+'" target="_blank" rel="noopener">参考百科</a>':'');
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
  const draw=()=>{const query=el('catalog-search').value.trim();el('catalog-results').innerHTML=tasks.filter(t=>(query || activeMap(t))&&textMatch(t.name+' '+t.en,query)).slice(0,35).map(t=>'<button data-track="'+t.id+'">'+esc(t.name)+' <small class="sub">'+esc(merchantName(t))+'</small></button>').join('')||'<p>没有找到任务。</p>';};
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
el('maps').onclick=event=>{const button=event.target.closest('[data-map]');if(button){selected=button.dataset.map;selectedPin=null;mapZoom=1;syncMapAddress();render();}};
document.querySelector('.stats').onclick=event=>{const button=event.target.closest('[data-filter]');if(button){filter=button.dataset.filter;el('filter').value=filter;render();}};
el('filter').onchange=event=>{filter=event.target.value;render();};
el('search').oninput=render;
el('inventory').onclick=inventory;
el('add').onclick=add;
el('tasks').onclick=event=>{
  const button=event.target.closest('[data-edit]');
  if(button) edit(byId.get(button.dataset.edit));
  const photo=event.target.closest('[data-image]');
  if(photo) open(photo.dataset.caption,'<figure class="lightbox"><img src="'+esc(photo.dataset.image)+'" alt="'+esc(photo.dataset.caption)+'" referrerpolicy="no-referrer"><figcaption><a href="'+esc(photo.dataset.credit)+'" target="_blank" rel="noopener noreferrer">查看图片来源</a></figcaption></figure>');
};
el('tasks').onchange=event=>{if(event.target.matches('input[data-goal]')) updateGoal(event.target);};
el('map-view').onclick=()=>{
  mapView=!mapView;
  if(mapView && (selected==='all'||selected==='other')) selected='customs';
  selectedPin=null;mapZoom=1;syncMapAddress();render();
};
el('map-panel').onclick=event=>{
  const pin=event.target.closest('[data-pin]');
  const zoom=event.target.closest('[data-zoom]');
  const exit=event.target.closest('[data-exit]');
  const jump=event.target.closest('[data-jump]');
  if(pin||exit){selectedPin=pin?.dataset.pin||exit.dataset.exit;renderMap(visibleTasks);el('map-panel').querySelector('.point-details')?.focus();}
  if(zoom){
    mapZoom=Math.max(1,Math.min(3,mapZoom+Number(zoom.dataset.zoom)));
    const canvas=el('map-panel').querySelector('.mission-map');
    canvas.style.setProperty('--zoom',mapZoom);
    el('map-panel').querySelector('.map-zoom-value').textContent=mapZoom+'×';
  }
  if(jump){
    const card=el('task-'+jump.dataset.jump);
    card?.scrollIntoView({block:'start',behavior:'smooth'});
    card?.querySelector('h2')?.focus({preventScroll:true});
  }
};
el('map-panel').onchange=event=>{
  if(event.target.id!=='show-exits') return;
  showExits=event.target.checked;
  if(!showExits && !el('map-panel').querySelector('[data-pin][aria-pressed="true"]')) selectedPin=null;
  renderMap(visibleTasks);el('show-exits')?.focus();
};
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