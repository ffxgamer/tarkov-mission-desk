'use strict';

const tarkovLogImport = (() => {
  const modePattern = /\bSession mode:\s*(\w+)/i;
  const profilePattern = /\b(?:Select(?:ed)?Profile|CompleteSelectedProfile)\s+ProfileId:(\w+)\s+AccountId:(\d+)/;
  const questPattern = /^([a-f0-9]{24})(?:\s|$)/i;
  const statuses = new Map([[10,'accepted'],[11,'failed'],[12,'handed_in']]);
  const filePattern = / (application|push-notifications)_[^/]*\.log$/i;
  const compare = (a,b) => a < b ? -1 : Number(a > b);

  function localTimestamp(date) {
    const pad = value => String(value).padStart(2,'0');
    return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+' '+
      pad(date.getHours())+':'+pad(date.getMinutes())+':'+pad(date.getSeconds());
  }

  function readPayload(body) {
    try { return JSON.parse(body); }
    catch {
      // Some records append explanatory text after the notification object.
      const end = body.lastIndexOf('\n}');
      if(end < 0) return null;
      try { return JSON.parse(body.slice(0,end+2)); }
      catch { return null; }
    }
  }

  async function readSession(files) {
    const entries=[];
    for(const {file,type} of files) {
      const content=await file.text();
      const headers=[...content.matchAll(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?:\.(\d+))?[^\r\n|]*\|[^\n]*/gm)];
      for(const [index,header] of headers.entries()) {
        const time=header[1]+'.'+(header[2]||'').padEnd(6,'0');
        if(type==='application') {
          const mode=modePattern.exec(header[0])?.[1];
          const profile=profilePattern.exec(header[0]);
          if(mode||profile) entries.push({time,mode:mode?.toLowerCase(),profile:profile?.slice(1).join(':')});
        } else if(header[0].includes('Got notification | ChatMessageReceived')) {
          const body=content.slice(header.index+header[0].length,headers[index+1]?.index).trim();
          const payload=readPayload(body), message=payload?.message;
          const status=statuses.get(Number(message?.type)), quest=questPattern.exec(message?.templateId || '');
          if(status && quest) entries.push({time,kind:1,status,quest:quest[1].toLowerCase(),id:message._id||payload.eventId,dt:message.dt});
        }
      }
    }
    return entries.sort((a,b)=>compare(a.time,b.time)||(a.kind||0)-(b.kind||0));
  }

  async function fromFiles(files) {
    const sessions=new Map();
    for(const file of files) {
      const type=filePattern.exec(file.name)?.[1].toLowerCase();
      if(!type) continue;
      const folder=(file.webkitRelativePath||file.name).split('/').slice(0,-1).join('/');
      if(!sessions.has(folder)) sessions.set(folder,[]);
      sessions.get(folder).push({file,type});
    }
    if(!sessions.size) throw Error('请选择游戏目录里的 Logs 文件夹。');
    let confirmed=null;
    const events=[];
    for(const session of sessions.values()) {
      let mode, profile;
      for(const entry of await readSession(session)) {
        if(entry.mode) {
          if(mode!==entry.mode) profile=undefined;
          mode=entry.mode;
        } else if(entry.profile) {
          profile=entry.profile;
          if(mode==='pve' && (!confirmed || confirmed.time<=entry.time)) confirmed=entry;
        } else if(mode==='pve' && profile) {
          let occurred=entry.time;
          if(Number.isSafeInteger(entry.dt) && entry.dt>0) {
            const date=new Date(entry.dt*1000);
            const parsed=Number.isFinite(date.getTime()) ? localTimestamp(date)+'.000000' : null;
            if(parsed && parsed<occurred) occurred=parsed;
          }
          events.push({...entry,profile,occurred});
        }
      }
    }
    if(!confirmed) throw Error('日志里没有确认到 PvE 角色，请选择完整的 Logs 文件夹。');
    const seen=new Set(), latest=new Map();
    events.sort((a,b)=>compare(a.occurred,b.occurred)||compare(a.time,b.time));
    for(const event of events) {
      if(event.profile!==confirmed.profile || seen.has(event.id)) continue;
      if(typeof event.id==='string') seen.add(event.id);
      latest.set(event.quest,{quest_id:event.quest,last_observed_event:event.status,event_time:event.occurred.slice(0,19)});
    }
    return {source:'pve_quest_notifications_only',last_pve_profile_confirmation:confirmed.time.slice(0,19),latest_events_by_quest:[...latest.values()]};
  }

  async function fromDirectory(directory) {
    const files=[];
    for await(const session of directory.values()) {
      if(session.kind!=='directory' || !session.name.startsWith('log_')) continue;
      for await(const entry of session.values()) {
        if(entry.kind!=='file' || !filePattern.test(entry.name)) continue;
        files.push({name:entry.name,webkitRelativePath:session.name+'/'+entry.name,
          text:async ()=>(await entry.getFile()).text()});
      }
    }
    return fromFiles(files);
  }

  return {fromFiles,fromDirectory};
})();
