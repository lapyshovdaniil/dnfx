"use strict";

window.overtimePlanner=(()=>{
  const panel=document.createElement("dialog");panel.id="overtimePlanner";panel.setAttribute("aria-labelledby","overtimeTitle");document.body.append(panel);
  const banner=document.createElement("div");banner.id="overtimeBanner";banner.hidden=true;document.querySelector(".intro-time").append(banner);
  let owner,date,query="",chosen=new Set(),requestId=null;
  const model=overtimeModel;
  const statusNames={pending:"На согласовании",approved:"Согласовано",rejected:"Отклонено",superseded:"Заменено новым запросом",cancelled:"Рассмотрение завершено"};
  const action=(act,text,attrs="")=>'<button type="button" data-overtime="'+act+'" '+attrs+'>'+text+'</button>';
  const snapshot=()=>model.snapshot(state,owner,date,demoDay);
  function heading(title,subtitle){return '<div class="ot-heading"><div><h2 id="overtimeTitle">'+title+'</h2><p>'+esc(subtitle)+'</p></div>'+action("close","×",'class="round" aria-label="Закрыть согласование переработки"')+'</div>';}
  function totals(snap){return '<div class="ot-totals"><div><small>Списано за день</small><b>'+durationText(snap.total)+'</b></div><div><small>Норма</small><b>8 ч</b></div><div><small>Переработка</small><b>+'+durationText(snap.extra)+'</b></div></div>';}
  function rows(snap){return '<div class="ot-log-list">'+snap.rows.map(r=>'<div class="ot-log"><div><b>'+esc(r.title)+'</b><small>'+esc(r.source)+'</small>'+(r.comments.length?'<p>'+r.comments.map(esc).join('<br>')+'</p>':"")+'</div><strong>'+durationText(r.seconds)+'</strong></div>').join("")+'</div>';}
  function picker(){
    const words=query.trim().toLowerCase().split(/\s+/),manager=companyDirectory.getManager(owner);
    const found=companyDirectory.getEmployees().filter(p=>p.id!==owner&&words.every(w=>(p.name+" "+p.role+" "+p.department).toLowerCase().includes(w)));
    return found.map(p=>'<label class="tp-employee"><input type="checkbox" data-overtime-person="'+p.id+'" '+(chosen.has(p.id)?"checked":"")+'><span class="avatar">'+esc(p.initials)+'</span><span><b>'+esc(p.name)+'</b><small>'+esc(p.role)+(p.id===manager?" · Ваш руководитель":"")+'</small></span></label>').join("")||empty("Сотрудники не найдены.");
  }
  function selection(){return [...chosen].map(id=>'<span class="tp-chip">'+esc(people[id][0])+action("remove","×",'data-id="'+id+'" aria-label="Убрать '+esc(people[id][0])+'"')+'</span>').join("")||'<span class="detail">Никто не выбран</span>';}
  function paint(){
    if(requestId){paintRequest();return;}
    const snap=snapshot(),previous=model.latest(state,owner,date);
    const current=model.matching(state,snap);
    if(current&&["pending","approved"].includes(current.status)){requestId=current.id;paintRequest();return;}
    panel.innerHTML=heading("Согласование переработки",people[owner][0]+" · "+format(date,{dateStyle:"long"}))+'<div class="ot-content">'+totals(snap)+'<p class="ot-warning">За день списано больше 8 часов. Проверьте собранные задачи и отправьте переработку на согласование.</p>'+(previous?'<p class="detail">'+(previous.status==="rejected"?"Предыдущий запрос отклонён. Можно добавить пояснение и отправить новый.":"Списания изменились. Новый запрос заменит предыдущую версию согласования.")+'</p>':"")+'<h3>Задачи за день · '+snap.rows.length+'</h3>'+rows(snap)+'<form id="overtimeForm"><label>Почему потребовалась переработка<textarea name="reason" maxlength="2000" placeholder="Кратко опишите причину и результат работы"></textarea></label><div class="ot-approvers"><h3>Кому отправить</h3>'+(companyDirectory.getManager(owner)===null?'<p class="detail">Руководитель в справочнике не указан — выберите согласующего.</p>':'')+'<label>Поиск сотрудников<input type="search" id="overtimeSearch" placeholder="Имя, должность или департамент"></label><div id="overtimePeople">'+picker()+'</div><div class="tp-chosen" id="overtimeChosen">'+selection()+'</div></div><p class="ot-note">Каждый выбранный согласующий получит поручение. Переработка будет согласована после одобрения всех; отклонение завершит запрос.</p><p id="overtimeError" role="alert"></p><div class="ot-actions"><button class="primary" type="submit" '+(snap.extra<=0?"disabled":"")+'>Отправить на согласование</button>'+action("close","Позже")+'</div></form></div>';
  }
  function paintRequest(){
    const r=(state.overtimeRequests||[]).find(r=>r.id===requestId&&(r.who===state.active||r.approvers.some(a=>a.who===state.active)));
    if(!r){panel.close();return;}
    const me=r.approvers.find(a=>a.who===state.active),canDecide=r.status==="pending"&&me?.decision==="pending";
    const changed=model.snapshot(state,r.who,r.date,demoDay).fingerprint!==r.snapshot.fingerprint;
    panel.innerHTML=heading("Согласование переработки",people[r.who][0]+" · "+format(r.date,{dateStyle:"long"}))+'<div class="ot-content"><div class="ot-request-status">'+statusNames[r.status]+' · Версия '+r.revision+'</div>'+totals(r.snapshot)+(changed?'<p class="ot-warning">После отправки списания изменились. Здесь показаны задачи и время на момент запроса.</p>':"")+'<h3>Задачи в запросе</h3>'+rows(r.snapshot)+'<h3>Причина переработки</h3><p class="ot-reason">'+esc(r.reason||"Не указана")+'</p><h3>Согласующие</h3><div class="ot-decisions">'+r.approvers.map(a=>'<div>'+person(a.who)+'<span>'+statusNames[a.decision]+'</span>'+(a.note?'<p>'+esc(a.note)+'</p>':"")+'</div>').join("")+'</div>'+(canDecide?'<form id="overtimeDecisionForm"><label>Комментарий к решению<textarea name="note" maxlength="2000" placeholder="При отклонении укажите причину"></textarea></label><p id="overtimeError" role="alert"></p><div class="ot-actions"><button class="primary" name="decision" value="approved">Согласовать переработку</button><button name="decision" value="rejected">Отклонить</button></div></form>':"")+(r.who===state.active&&(changed||r.status==="rejected")?action("revise","Подготовить новый запрос",'class="ot-revise"'):"")+'</div>';
  }
  function open(day=demoDay){owner=state.active;date=day;requestId=null;query="";const manager=companyDirectory.getManager(owner);chosen=new Set(manager===null?[]:[manager]);paint();if(!panel.open)panel.showModal();}
  function openRequest(id){if(!(state.overtimeRequests||[]).some(r=>r.id===id&&(r.who===state.active||r.approvers.some(a=>a.who===state.active))))return;owner=state.active;requestId=id;paintRequest();if(panel.innerHTML&&!panel.open)panel.showModal();}
  function updateBanner(){
    const snap=model.snapshot(state,state.active,demoDay,demoDay),r=model.matching(state,snap);
    banner.hidden=snap.extra<=0;
    if(!banner.hidden)banner.innerHTML='<span>Переработка +'+durationText(snap.extra)+'</span>'+action("open",r?statusNames[r.status]:"Согласовать переработку");
  }
  panel.addEventListener("input",e=>{if(e.target.id==="overtimeSearch"){query=e.target.value;$("overtimePeople").innerHTML=picker();}});
  panel.addEventListener("change",e=>{if(e.target.matches("[data-overtime-person]")){const id=Number(e.target.dataset.overtimePerson);e.target.checked?chosen.add(id):chosen.delete(id);$("overtimeChosen").innerHTML=selection();}});
  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-overtime]");if(!b)return;
    if(b.dataset.overtime==="open")open();
    if(b.dataset.overtime==="close")panel.close();
    if(b.dataset.overtime==="remove"){chosen.delete(Number(b.dataset.id));$("overtimePeople").innerHTML=picker();$("overtimeChosen").innerHTML=selection();}
    if(b.dataset.overtime==="revise"){const r=state.overtimeRequests.find(r=>r.id===requestId);if(r?.who===state.active)open(r.date);}
  });
  panel.addEventListener("submit",e=>{
    if(!["overtimeForm","overtimeDecisionForm"].includes(e.target.id))return;e.preventDefault();
    try{
      const data=Object.fromEntries(new FormData(e.target)),latest=load();
      if(latest.active!==owner)throw Error("Профиль изменился. Откройте запрос заново.");
      if(e.target.id==="overtimeDecisionForm"){
        model.decide(latest,requestId,state.active,e.submitter?.value,data.note,new Date().toISOString());
      }else{
        const snap=model.snapshot(latest,owner,date,demoDay),result=model.create(latest,snap,[...chosen],data.reason,uid,new Date().toISOString());
        requestId=result.request.id;
        if(!result.duplicate){
          for(const approver of result.request.approvers){
            latest.tasks.unshift({id:uid(),kind:"overtime",overtimeRequestId:requestId,overtimeDecision:"pending",from:owner,who:approver.who,done:false,due:iso(new Date()),title:"Согласовать переработку · "+short(date),description:people[owner][0]+" · "+format(date,{dateStyle:"long"})+"\nСписано: "+durationText(snap.total)+" · Переработка: +"+durationText(snap.extra)+"\n\n"+snap.rows.map(r=>r.title+" — "+durationText(r.seconds)).join("\n")+(data.reason.trim()?"\n\nПричина: "+data.reason.trim():""),createdAt:new Date().toISOString()});
          }
        }
      }
      localStorage.setItem(key,JSON.stringify(latest));state=latest;render();paintRequest();toast("Запрос сохранён");
    }catch(error){$("overtimeError").textContent=error.message||"Не удалось сохранить запрос.";}
  });
  document.addEventListener("portal-render",()=>{updateBanner();if(panel.open&&owner!==state.active)panel.close();});
  updateBanner();
  return {open,openRequest,statusForTask:task=>statusNames[task.overtimeDecision]||"На согласовании"};
})();
