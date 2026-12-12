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
const originalKey='tarkov-pve-mission-desk-v1';
const profileKey=originalKey+'-profiles';
function readProfiles(){
  try{
    const saved=JSON.parse(localStorage.getItem(profileKey));
    if(saved?.list?.some(p=>p.id===saved.active)) return saved;
  }catch{}
  return {active:'original',list:[{id:'original',name:'初始档案'}]};
}
function keyFor(id){return id==='original'?originalKey:originalKey+'-save-'+id;}
const profiles=readProfiles();
const storageKey=keyFor(profiles.active);
const historical=profiles.active!==profiles.list.at(-1).id;
const currentProfile=profiles.list.find(p=>p.id===profiles.active);
const timerKey=storageKey+'-timer';
function timerWanted(){
  try{return localStorage.getItem(timerKey)==='on';}catch{return false;}
}
const labels = {accepted:'已接取候选', handed_in:'已交付', failed:'已失败', ready:'可推进', blocked:'缺少物资', verify:'待核对', done:'已完成', unknown:'未追踪'};
const blank = () => ({manual:{}, notes:{}, counts:{}, stock:{}, events:{}, confirmed:'', since:'2026-11-23', autoSync:true});
function load() {
  try { return {...blank(), ...JSON.parse(localStorage.getItem(storageKey) || '{}')}; }
  catch { return blank(); }
}
let state = load();
let progressRevision = 0;
let logDirectory;
let useCallouts=true;
const callouts={
  'interchange':{'家居建材超市':'绿超','家具大卖场':'蓝超','高尚超市':'红超','发电站':'电站','基巴店':'大枪店','螳螂医疗店':'螳螂店','一楼电器店':'一楼电器','二楼电器店':'二楼电器'},
  'streets-of-tarkov':{'雷克索斯车行':'4S店','和谐公寓':'康科迪亚','红衣主教公寓':'红衣主教','松林酒店':'松林','废弃工厂':'废厂','工地':'建筑工地','白鲸餐厅':'白鲸','兽医诊所':'兽医店','克里莫夫商场':'大商场'},
  customs:{'红仓':'大红仓','宿舍区':'宿舍','新加油站':'新油站','老加油站':'老油站','堡垒':'新烂尾楼·堡垒','旧工地':'老烂尾楼','骨架楼':'骨架楼','毒品屋':'毒品房','公交站':'公交总站'},
  shoreline:{'疗养院':'养老院','西楼':'西翼','东楼':'东翼','别墅区':'双别墅','拾荒者岛':'小岛','拾荒者农场':'农场','行政楼':'中楼'},
  woods:{'伐木场':'大锯木厂','旧伐木场':'老锯木厂','军事营地':'医疗营地','拾荒者村庄':'小镇','雇佣兵营地':'美军营地','猎人营地':'猎人小屋','坠机点':'飞机残骸'},
  reserve:{'圆顶雷达站':'大白球','黑马楼':'黑马','白马楼':'白马','白兵楼':'白兵','白象楼':'白象','黑象楼':'黑象','白王楼':'白王','黑兵楼':'黑兵','白车楼':'白车','列车库区':'K房'},
  lighthouse:{'水处理厂':'水厂','一号厂房':'一号楼','二号厂房':'二号楼','三号厂房':'三号楼','灯塔岛':'灯塔小岛','大别墅':'大木屋','网球场':'球场'},
  factory:{'办公楼':'办公室','医疗帐篷':'医疗帐','可踹门房间':'踹门房','玻璃走廊':'玻璃长廊','叉车区':'叉车','更衣室':'澡堂'},
  'ground-zero':{'泰拉集团大楼':'泰拉楼','帝国大厦':'帝国楼','中谷大楼':'中谷楼','汽车展厅':'汽车展厅·4S店','加加林酒店':'加加林'}
};
function landmark([x,y,label],index) {
  const alias=useCallouts && callouts[selected]?.[label];
  return '<span class="landmark'+(/烂尾楼|4S店|绿超|蓝超|红超/.test(callouts[selected]?.[label])?' vital':'')+(alias?' callout':'')+'" data-place="'+index+'" style="left:'+x+'%;top:'+y+'%" title="'+esc(label)+'">'+esc(alias||label)+'</span>';
}
function placePicker(labels) {
  const options=labels.map(([, ,label],index)=>{
    const alias=callouts[selected]?.[label];
    const name=alias && !alias.includes(label)?alias+'（'+label+'）':alias||label;
    return {name,index};
  }).sort((a,b)=>a.name.localeCompare(b.name,'zh'));
  return '<select id="find-place" aria-label="查找地图地点"><option value="">找地点</option>'+
    options.map(({name,index})=>'<option value="'+index+'">'+esc(name)+'</option>').join('')+'</select>';
}
let autoRefreshTimer;
const canLinkLogs=typeof window.showDirectoryPicker==='function';
const initialMap = new URLSearchParams(location.hash.slice(1)).get('map');
let selected = Object.hasOwn(maps,initialMap) ? initialMap : 'customs';
let filter = tasks.some(task=>status(task)==='accepted') ? 'open' : 'all';
let mapView = true;
const camera = { zoom:1, x:0, y:0 };
let mapResizeObserver;
let selectedPin = null;
let showExits = true;
let showTaskPins = true;
let labFloor = 'first';
const overlayLevels={};
const merchantNames={Prapor:'俄商',Therapist:'医生',Fence:'黑商',Skier:'滑雪者',Peacekeeper:'美商',Mechanic:'机械师',Ragman:'服装商',Jaeger:'猎人',Lightkeeper:'灯塔守护者',Ref:'裁判'};
const merchantName=task=>merchantNames[task.trader]||'其他商人';
const el = id => document.getElementById(id);
const modal = el('modal');
const localMode = ['localhost','127.0.0.1'].includes(location.hostname);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const textMatch = (value, query) => value.toLocaleLowerCase().includes(query.toLocaleLowerCase());
const qty = value => Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.trunc(Number(value) || 0)));
const mapName = map => maps[map] || '其他地图';
const activeMap = task => selected === 'all' || task.maps.includes(selected) || (selected === 'other' && !task.maps.some(key=>Object.hasOwn(maps,key)));
const stockName = key => items[key] || key;
const SAVE_ERROR = '浏览器无法保存本地数据，请检查存储权限。';
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); return true; }
  catch { el('sync-info').textContent = SAVE_ERROR; return false; }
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
function requirements(task, map = selected, fieldOnly=false) {
  const totals = {};
  for (const goal of objectivesFor(task, map)) {
    if (goal.optional || (fieldOnly && goal.base)) continue;
    const done = Math.min(goal.count, state.counts[task.id]?.[goal.id] || 0);
    if (done >= goal.count) continue;
    for (const req of goal.requires) {
      if (req.reusable) totals[req.item] = Math.max(totals[req.item] || 0, req.count);
      else totals[req.item] = (totals[req.item] || 0) + Math.max(0, req.count - done);
    }
  }
  for(const {item,map:place} of task.keys||[]) {
    if(map!=='all' && map!==place) continue;
    if(task.goals.some(g=>g.requires.some(r=>r.item===item))) continue;
    const local=task.goals.filter(g=>g.maps.includes(place) && !g.optional);
    if(local.length && local.every(g=>recordedCount(task,g)>=g.count)) continue;
    totals[item]=1;
  }
  return Object.entries(totals).map(([key, count]) => ({key,count,have:state.stock[key]}));
}
function availability(task, map = selected, fieldOnly=false) {
  const current = status(task);
  if (current === 'handed_in') return 'done';
  if (current !== 'accepted') return current;
  const needed=requirements(task,map,fieldOnly);
  if(needed.some(req=>req.have!==undefined && req.have<req.count)) return 'blocked';
  if(needed.some(req=>req.have===undefined)) return 'verify';
  if (objectivesFor(task,map).some(goal => (!fieldOnly||!goal.base) && !goal.known && !goal.optional && (state.counts[task.id]?.[goal.id] || 0) < goal.count)) return 'verify';
  return 'ready';
}
function render() {
  if(filter==='raid'&&!Object.hasOwn(maps,selected))filter='open';
  el('filter').querySelector('[value="raid"]').disabled=!Object.hasOwn(maps,selected);
  const active = tasks.filter(task => status(task) === 'accepted');
  const catalogMode=filter==='all'||filter==='unknown';
  el('filter').value=filter;
  el('catalog').textContent='全部任务 · '+tasks.length;
  el('my-tasks').textContent='我的待办 · '+active.length;
  el('catalog').setAttribute('aria-pressed',String(catalogMode));
  el('my-tasks').setAttribute('aria-pressed',String(filter==='open'));
  const candidates=filter==='all'?tasks:filter==='unknown'?tasks.filter(t=>status(t)==='unknown'):active;
  const availableMaps = ['all', ...Object.keys(maps), 'other'];
  el('maps').innerHTML = availableMaps.map(map => {
    const count = candidates.filter(task => filter==='raid'&&maps[map]?raidTask(task,map):map === 'all' || task.maps.includes(map) || (map === 'other' && !task.maps.some(key=>Object.hasOwn(maps,key)))).length;
    return '<button data-map="'+esc(map)+'" class="'+(map===selected?'active':'')+'" aria-pressed="'+(map===selected)+'">'+esc(map==='all'?'全部地图':map==='other'?'商人交付 / 其他':mapName(map))+'<span>'+count+'</span></button>';
  }).join('');
  const pool = tasks.filter(activeMap);
  updateStats(filter==='raid'?pool.filter(t=>raidTask(t,selected)):pool);
  document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed',button.dataset.filter===filter));
  el('title').textContent=selected==='all'?'任务概览':selected==='other'?'商人交付 / 其他':mapName(selected);
  el('stock-count').textContent=Object.values(state.stock).filter(Boolean).length+' 项';
  const query=el('search').value.trim();
  const matchesFilter=t=>{
    if(filter==='raid')return raidTask(t,selected);
    if(filter==='open')return status(t)==='accepted';
    return filter==='all'||availability(t)===filter;
  };
  const matches=pool.filter(t=>matchesFilter(t) &&
    textMatch([t.name,t.en,t.trader,merchantName(t),...(t.keys||[]).map(k=>stockName(k.item)),...t.maps.filter(map=>Object.hasOwn(maps,map)).map(mapName)].join(' '),query));
  matches.sort((a,b) => (state.events[b.id]?.time || '').localeCompare(state.events[a.id]?.time || '') || a.name.localeCompare(b.name,'zh'));
  el('scope').textContent=matches.length+' 项 · 日志提供接取和交付线索，目标进度可在任务中手动修正。';
  visibleTasks=matches;
  document.body.classList.toggle('map-mode',mapView);
  renderMap(matches);
  renderTaskPane();
}
let visibleTasks=[];
function updateStats(pool) {
  const counts={open:pool.filter(t=>status(t)==='accepted').length};
  for (const key of ['ready','blocked','done']) counts[key]=pool.filter(t=>availability(t,selected,filter==='raid')===key).length;
  for (const [key,value] of Object.entries(counts)) el('num-'+key).textContent=value;
}
function card(task) {
  const outcome=availability(task,selected,filter==='raid');
  const comment=state.notes[task.id];
  const track=outcome==='unknown'?'<button data-start="'+task.id+'">加入待办</button>':'';
  return '<article class="card" id="task-'+task.id+'"><div class="card-head"><div><h2 tabindex="-1">'+esc(task.name)+'</h2><div class="sub">'+esc([merchantName(task),...task.maps.filter(map=>Object.hasOwn(maps,map)).map(mapName)].filter(Boolean).join(' · '))+'</div></div><span class="badge '+outcome+'">'+(labels[outcome]||'待核对')+'</span></div>'+
   (task.guide?'<p>'+esc(task.guide)+'</p>':'')+
   '<span class="reqlist" data-supply>'+supplyControls(task)+'</span>'+
   progress(task)+photos(task)+(comment?'<p class="note">'+esc(comment)+'</p>':'')+
   '<div class="card-actions">'+track+'<button data-edit="'+task.id+'">进度与备注</button>'+links(task)+'</div></article>';
}
function stockInput(key,value) {
  return '<input type="number" inputmode="numeric" min="0" step="1" data-stock="'+esc(key)+
    '" aria-label="'+esc(stockName(key))+'库存" placeholder="待核对" value="'+(value??'')+'">';
}
function setStock(target,input) {
  const key=input.dataset.stock;
  if(input.value==='') delete target[key];
  else target[key]=qty(input.value);
}
function supplyControls(task) {
  if(status(task)!=='accepted') return '';
  return requirements(task,selected,filter==='raid').map(({key,have,count})=>
    '<label class="supply-row"><span>'+esc(stockName(key))+'</span><span>'+
    stockInput(key,have)+' / '+count+'</span></label>').join('');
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
      const mapList=goal.maps.length>4?'多图':goal.maps.filter(map=>Object.hasOwn(maps,map)).map(mapName).join('、');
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
  const result=availability(task,selected,filter==='raid');
  badge.className='badge '+result;
  badge.textContent=labels[result]||'待核对';
  card.querySelector('[data-supply]').innerHTML=supplyControls(task);
  updateStats(tasks.filter(activeMap));
  if(mapView) renderMap(visibleTasks);
}
function photos(task) {
  const list=questPhotos[task.id];
  if (!list) return '';
  const matching=list.filter(([map])=>selected==='all' || map===selected);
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
function resetCamera() {
  Object.assign(camera,{zoom:1,x:0,y:0,place:'',focus:null});
}
let selectedTaskIds=[];
function renderTaskPane() {
  const picked=mapView && selectedTaskIds.length;
  const tasksToShow=picked ? visibleTasks.filter(task=>selectedTaskIds.includes(task.id)) : visibleTasks;
  const compact=!picked && (filter==='all'||filter==='unknown');
  const expanded=compact ? [...el('tasks').querySelectorAll('details[open]')].map(row=>row.dataset.id) : [];
  el('tasks').innerHTML=tasksToShow.length ? tasksToShow.map(compact?catalogRow:card).join('') :
    '<div class="empty">没有符合条件的任务。'+(filter!=='all'?'<button data-browse>查看全部任务</button>':'')+'</div>';
  for(const id of expanded) {
    const row=el('tasks').querySelector('details[data-id="'+id+'"]');
    if(row) row.open=true;
  }
}
function catalogRow(task) {
  const places=task.maps.filter(map=>Object.hasOwn(maps,map)).map(mapName);
  const description=[merchantName(task),places.length>4?'多图':places.join('、')].filter(Boolean).join(' · ');
  const outcome=availability(task,selected,filter==='raid');
  return '<details class="catalog-row" data-id="'+task.id+'"><summary><span>'+esc(task.name)+
    '<small>'+esc(description)+'</small></span><span class="badge '+outcome+'">'+esc(labels[outcome])+'</span></summary></details>';
}
el('tasks').addEventListener('toggle',event=>{
  const row=event.target;
  if(row.matches('.catalog-row') && row.open && !row.querySelector('article')) {
    row.insertAdjacentHTML('beforeend',card(byId.get(row.dataset.id)));
  }
},true);
function switchTasks(next) {
  filter=next;
  if(camera.focus)resetCamera();
  selectedPin=null;
  el('search').value='';
  if(next==='all' || !mapView){selected='all';mapView=false;syncMapAddress();}
  render();
  el('tasks').parentElement.scrollTop=0;
}
el('catalog').onclick=()=>switchTasks('all');
el('my-tasks').onclick=()=>switchTasks('open');
function trackTask(id) {
  if(status(byId.get(id))!=='unknown') return;
  state.manual[id]={status:'accepted',at:Date.now()};
  save();
  render();
  el('sync-info').textContent='已加入待办 · '+byId.get(id).name;
}
function renderMap(matches) {
  const panel=el('map-panel'), detail=el('map-detail');
  panel.hidden=!mapView;
  detail.hidden=true;
  selectedTaskIds=[];
  el('map-view').textContent=mapView?'列表版':'地图版';
  el('map-view').setAttribute('aria-pressed',String(mapView));
  mapResizeObserver?.disconnect();
  if(!mapView) return;
  const asset=window.TARKOV_MAPS?.assets[selected];
  if(!asset) {
    panel.innerHTML='<div class="empty">这张图暂无可叠加坐标的底图，仍可在任务区查看进度和攻略。</div>';
    return;
  }
  const floor=asset.floors?.[labFloor];
  const artwork=floor || asset;
  const overlay=overlayLevels[selected]||'';
  const levels=Object.entries(asset.layers||{});
  const layerPicker=levels.length?'<select id="overlay-floor" aria-label="底图楼层"><option value="">'+(selected==='interchange'?'停车层':'地面层')+'</option>'+
    levels.map(([id,name])=>'<option value="'+id+'" '+(overlay===id?'selected':'')+'>'+name+'</option>').join('')+'</select>':'';
  const floorPicker=floor ? '<label class="floor-picker"><span>楼层</span><select id="map-floor" aria-label="实验室楼层">'+
    Object.entries(asset.floors).map(([key,value])=>'<option value="'+key+'"'+(key===labFloor?' selected':'')+'>'+esc(value.name)+'</option>').join('')+
    '</select></label>' : '';
  const shown=new Set(matches.map(task=>task.id));
  const groups=[];
  for(const [taskId,goalId,x,y,level] of window.TARKOV_MAPS.points[selected]||[]) {
    if(!shown.has(taskId) || (floor && level!==labFloor)) continue;
    const goal=byId.get(taskId).goals.find(g=>g.id===goalId);
    if(!goal || (filter!=='all' && status(byId.get(taskId))==='accepted' && recordedCount(byId.get(taskId),goal)>=goal.count)) continue;
    const group=groups.find(g=>Math.hypot((g.x-x)*asset.ratio,g.y-y)<2.9);
    const point={taskId,goalId,goal};
    if(group) {
      if(!group.points.some(p=>p.taskId===taskId&&p.goalId===goalId)) group.points.push(point);
    } else groups.push({key:taskId+'-'+goalId+'-'+x+'-'+y,x,y,points:[point]});
  }
  const placed=new Set(groups.flatMap(group=>group.points.map(point=>point.taskId)));
  if(camera.focus && filter==='all'){
    const [taskId,goalId,x,y]=camera.focus;
    const target=groups.find(g=>g.points.some(p=>p.taskId===taskId&&p.goalId===goalId)&&Math.hypot((g.x-x)*asset.ratio,g.y-y)<2.9);
    if(target)selectedPin=target.key;
  }
  const markers=groups.map(group=>{
    const done=group.points.every(p=>recordedCount(byId.get(p.taskId),p.goal)>=p.goal.count);
    const title=[...new Set(group.points.map(p=>byId.get(p.taskId).name))].join('、');
    return '<button type="button" class="map-pin'+(done?' pin-done':'')+'" style="left:'+group.x+'%;top:'+group.y+'%" data-pin="'+group.key+'" aria-pressed="'+(selectedPin===group.key)+'" title="'+esc(title)+'" >'+esc(title.length>18?title.slice(0,17)+'…':title)+'</button>';
  }).join('');
  const active=groups.find(group=>group.key===selectedPin);
  const exits=showExits ? (window.TARKOV_MAPS.exits?.[selected]||[]).filter(entry=>!floor || entry[5]===labFloor) : [];
  const exitMarkers=exits.map(([id,x,y,name])=>'<button class="exit-pin" style="left:'+x+'%;top:'+y+'%" data-exit="'+esc(id)+'" aria-label="撤离点：'+esc(name)+'" title="'+esc(name)+'" aria-pressed="'+(selectedPin===id)+'">撤</button>').join('');
  const activeExit=exits.find(([id])=>id===selectedPin);
  if(active) {
    selectedTaskIds=[...new Set(active.points.map(p=>p.taskId))];
    detail.hidden=false;
    detail.innerHTML='<div class="pane-heading"><strong>点位对应任务</strong><button data-clear-pin>全部任务</button></div>';
  } else if(activeExit) {
    detail.hidden=false;
    detail.innerHTML='<div class="pane-heading"><strong>'+esc(activeExit[3])+'</strong><button data-clear-pin>关闭</button></div><p class="sub">'+esc(activeExit[4])+'</p>';
  } else {
    detail.hidden=false;
    detail.innerHTML='<div class="pane-heading"><strong>'+esc(mapName(selected))+'任务</strong><small>'+matches.length+' 项</small></div>';
  }
  panel.innerHTML='<section class="map-box" aria-label="'+esc(mapName(selected))+'的任务地图"><header class="map-heading"><div><strong>'+esc(mapName(selected))+'任务地图</strong><p class="sub">'+placed.size+' / '+matches.length+' 项有'+(floor?'本层':'')+'坐标 · 滚轮缩放，按住拖动</p></div><div class="map-zoom">'+(selected==='customs'?'<button data-jump="旧工地">老烂尾楼</button><button data-jump="堡垒">新烂尾楼</button>':'')+placePicker(artwork.labels)+layerPicker+floorPicker+(callouts[selected]?'<label class="exit-toggle"><input type="checkbox" id="callouts" '+(useCallouts?'checked':'')+'> 俗称</label>':'')+'<label class="exit-toggle"><input type="checkbox" id="task-pins" '+(showTaskPins?'checked':'')+'> 任务点</label><label class="exit-toggle"><input type="checkbox" id="show-exits"  '+(showExits?'checked':'')+'> PMC 撤离点</label><button data-zoom="-0.5" aria-label="缩小地图">−</button><button data-reset-map aria-label="适合窗口">适合窗口</button><button data-zoom="0.5" aria-label="放大地图">＋</button></div></header>'+
    '<div class="map-viewport" tabindex="0" aria-label="缩放移动地图"><div class="mission-map" style="--ratio:'+asset.ratio+'"><img class="basemap'+(floor?' lab-art':'')+'" draggable="false" alt="'+esc(mapName(selected))+'平面图" src="'+esc(artwork.src+'?v=12'+(overlay?'#'+overlay:''))+'">'+
    artwork.labels.map(landmark).join('')+(showTaskPins?markers:'')+exitMarkers+'</div></div>'+
    '<p class="sub map-credit">'+(levels.length?'楼层切换仅叠加建筑平面，标记含各层。':'')+'底图 <a href="https://github.com/the-hideout/tarkov-dev-svg-maps" target="_blank" rel="noopener">'+esc(asset.author)+' 绘制</a>（<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">署名—非商业性使用—相同方式共享 4.0</a>）</p></section>';
  setupMapCamera(asset.ratio);
}
function setupMapCamera(ratio) {
  const viewport=el('map-panel').querySelector('.map-viewport');
  const canvas=viewport.querySelector('.mission-map');
  const places=[...canvas.querySelectorAll('.landmark')];
  const pins=[...canvas.querySelectorAll('.map-pin')];
  const picker=el('find-place');
  picker.value=camera.place||'';
  const exits=[...canvas.querySelectorAll('.exit-pin')];
  const crowd=document.createElement('small');
  crowd.className='map-crowd';
  crowd.hidden=true;
  viewport.append(crowd);
  const leaders=new Map();
  for(const label of [...places,...pins,...exits]){
    const line=document.createElement('span');
    line.className='map-leader';
    line.style.left=label.style.left;
    line.style.top=label.style.top;
    canvas.append(line);
    leaders.set(label,line);
    if(label.matches('button')){
      for(const event of ['pointerenter','focus']) label.addEventListener(event,()=>line.classList.add('traced'));
      for(const event of ['pointerleave','blur']) label.addEventListener(event,()=>line.classList.remove('traced'));
    }
  }
  function paint() {
    const width=Math.min(viewport.clientWidth, viewport.clientHeight*ratio);
    if(!width)return;
    const height=width/ratio;
    if(camera.focus){
      const [, ,x,y]=camera.focus;
      camera.zoom=Math.min(6,Math.max(3,viewport.clientWidth/width,viewport.clientHeight/height));
      camera.x=(.5-x/100)*width*camera.zoom;
      camera.y=(.5-y/100)*height*camera.zoom;

    }
    const extraX=Math.max(0,(width*camera.zoom-viewport.clientWidth)/2);
    const extraY=Math.max(0,(height*camera.zoom-viewport.clientHeight)/2);
    camera.x=Math.max(-extraX,Math.min(extraX,camera.x));
    camera.y=Math.max(-extraY,Math.min(extraY,camera.y));
    canvas.style.width=width+'px';
    canvas.style.height=height+'px';
    canvas.style.transform='translate(-50%,-50%) translate('+camera.x+'px,'+camera.y+'px) scale('+camera.zoom+')';
    canvas.style.setProperty('--marker-scale',1/camera.zoom);
    // Solve in screen pixels. Labels keep a constant size while the image zooms.
    const vw=viewport.clientWidth,vh=viewport.clientHeight,z=camera.zoom;
    const secondary=places.filter(p=>!p.matches('.located,.vital,.callout'));
    const dense=vw*vh<160000 || pins.length>24;
    const order=[...places.filter(p=>p.matches('.located,.vital')),...exits,
      ...places.filter(p=>p.matches('.callout:not(.located):not(.vital)')),
      ...(dense?[...pins,...secondary]:[...secondary,...pins])];
    const active=order.findIndex(node=>node.matches('[aria-pressed=true]'));
    if(active>=0) order.unshift(order.splice(active,1)[0]);
    const metrics=order.map(node=>({
      node, x:vw/2+camera.x+(parseFloat(node.style.left)/100-.5)*width*z,
      y:vh/2+camera.y+(parseFloat(node.style.top)/100-.5)*height*z,
      w:node.offsetWidth/2+3,h:node.offsetHeight/2+2
    }));
    const used=[];
    let crowded=0;
    for(const {node,x,y,w,h} of metrics){
      const line=leaders.get(node);
      const pin=node.matches('.map-pin'), exit=node.matches('.exit-pin');
      const important=node.matches('.located,.vital');
      const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
      let slot=null;
      if(x>=-1 && y>=-1 && x<=vw+1 && y<=vh+1){
        const limit=pin?Math.min(340,vw*.6):exit?54:important?70:128;
        // Prefer short vertical shifts; use the sides for dense clusters.
        const tryOffset=(dx,dy)=>{
          const cx=clamp(x+dx,w,vw-w),cy=clamp(y+dy,h,vh-h);
          if(!used.some(b=>Math.abs(b.x-cx)<w+b.w&&Math.abs(b.y-cy)<h+b.h)){
            slot={x:cx,y:cy,w,h};
          }
        };
        tryOffset(0,0);
        // Long task titles can use the margins on a portrait map.
        const side=x<vw/2?-1:1;
        for(let r=pin?16:18;r<=limit&&!slot;r+=8){
          for(let d=0;d<=r&&!slot;d+=12){
            for(const sign of [1,-1]){
              tryOffset(side*r,sign*d);if(slot)break;
              tryOffset(-side*r,sign*d);if(slot)break;
              tryOffset(side*d,sign*r);if(slot)break;
              tryOffset(-side*d,sign*r);if(slot)break;
            }
          }
        }
        if(!slot&&pin)crowded++;
        if(!slot&&(exit||important))slot={x:clamp(x,w,vw-w),y:clamp(y,h,vh-h),w,h};
      }
      node.style.visibility=slot?'visible':'hidden';
      line.hidden=true;
      if(!slot)continue;
      used.push(slot);
      const dx=slot.x-x,dy=slot.y-y;
      node.style.setProperty('--dx',dx+'px');
      node.style.setProperty('--dy',dy+'px');
      if(Math.abs(dx)>w-3||Math.abs(dy)>h-2){
        line.hidden=false;
        line.style.width=Math.hypot(dx,dy)+'px';
        line.style.transform='scale('+1/z+') rotate('+Math.atan2(dy,dx)+'rad)';
        line.style.color=pin?'#b1d9ff':exit?'#9ee9d9':'#ffda88';
      }
    }
    crowd.hidden=!crowded;
    crowd.textContent=crowded?'放大查看另 '+crowded+' 个任务点':'';
  }
  function zoom(next,x=0,y=0) {
    camera.focus=null;
    const value=Math.max(1,Math.min(6,next));
    const scale=value/camera.zoom;
    camera.x=x-(x-camera.x)*scale;
    camera.y=y-(y-camera.y)*scale;
    camera.zoom=value;
    paint();
  }
  viewport.addEventListener('wheel',event=>{
    event.preventDefault();
    const rect=viewport.getBoundingClientRect();
    zoom(camera.zoom*Math.exp(-Math.sign(event.deltaY)*0.16),event.clientX-rect.left-rect.width/2,event.clientY-rect.top-rect.height/2);
  },{passive:false});
  let drag=null,dragFrame=0;
  viewport.onpointerdown=event=>{
    if(event.button!==0 || event.target.closest('button')) return;
    drag={x:event.clientX,y:event.clientY,id:event.pointerId};
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('dragging');
  };
  viewport.onpointermove=event=>{
    if(!drag || drag.id!==event.pointerId) return;
    camera.focus=null;
    camera.x+=event.clientX-drag.x;camera.y+=event.clientY-drag.y;
    drag.x=event.clientX;drag.y=event.clientY;
    if(!dragFrame)dragFrame=requestAnimationFrame(()=>{dragFrame=0;if(canvas.isConnected)paint();});
  };
  viewport.onlostpointercapture=()=>{drag=null;viewport.classList.remove('dragging');};
  viewport.onkeydown=event=>{
    if(event.target!==viewport) return;
    const shift={ArrowLeft:[48,0],ArrowRight:[-48,0],ArrowUp:[0,48],ArrowDown:[0,-48]}[event.key];
    if(shift){camera.focus=null;event.preventDefault();camera.x+=shift[0];camera.y+=shift[1];paint();}
    else if(['+','=','-'].includes(event.key)){event.preventDefault();zoom(camera.zoom+(event.key==='-'?-.5:.5));}
  };
  const box=viewport.closest('.map-box');
  // Keep the selected place and common callouts readable at overview scale.
  function prioritize() {
    const priority=place=>place.dataset.place===picker.value?3:place.classList.contains('vital')?2:Number(place.classList.contains('callout'));
    places.sort((a,b)=>priority(b)-priority(a)||Number(a.dataset.place)-Number(b.dataset.place));
    for(const place of places) place.classList.toggle('located',place.dataset.place===picker.value);
  }
  prioritize();
  picker.onchange=()=>{
    camera.focus=null;camera.place=picker.value;
    prioritize();
    const place=places.find(item=>item.dataset.place===picker.value);
    if(place) {
      camera.zoom=Math.max(3,camera.zoom);
      camera.x=(canvas.offsetWidth/2-place.offsetLeft)*camera.zoom;
      camera.y=(canvas.offsetHeight/2-place.offsetTop)*camera.zoom;
    } else resetCamera();
    paint();
  };
  for(const button of box.querySelectorAll('[data-jump]')) button.onclick=()=>{
    const target=places.find(place=>place.title===button.dataset.jump);
    if(target){picker.value=target.dataset.place;picker.onchange();}
  };
  box.querySelector('[data-reset-map]').onclick=()=>{picker.value='';prioritize();resetCamera();paint();};
  for(const button of box.querySelectorAll('[data-zoom]')) button.onclick=()=>zoom(camera.zoom+Number(button.dataset.zoom));
  mapResizeObserver=new ResizeObserver(paint);
  mapResizeObserver.observe(viewport);
  paint();
}
function raidTask(task,map){
  return status(task)==='accepted' && task.maps.includes(map) && mapWork(task,map).length>0;
}
function mapWork(task,map){
  const required=task.goals.filter(g=>!g.optional&&!g.base);
  const specific=required.some(g=>g.maps.length);
  return required.filter(g=>(specific?g.maps.includes(map):task.maps.includes(map)) &&
    (recordedCount(task,g)??0)<g.count);
}
function nearby(map,x,y,level){
  const asset=window.TARKOV_MAPS.assets[map];
  const labels=asset?.floors?.[level]?.labels || asset?.labels || [];
  let best, distance=12;
  for(const [px,py,label] of labels){
    const d=Math.hypot((px-x)*asset.ratio,py-y);
    if(d<distance){best=callouts[map]?.[label]||label;distance=d;}
  }
  return best;
}
function locationLinks(task,map){
  const points=(window.TARKOV_MAPS.points[map]||[]).filter(p=>p[0]===task.id);
  if(!points.length)return '<small class="sub">'+esc(mapName(map))+' · 无固定坐标</small>';
  const distinct=points.filter((p,i)=>!points.slice(0,i).some(q=>p[4]===q[4]&&Math.hypot(p[2]-q[2],p[3]-q[3])<1));
  return distinct.map((point,i)=>{
    const goal=task.goals.find(g=>g.id===point[1]);
    const floor=window.TARKOV_MAPS.assets[map]?.floors?.[point[4]]?.name;
    const place=nearby(map,point[2],point[3],point[4]);
    return '<button data-locate="'+map+'" data-quest="'+task.id+'" data-point="'+points.indexOf(point)+'" title="'+esc(goal?.text)+'">'+
      esc(mapName(map))+(floor?' · '+esc(floor):'')+'定位'+(distinct.length>1?' '+(i+1)+(place?' · '+esc(place)+'附近':''):'')+'</button>';
  }).join('');
}
function stepGuide(task,goal){
  const names=new Set();
  for(const map of task.maps){
    for(const [id,g,x,y,level] of window.TARKOV_MAPS.points[map]||[]){
      if(id!==task.id||g!==goal.id)continue;
      const place=nearby(map,x,y,level);
      const floor=window.TARKOV_MAPS.assets[map]?.floors?.[level]?.name;
      names.add([mapName(map),floor,place&&place+'附近'].filter(Boolean).join(' · '));
    }
  }
  if(!names.size)for(const map of goal.maps)if(maps[map])names.add(mapName(map));
  const done=recordedCount(task,goal);
  const supplies=goal.requires.map(r=>stockName(r.item)+' × '+r.count+'（库存 '+(state.stock[r.item]??'待核对')+'）');
  const info=[...names,...supplies].map(esc).join('、');
  return '<li class="'+(done>=goal.count?'finished':'')+'">'+esc(goal.text)+(goal.optional?'（可选）':'')+
    ' <b>'+(done??'–')+' / '+goal.count+'</b>'+(info?'<small class="step-info">'+info+'</small>':'')+'</li>';
}
const followups=new Map(tasks.map(task=>[task.id,[]]));
for(const task of tasks) {
  for(const id of task.previous||[]) followups.get(id)?.push(task);
}
function questButton(task) {
  return '<button data-guide="'+task.id+'">'+esc(task.name)+'</button>';
}
const guideDialog=document.createElement('dialog');
guideDialog.id='guide-dialog';
guideDialog.setAttribute('aria-labelledby','guide-title');
document.body.append(guideDialog);
guideDialog.addEventListener('close',()=>{
  if(!guideDialog.open) guideDialog.replaceChildren();
});
function showGuide(task) {
  const source='https://www.eftarkov.com/task/'+task.id;
  const before=(task.previous||[]).map(id=>byId.get(id)).filter(Boolean);
  const after=followups.get(task.id);
  const condition=t=>{
    const [from,to]=before.includes(t)?[t,task]:[task,t];
    const values=to.conditions?.[from.id]||['complete'];
    return values.map(v=>({complete:'交付',active:'进行中',failed:'失败'})[v]||'待核对').join('或');
  };
  const chain=(title,list)=>list.length?'<div class="chain"><strong>'+title+'</strong>'+list.map(t=>'<div>'+questButton(t)+' <small>'+labels[status(t)]+'<br>条件 · '+condition(t)+'</small></div>').join('')+'</div>':'';
  const places=task.maps.filter(key=>maps[key]);
  const later=[...new Set(after.flatMap(t=>followups.get(t.id)))].filter(t=>t!==task&&!after.includes(t));
  const steps=task.goals.map(goal=>stepGuide(task,goal)).join('');
  const keys=(task.keys||[]).map(k=>stockName(k.item));
  guideDialog.innerHTML='<div class="dialog-title"><h2 id="guide-title">'+esc(task.name)+'</h2><button type="button" data-back aria-label="关闭攻略">返回</button></div>'+'<section class="guide"><div class="guide-summary"><div class="sub">'+esc(merchantName(task))+
    ' · '+(task.xp??0).toLocaleString()+' 经验'+(task.level?' · 等级 '+task.level:'')+(task.kappa?' · 安全箱前置':'')+'</div>'+
    (task.guide?'<p>'+esc(task.guide)+'</p>':'')+
    (keys.length?'<p>相关钥匙 · '+esc(keys.join('、'))+'</p>':'')+
    '<h3>目标与进度</h3><small class="sub">附近地标按直线距离估算，– 表示未记录。</small><ol>'+steps+'</ol><div class="chain">'+(el('edit-form')?[]:places).map(key=>locationLinks(task,key)).join('')+'</div>'+
    (before.length||after.length?'<h3>任务链</h3>'+chain('前置',before)+chain('后续',after)+(later.length?'<details><summary>再下一步 · '+later.length+' 项</summary>'+later.map(questButton).join(' ')+'</details>':'')+'<small class="sub">仅列已知关联，后续可能还有等级或其他条件。</small>':'')+'</div>'+
    '<div class="reader"><div class="pane-heading"><strong>中文百科</strong><button type="button" data-retry>重新加载</button><a target="_blank" rel="noopener noreferrer" href="'+source+'">单独打开 ↗</a></div>'+
    '<small class="sub">若百科空白，可重试或单独打开。任务步骤已在站内显示。</small><iframe title="中文任务攻略" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin" src="'+source+'"></iframe></div></section>';
  if(!guideDialog.open) guideDialog.showModal();
  guideDialog.scrollTop=0;
  guideDialog.querySelector('[data-back]').focus();
}
function handleGuideClick(event) {
  if(event.target.closest('[data-back]')) return guideDialog.close();
  if(event.target.closest('[data-retry]')) {
    const frame=guideDialog.querySelector('iframe');
    frame.src=frame.src;
    return;
  }

  const guide=event.target.closest('[data-guide]');
  if(guide) {
    if(event.ctrlKey || event.metaKey || event.shiftKey) return;
    const task=byId.get(guide.dataset.guide);
    if(!task) return;
    showGuide(task);
    event.preventDefault();
    return;
  }
  const locate=event.target.closest('[data-locate]');
  if(locate) {
    showTaskPins=true;
    selected=locate.dataset.locate;
    const task=byId.get(locate.dataset.quest);
    const point=window.TARKOV_MAPS.points[selected]?.filter(p=>p[0]===task.id)[Number(locate.dataset.point)];
    if(point?.[4]) labFloor=point[4];
    guideDialog.close();
    modal.close();
    selectedPin=null;
    filter='all';
    el('search').value=task.name;
    mapView=true;
    resetCamera();
    if(point)camera.focus=point;
    syncMapAddress();
    render();
  }
}
document.addEventListener('click',handleGuideClick,true);
modal.addEventListener('close',()=>{if(!modal.open) el('modal-body').replaceChildren();});
function links(task) {
  return '<a class="guide-link" aria-haspopup="dialog" href="https://www.eftarkov.com/task/'+task.id+'" target="_blank" rel="noopener noreferrer" data-guide="'+task.id+'">中文攻略</a>';
}
function openDialog(title, body) {
  el('modal-body').innerHTML='<div class="dialog-title"><h2>'+esc(title)+'</h2><button type="button" data-close aria-label="关闭">×</button></div>'+body;
  if (!modal.open) modal.showModal();
}
function edit(task) {
  const choices=['unknown','accepted','handed_in','failed'].map(key => '<option value="'+key+'" '+(status(task)===key?'selected':'')+'>'+({unknown:'未追踪',accepted:'进行中',handed_in:'已交付',failed:'失败'}[key])+'</option>').join('');
  openDialog(task.name,'<div class="detail-actions">'+links(task)+'</div><form id="edit-form"><label class="form-field">任务状态<select name="status">'+choices+'</select></label><div>'+task.goals.map(goal => '<label class="objective"><span>'+esc(goal.text)+(goal.maps.length?'<small class="sub"> · '+esc(goal.maps.filter(map=>Object.hasOwn(maps,map)).map(mapName).join('、'))+'</small>':'')+'</span><span><input type="number" min="0" max="'+goal.count+'" value="'+(recordedCount(task,goal)??'')+'" placeholder="未记录" name="'+goal.id+'"> / '+goal.count+'</span></label>').join('')+'</div><label class="form-field">备注<textarea name="note" maxlength="3000" placeholder="例如：宿舍点已踩，下次只去厂区。">'+esc(state.notes[task.id])+'</textarea></label><div class="dialog-actions"><button type="button" data-close>取消</button><button class="primary">保存</button></div></form>');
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
  const relevant = new Set(tasks.filter(t=>status(t)==='accepted').filter(activeMap).flatMap(t=>requirements(t).map(r=>r.key)));
  const sorted=Object.keys(items).sort((a,b)=>Number(relevant.has(b))-Number(relevant.has(a))||stockName(a).localeCompare(stockName(b),'zh'));
  openDialog('钥匙与道具','<p class="sub">留空表示待核对，填 0 表示确认没有。优先列出所选地图未完成目标所需的物资。</p><label class="form-field">日志统计起点（请按实际转生日调整）<input type="date" id="since" value="'+esc(state.since)+'"></label><label class="form-field">搜索物资<input type="search" id="item-search" placeholder="钥匙、MS2000、摄像机"></label><form id="stock-form"><div id="stock-list" class="catalog-results"></div><div class="dialog-actions"><button type="button" data-close>取消</button><button class="primary">保存</button></div></form>');
  const draft={...state.stock};
  const draw=()=>{
    const query=el('item-search').value.trim();
    el('stock-list').innerHTML=sorted.filter(key=>textMatch(stockName(key),query)).map(key=>
      '<label class="stock-row"><span>'+esc(stockName(key))+(relevant.has(key)?'<small>待办任务所需</small>':'')+
      '</span>'+stockInput(key,draft[key])+'</label>').join('') || '<p>没有找到该道具。</p>';
  };
  el('item-search').oninput=draw;
  el('stock-list').oninput=event=>{if(event.target.dataset.stock)setStock(draft,event.target);};
  el('stock-form').onsubmit=event=>{event.preventDefault();state.stock=draft;state.since=el('since').value;save();modal.close();render();};
  draw();
}
function add() {
  openDialog('从任务目录添加','<label class="form-field">搜索任务<input id="catalog-search" type="search" placeholder="输入任务名称"></label><div id="catalog-results" class="catalog-results"></div>');
  const draw=()=>{const query=el('catalog-search').value.trim();el('catalog-results').innerHTML=tasks.filter(t=>(query || activeMap(t))&&textMatch(t.name+' '+t.en,query)).slice(0,35).map(t=>'<button data-track="'+t.id+'">'+esc(t.name)+' <small class="sub">'+esc(merchantName(t))+'</small></button>').join('')||'<p>没有找到任务。</p>';};
  el('catalog-search').oninput=draw; draw();
}
function acceptReport(report, {resumeLocal=false}={}) {
  if(historical)throw Error('历史档案已暂停日志导入，请切换到最新档案。');
  if (report?.source!=='pve_quest_notifications_only' || !Array.isArray(report.latest_events_by_quest)) throw Error('请选择 PvE 助手导出的进度 JSON。');
  const firstImport=!Object.keys(state.events).length&&!Object.keys(state.manual).length;
  let updated=0;
  let changed=resumeLocal && !state.autoSync;
  if(resumeLocal) state.autoSync=true;
  for(const e of report.latest_events_by_quest) {
    if(!e || typeof e.quest_id!=='string' || !/^[a-f0-9]{24}$/.test(e.quest_id) ||
       !['accepted','handed_in','failed'].includes(e.last_observed_event) ||
       !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(e.event_time)) continue;
    if(profiles.active!=='original' && state.since && e.event_time.slice(0,10)<state.since) continue;
    const previous=state.events[e.quest_id];
    if(previous && (previous.time>e.event_time || (previous.time===e.event_time && previous.status===e.last_observed_event))) continue;
    state.events[e.quest_id]={status:e.last_observed_event,time:e.event_time};
    updated++;
    changed=true;
  }
  if(profiles.active==='original' && localMode && report.local_observations) {
    for(const [questId, counts] of Object.entries(report.local_observations)) {
      const task=byId.get(questId);
      if(!task || !counts) continue;
      for(const goal of task.goals) {
        if(!Object.hasOwn(counts,goal.id) || Object.hasOwn(state.counts[questId]||{},goal.id)) continue;
        (state.counts[questId]??={})[goal.id]=Math.min(goal.count,qty(counts[goal.id]));
        changed=true;
      }
    }
  }
  const confirmed=typeof report.last_pve_profile_confirmation==='string'?report.last_pve_profile_confirmation.slice(0,16):'';
  if(confirmed>state.confirmed){state.confirmed=confirmed;changed=true;}
  if(firstImport && updated && filter==='all' && !el('search').value && tasks.some(t=>status(t)==='accepted'))filter='open';
  if(changed) render();
  if(!changed || save()) {
    const unknown=Object.entries(state.events).filter(([id,event])=>
      !byId.has(id) && event.status==='accepted' && (!state.since || event.time.slice(0,10)>=state.since)).length;
    el('sync-info').textContent='日志已扫描 · '+(updated?'更新 '+updated+' 项':'无新事件')+
      (unknown?' · '+unknown+' 项待补目录资料':'')+
      (state.confirmed?' · PvE 角色确认 '+state.confirmed:'');
  }
}
const importHint='进度保存在此浏览器。可从本机 Logs 文件夹导入。';
const clearedHint='进度已清除。点击导入进度可重新读取本机日志。';
function stopAutoRefresh() {
  clearInterval(autoRefreshTimer);
  el('auto-refresh').checked=false;
}
// Directory handles can be cloned into IndexedDB. Permission is checked on each visit.
async function directoryStore(action, handle) {
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('tarkov-mission-desk',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('folders');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const transaction=db.transaction('folders',action==='get'?'readonly':'readwrite');
      const folders=transaction.objectStore('folders');
      const request=action==='put'?folders.put(handle,'logs'):folders[action]('logs');
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onabort=()=>reject(transaction.error);
    });
  } finally { db.close(); }
}
async function restoreDirectory() {
  const revision=progressRevision;
  try {
    const directory=await directoryStore('get');
    if(!directory || revision!==progressRevision) return;
    const permission=await directory.queryPermission({mode:'read'});
    if(revision!==progressRevision) return;
    logDirectory=directory;
    if(permission==='granted') await sync({automatic:true});
    else el('sync-info').textContent='已记住 Logs 目录，点击「刷新日志」恢复读取权限。';
  } catch {
    el('sync-info').textContent='浏览器无法恢复日志目录，请点击「刷新日志」重新连接。';
  }
}
function refreshControls() {
  el('auto-refresh-option').hidden=historical||!(localMode || logDirectory);
  if(historical)el('sync').disabled=true;
  if(!historical && state.autoSync && (localMode||logDirectory) && timerWanted() && !el('auto-refresh').checked) startTimer();
}
async function sync({choose=false,automatic=false}={}) {
  if(historical)return;
  if(automatic && !localMode && !logDirectory) return;
  if(!localMode && !canLinkLogs) {el('log-folder').click();return;}
  const revision=++progressRevision;
  el('sync').disabled=true;
  el('sync-info').textContent='正在扫描本机 PvE 日志…';
  try {
    let report;
    let rememberFailed=false;
    if(localMode) {
      const response=await fetch('/api/events',{cache:'no-store'});
      if(!response.ok) throw Error('暂时无法读取本机日志，可重试或导入进度。');
      report=await response.json();
    } else {
      const directory=choose || !logDirectory
        ? await window.showDirectoryPicker({id:'tarkov-pve-logs',mode:'read'})
        : logDirectory;
      if(directory===logDirectory) {
        const access=automatic ? await directory.queryPermission({mode:'read'})
          : await directory.requestPermission({mode:'read'});
        if(access!=='granted') {
          stopAutoRefresh();
          el('sync-info').textContent='点击「刷新日志」授权读取，或通过「导入进度」更换目录。';
          return;
        }
      }
      report=await tarkovLogImport.fromDirectory(directory);
      if(revision!==progressRevision) return;
      if(directory!==logDirectory) {
        try { await directoryStore('put',directory); }
        catch { rememberFailed=true; }
      }
      if(revision!==progressRevision) return;
      logDirectory=directory;
      refreshControls();
    }
    if(revision!==progressRevision) return;
    acceptReport(report,{resumeLocal:true});
    refreshControls();
    if(rememberFailed) el('sync-info').textContent+=' · 当前浏览器仅能在本次打开期间记住目录';
  } catch(error) {
    if(revision!==progressRevision) return;
    if(automatic) stopAutoRefresh();
    if(error.name==='NotAllowedError' || error.name==='SecurityError') {
      stopAutoRefresh();
      logDirectory=undefined;
      refreshControls();
      el('sync-info').textContent='日志目录访问受限。可重新选择目录，或在导入进度里单次读取。';
    } else {
      el('sync-info').textContent=error.name==='AbortError'?'已取消选择日志目录。':(error.message||'无法读取本机日志。');
    }
  } finally {
    el('sync').disabled=false;
  }
}
async function importProgress(input, read) {
  if(!input.files.length) return;
  const source=[...input.files];
  input.value='';
  const revision=++progressRevision;
  el('sync-info').textContent='正在读取所选文件…';
  try {
    const report=await read(source);
    if(revision===progressRevision) acceptReport(report);
  } catch(error) {
    if(revision===progressRevision) el('sync-info').textContent=error.message||'无法导入进度。';
  }
}
el('maps').onclick=event=>{
  const button=event.target.closest('[data-map]');
  if(!button) return;
  selected=button.dataset.map;
  mapView=Object.hasOwn(maps,selected);
  selectedPin=null;resetCamera();syncMapAddress();render();
};
document.querySelector('.stats').onclick=event=>{const button=event.target.closest('[data-filter]');if(button){filter=button.dataset.filter;el('filter').value=filter;render();}};
el('filter').onchange=event=>{filter=event.target.value;render();};
el('search').oninput=render;
el('inventory').onclick=inventory;
el('add').onclick=add;
el('tasks').onclick=event=>{
  if(event.target.closest('[data-browse]')) return switchTasks('all');
  const start=event.target.closest('[data-start]');
  if(start) return trackTask(start.dataset.start);
  const button=event.target.closest('[data-edit]');
  if(button) edit(byId.get(button.dataset.edit));
  const photo=event.target.closest('[data-image]');
  if(photo) openDialog(photo.dataset.caption,'<figure class="lightbox"><img src="'+esc(photo.dataset.image)+'" alt="'+esc(photo.dataset.caption)+'" referrerpolicy="no-referrer"><figcaption><a href="'+esc(photo.dataset.credit)+'" target="_blank" rel="noopener noreferrer">查看图片来源</a></figcaption></figure>');
};
el('tasks').onchange=event=>{
  const input=event.target;
  if(input.matches('input[data-goal]')) {
    updateGoal(input);
    if(['raid','ready','verify','blocked'].includes(filter)) render();
  } else if(input.matches('input[data-stock]')) {
    setStock(state.stock,input);
    save();
    render();
  }
};
el('map-view').onclick=()=>{
  mapView=!mapView;
  if(mapView && (selected==='all'||selected==='other')) selected='customs';
  selectedPin=null;resetCamera();syncMapAddress();render();
};
el('map-panel').onclick=event=>{
  camera.focus=null;
  const pin=event.target.closest('[data-pin]'), exit=event.target.closest('[data-exit]');
  if(!pin&&!exit) return;
  selectedPin=pin?.dataset.pin||exit.dataset.exit;
  el('map-detail').parentElement.scrollTop=0;
  renderMap(visibleTasks);renderTaskPane();
  const target=el('map-panel').querySelector('[aria-pressed="true"][data-pin],[aria-pressed="true"][data-exit]');
  target?.focus({preventScroll:true});
};
el('map-detail').onclick=event=>{
  if(!event.target.closest('[data-clear-pin]')) return;
  camera.focus=null;
  selectedPin=null;renderMap(visibleTasks);renderTaskPane();
};
el('map-panel').onchange=event=>{
  if(event.target.id==='task-pins') {
    showTaskPins=event.target.checked;
    if(!showTaskPins && selectedTaskIds.length)selectedPin=null;
    renderMap(visibleTasks);renderTaskPane();el('task-pins').focus();
    return;
  }
  if(event.target.id==='callouts') {
    useCallouts=event.target.checked;
    renderMap(visibleTasks);
    return;
  }
  if(event.target.id==='overlay-floor') {
    overlayLevels[selected]=event.target.value;
    renderMap(visibleTasks);
    return;
  }
  if(event.target.id==='map-floor') {
    labFloor=event.target.value;resetCamera();selectedPin=null;renderMap(visibleTasks);renderTaskPane();el('map-floor')?.focus();
    return;
  }
  if(event.target.id!=='show-exits') return;
  showExits=event.target.checked;
  if(!showExits && !el('map-panel').querySelector('[data-pin][aria-pressed="true"]')) selectedPin=null;
  renderMap(visibleTasks);renderTaskPane();el('show-exits')?.focus();
};
modal.onclick=event=>{
  if(event.target.closest('[data-close]')) modal.close();
  const button=event.target.closest('[data-track]');
  if(button)edit(byId.get(button.dataset.track));
};
el('sync').onclick=()=>sync();
el('auto-refresh').onchange=event=>{
  try{localStorage.setItem(timerKey,event.target.checked?'on':'off');}
  catch{el('sync-info').textContent='浏览器无法保存定时刷新设置。';}
  if(!event.target.checked){stopAutoRefresh();return;}
  startTimer();
};
function startTimer(){
  clearInterval(autoRefreshTimer);
  el('auto-refresh').checked=true;
  autoRefreshTimer=setInterval(()=>{
    if(document.hidden || guideDialog.open || modal.open || el('sync').disabled || document.activeElement?.matches('[data-goal],[data-stock]')) return;
    sync({automatic:true});
  },60000);
};
el('import').onclick=()=>{
  openDialog('导入与备份','<p>选择《逃离塔科夫》游戏目录里的 <strong>Logs</strong> 文件夹。浏览器只读取日志中的 PvE 任务事件。</p>'+
    '<div class="dialog-actions"><button type="button" data-pick="file">选择进度 JSON</button>'+
    '<button type="button" data-pick="log-folder">单次读取 Logs</button>'+
    (!localMode && canLinkLogs?'<button type="button" class="primary" data-pick="link-logs">连接 Logs 文件夹</button>':'')+'</div>');
  if(historical){
    el('modal-body').querySelector('.dialog-actions').remove();
    el('modal-body').querySelector('p').textContent='历史档案不读取日志，仍可下载或恢复当前档案的备份。';
  }
  mountBackup();
  for(const button of modal.querySelectorAll('[data-pick]')) button.onclick=()=>{
    modal.close();
    if(button.dataset.pick==='link-logs') sync({choose:true});
    else el(button.dataset.pick).click();
  };
};
el('log-folder').onchange=event=>importProgress(event.target,tarkovLogImport.fromFiles);
el('file').onchange=event=>importProgress(event.target,async ([file])=>JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
el('clear-progress').onclick=()=>{
  openDialog('清除本机进度','<p>仅清除「'+esc(currentProfile.name)+'」里的任务进度、备注、钥匙与道具记录。保留统计起点、其他档案和游戏日志。</p>'+
    '<div class="dialog-actions"><button type="button" data-close>取消</button><button type="button" class="primary" id="confirm-clear">确认清除</button></div>');
  el('confirm-clear').onclick=()=>{
    const next={...blank(),since:state.since,autoSync:false};
    try { localStorage.setItem(storageKey,JSON.stringify(next)); }
    catch { modal.close();el('sync-info').textContent=SAVE_ERROR;return; }
    progressRevision++;
    stopAutoRefresh();
    state=next;
    logDirectory=undefined;
    refreshControls();
    if(!historical && !localMode && canLinkLogs) directoryStore('delete').catch(()=>{});
    filter='all';
    selectedPin=null;
    modal.close();
    render();
    el('sync-info').textContent=clearedHint;
  };
};
window.addEventListener('storage',event=>{
  if(event.key===profileKey){
    progressRevision++;stopAutoRefresh();
    location.reload();return;
  }
  if(event.key===timerKey){stopAutoRefresh();refreshControls();return;}
  if(event.key!==storageKey) return;
  progressRevision++;
  state=load();
  if(!state.autoSync && !Object.keys(state.events).length) {
    stopAutoRefresh();
    logDirectory=undefined;
    refreshControls();
  }
  render();
  el('sync-info').textContent=state.autoSync ? importHint : (Object.keys(state.events).length ? importHint : clearedHint);
});
window.addEventListener('hashchange',()=>{
  const map=new URLSearchParams(location.hash.slice(1)).get('map');
  if(!Object.hasOwn(maps,map)) return;
  selected=map;mapView=true;selectedPin=null;resetCamera();render();
});
refreshControls();
render();
el('profiles').textContent=historical?'历史档案':'转生档案';
el('profiles').title=currentProfile.name;
if(profiles.list.length>1)document.querySelector('.brand small').textContent=(historical?'历史 · ':'当前 · ')+currentProfile.name;
if(historical)el('sync-info').textContent='历史档案 · '+currentProfile.name+' · 已暂停日志同步';
else if(localMode && state.autoSync) sync();
else el('sync-info').textContent=state.autoSync || Object.keys(state.events).length ? importHint : clearedHint;
if(!historical && !localMode && state.autoSync && canLinkLogs) restoreDirectory();
