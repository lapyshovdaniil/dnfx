"use strict";

window.overtimeModel=(()=>{
  const norm=8*3600;
  function snapshot(data,who,date,baseDay){
    const grouped=new Map(),entries=[];
    for(const log of data.logs||[]){
      if(log.who!==who||(log.date||baseDay)!==date)continue;
      const raw=log.seconds??Number(log.hours)*3600;
      const seconds=Number.isFinite(raw)&&raw>=0?Math.round(raw):0;
      if(!seconds)continue;
      const key=[log.sourceId||log.sourceName||"legacy",log.issueId||log.issueKey||log.work||"unknown"].join("|");
      if(!grouped.has(key))grouped.set(key,{key,title:log.work||log.issueKey||"Старая запись",source:log.sourceName||"Старая запись",seconds:0,comments:[]});
      const row=grouped.get(key);row.seconds+=seconds;
      if(log.comment&&!row.comments.includes(log.comment))row.comments.push(log.comment);
      entries.push([log.id||"",key,seconds,log.comment||""]);
    }
    const base=who===0&&date===baseDay?14400:0;
    if(base)grouped.set("demo-base",{key:"demo-base",title:"Демонстрационные списания",source:"Детализация задач отсутствует",seconds:base,comments:[]});
    const rows=[...grouped.values()].sort((a,b)=>a.key.localeCompare(b.key));
    const total=rows.reduce((sum,row)=>sum+row.seconds,0);
    return {who,date,norm,total,extra:Math.max(0,total-norm),rows,fingerprint:JSON.stringify({who,date,base,entries:entries.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))})};
  }
  function latest(data,who,date){return (data.overtimeRequests||[]).filter(r=>r.who===who&&r.date===date).slice().sort((a,b)=>b.revision-a.revision)[0]||null;}
  function matching(data,snap){const request=latest(data,snap.who,snap.date);return request?.snapshot.fingerprint===snap.fingerprint?request:null;}
  function create(data,snap,approvers,reason,makeId,now){
    if(snap.extra<=0)throw Error("Переработки за этот день нет.");
    const ids=[...new Set(approvers)].filter(id=>Number.isInteger(id)&&id>=0&&id<5&&id!==snap.who);
    if(!ids.length)throw Error("Выберите хотя бы одного согласующего.");
    const existing=matching(data,snap);
    if(existing&&["pending","approved"].includes(existing.status))return {request:existing,tasks:[],duplicate:true};
    const previous=latest(data,snap.who,snap.date);
    if(previous?.status==="pending"){
      previous.status="superseded";
      for(const task of data.tasks||[])if(task.overtimeRequestId===previous.id){task.done=true;task.overtimeDecision="superseded";}
    }
    const request={id:makeId(),who:snap.who,date:snap.date,revision:(previous?.revision||0)+1,snapshot:JSON.parse(JSON.stringify(snap)),reason:reason.trim(),status:"pending",createdAt:now,approvers:ids.map(who=>({who,decision:"pending"}))};
    (data.overtimeRequests??=[]).push(request);
    return {request,duplicate:false};
  }
  function decide(data,id,who,decision,note,now){
    const r=(data.overtimeRequests||[]).find(r=>r.id===id);
    if(!r||r.status!=="pending")throw Error("Этот запрос уже рассмотрен или заменён новым.");
    const approver=r.approvers.find(a=>a.who===who);
    if(!approver||approver.decision!=="pending")throw Error("Нет доступного решения для этого профиля.");
    if(!["approved","rejected"].includes(decision))throw Error("Неизвестное решение.");
    if(decision==="rejected"&&!note.trim())throw Error("Укажите причину отклонения.");
    Object.assign(approver,{decision,note:note.trim(),decidedAt:now});
    r.status=r.approvers.some(a=>a.decision==="rejected")?"rejected":r.approvers.every(a=>a.decision==="approved")?"approved":"pending";
    for(const task of data.tasks||[]){
      if(task.overtimeRequestId!==r.id)continue;
      const a=r.approvers.find(a=>a.who===task.who);
      task.done=r.status!=="pending"||a.decision!=="pending";
      task.overtimeDecision=a.decision!=="pending"?a.decision:r.status==="rejected"?"cancelled":"pending";
    }
    return r;
  }
  return {norm,snapshot,latest,matching,create,decide};
})();
