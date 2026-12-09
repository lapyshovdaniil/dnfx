"use strict";

window.portalMail = (() => {
  const folders={inbox:"Входящие",sent:"Отправленные",drafts:"Черновики",archive:"Архив",trash:"Удалённые"};
  const addresses=["nikolay.kotov@example.org","irina.belova@example.org","dmitry.levin@example.org","anton.krylov@example.org","roman.titov@example.org"];
  const dialog=document.createElement("dialog");
  dialog.id="portalMailbox";dialog.setAttribute("aria-labelledby","mailTitle");document.body.append(dialog);
  let folder="inbox",selectedId=null,query="",filter="all",editing=null,owner=state.active;
  const button=(action,label,extra="")=>'<button type="button" data-mail="'+action+'" '+extra+'>'+label+'</button>';
  const overrides=()=>((state.mailOverrides??={})[state.active]??={});
  function messages() {
    const seeds=state.active===0?letters.map(([sender,subject,body],i)=>({id:"seed-"+i,sender,email:addresses[[1,4,2,3][i]],senderId:[1,4,2,3][i],subject,body,date:"2026-11-02T15:00:00",read:state.read.includes(i),folder:"inbox",to:addresses[0]})):[];
    const approvals=(state.approvalMail||[]).filter(m=>m.to===state.active).map(m=>({id:"approval-"+m.id,sender:people[m.from][0],email:addresses[m.from],senderId:m.from,subject:(m.invalidatedAt?"[Неактуально] ":"")+"Согласование отпуска · "+range(m),body:(m.invalidatedAt?m.invalidatedReason+". Этот запрос больше не доступен для согласования.\n\n":"")+m.kind+"\nС "+format(m.start,{dateStyle:"short"})+" по "+format(m.end,{dateStyle:"short"})+(m.invalidatedAt?"":"\n\nПрошу согласовать отпуск. Заявка доступна по кнопке ниже."),date:m.date,read:m.read,folder:"inbox",to:addresses[m.to],leaveId:m.invalidatedAt?null:m.leaveId}));
    return [...approvals,...seeds,...(state.mailMessages||[]).filter(m=>m.owner===state.active)].map(m=>({...m,senderId:m.senderId??m.owner,...overrides()[m.id]})).sort((a,b)=>b.date.localeCompare(a.date));
  }
  function patch(id,data){Object.assign(overrides()[id]??={},data);save();}
  function preview(){return messages().filter(m=>m.folder==="inbox").slice(0,4).map(m=>'<button data-mail-preview="'+esc(m.id)+'" class="mailrow '+(m.read?"":"unread")+'"><small>'+short(m.date.slice(0,10))+'</small><b>'+esc(m.sender)+'</b><span class="subject">'+esc(m.subject)+'</span></button>').join("")||empty("Писем пока нет.");}
  function open(id){folder="inbox";query="";filter="all";selectedId=id||null;editing=null;owner=state.active;if(id)patch(id,{read:true});paint();if(!dialog.open)dialog.showModal();}
  function choose(id){selectedId=id;editing=null;patch(id,{read:true});paint();}
  function persistDraft(){
    if(!editing)return;
    const f=dialog.querySelector("#mailCompose");if(!f)return;
    const data=Object.fromEntries(new FormData(f));
    Object.assign(editing,data,{date:new Date().toISOString()});
    state.mailMessages??=[];
    const i=state.mailMessages.findIndex(m=>m.id===editing.id);
    if(i<0)state.mailMessages.push({...editing});else state.mailMessages[i]={...editing};
    save();
  }
  function compose(mode){
    persistDraft();const m=messages().find(x=>x.id===selectedId);
    editing={id:uid(),owner:state.active,folder:"drafts",sender:people[state.active][0],email:addresses[state.active],to:mode==="reply"?m?.email||"":"",cc:"",subject:mode&&m?(mode==="reply"?"Re: ":"Fwd: ")+m.subject:"",body:mode&&m?"\n\n———— Исходное сообщение ————\n"+m.sender+"\n"+m.body:"",date:new Date().toISOString(),read:true};
    selectedId=null;paint();dialog.querySelector('[name="to"]').focus();
  }
  function reader(m){
    if(editing)return '<form id="mailCompose" class="pm-compose"><div class="pm-read-heading"><h3>Новое сообщение</h3><span class="pm-tag">Черновик · локально</span></div><label>Кому<input name="to" required value="'+esc(editing.to||"")+'" placeholder="name@example.org; name@example.org"></label><label>Копия<input name="cc" value="'+esc(editing.cc||"")+'" placeholder="Адреса через точку с запятой"></label><label>Тема<input name="subject" required maxlength="200" value="'+esc(editing.subject||"")+'" placeholder="О чём письмо?"></label><label class="pm-body-label">Сообщение<textarea aria-label="Сообщение" name="body" required placeholder="Напишите сообщение…">'+esc(editing.body||"")+'</textarea></label><p class="pm-local-note">Демонстрационный режим: письмо сохранится в «Отправленных» этого браузера. Outlook пока не подключён.</p><div class="pm-actions"><button class="primary" type="submit">Отправить · демо</button>'+button("save-draft","Сохранить черновик")+'</div></form>';
    if(!m)return '<div class="pm-empty"><span class="pm-envelope" aria-hidden="true">✉</span><h3>Всё важное — в одном месте</h3><p>Выберите письмо, чтобы прочитать его,<br>или напишите новое сообщение.</p>'+button("compose","Написать письмо",'class="pm-outline"')+'</div>';
    return '<div class="pm-read-heading">'+button("back","← К списку",'class="pm-back"')+'<h3>'+esc(m.subject||"Без темы")+'</h3><div class="pm-actions">'+(m.folder==="drafts"?button("edit","Продолжить черновик"):button("reply","Ответить")+button("forward","Переслать"))+'</div></div><div class="pm-sender">'+(Number.isInteger(m.senderId)?personAvatar(m.senderId):'<span class="avatar">'+esc(m.sender.slice(0,2).toUpperCase())+'</span>')+'<div>'+ (Number.isInteger(m.senderId)?'<button type="button" class="employee-text-link" data-person-open="'+m.senderId+'">'+esc(m.sender)+'</button>':'<b>'+esc(m.sender)+'</b>')+'<small>'+esc(m.email||"")+'</small><small>Кому: '+esc(m.to||addresses[state.active])+(m.cc?" · Копия: "+esc(m.cc):"")+'</small></div><time>'+esc(format(m.date.slice(0,10),{dateStyle:"medium"}))+'</time></div><div class="pm-message-body">'+esc(m.body||"")+'</div>'+(m.leaveId?button("approval","Открыть заявку",'class="pm-outline" data-id="'+esc(m.leaveId)+'"'):"");
  }
  function paint(){
    const all=messages(),m=all.find(x=>x.id===selectedId);
    const list=all.filter(x=>x.folder===folder&&(filter!=="unread"||!x.read)&&[x.sender,x.subject,x.body,x.to].join(" ").toLowerCase().includes(query.toLowerCase()));
    dialog.innerHTML='<div class="pm-shell"><div class="pm-heading"><div><h2 id="mailTitle">Почта</h2><p>'+esc(people[state.active][0])+' <span class="pm-tag">Демо · Outlook не подключён</span></p></div>'+button("close","×",'class="round" aria-label="Закрыть почту"')+'</div><div class="pm-toolbar"><label class="pm-search"><span class="sr-only">Поиск по почте</span><input id="mailSearch" type="search" value="'+esc(query)+'" placeholder="Поиск по почте"></label>'+button("compose","＋ Написать",'class="primary"')+(m&&!editing?button("read",m.read?"Не прочитано":"Прочитано")+button("archive","В архив")+button(m.folder==="trash"?"restore":"trash",m.folder==="trash"?"Восстановить":"Удалить"):"")+'</div><div class="pm-workspace '+(m||editing?"pm-has-reader":"")+'"><nav class="pm-folders" aria-label="Почтовые папки"><small>МОЯ ПОЧТА</small>'+Object.entries(folders).map(([id,title])=>button("folder",'<span>'+title+'</span><span class="pm-count">'+all.filter(x=>x.folder===id&&(id!=="inbox"||!x.read)).length+'</span>','data-id="'+id+'" aria-current="'+(folder===id?"page":"false")+'"')).join("")+'<p class="pm-sidebar-note">Письма и черновики хранятся на этом устройстве.</p></nav><section class="pm-list" aria-label="Список писем"><div class="pm-list-heading"><h3>'+folders[folder]+'</h3><label><span class="sr-only">Фильтр писем</span><select id="mailFilter"><option value="all">Все письма</option><option value="unread" '+(filter==="unread"?"selected":"")+'>Непрочитанные</option></select></label></div><div class="pm-letters">'+(list.map(x=>button("select",'<div><b>'+esc(x.sender)+'</b><time>'+short(x.date.slice(0,10))+'</time></div><strong>'+esc(x.subject||"Без темы")+'</strong><p>'+esc(x.body.slice(0,110))+'</p>','data-id="'+esc(x.id)+'" class="pm-letter '+(!x.read?"pm-unread ":"")+'" aria-pressed="'+(x.id===selectedId)+'"')).join("")||'<p class="empty">'+(query?"Ничего не найдено. Попробуйте другой запрос.":"В этой папке пока нет писем.")+'</p>')+'</div></section><section class="pm-reader" aria-label="Чтение и создание письма">'+reader(m)+'</section></div></div>';
  }
  dialog.addEventListener("click",e=>{
    const b=e.target.closest("[data-mail]");if(!b)return;
    const action=b.dataset.mail,id=b.dataset.id,m=messages().find(x=>x.id===selectedId);
    if(action==="close"){persistDraft();dialog.close();return;}
    if(action==="folder"){persistDraft();editing=null;folder=id;selectedId=null;paint();return;}
    if(action==="select"){persistDraft();choose(id);return;}
    if(action==="compose"||action==="reply"||action==="forward"){compose(action==="compose"?null:action);return;}
    if(action==="save-draft"){persistDraft();editing=null;selectedId=null;folder="drafts";paint();toast("Черновик сохранён в браузере");return;}
    if(action==="edit"){editing={...m};paint();return;}
    if(action==="back"){persistDraft();editing=null;selectedId=null;paint();return;}
    if(action==="approval"){dialog.close();vacationPlanner.openRecord(id);return;}
    if(!m)return;
    if(action==="read")patch(m.id,{read:!m.read});
    if(["archive","trash","restore"].includes(action)){patch(m.id,{folder:action==="restore"?(m.previousFolder||"inbox"):action,previousFolder:m.folder});selectedId=null;}
    paint();
  });
  dialog.addEventListener("input",e=>{
    if(e.target.id==="mailSearch") {const pos=e.target.selectionStart;query=e.target.value;paint();const input=dialog.querySelector("#mailSearch");input.focus();input.setSelectionRange(pos,pos);}
  });
  dialog.addEventListener("change",e=>{if(e.target.id==="mailFilter"){filter=e.target.value;paint();}else if(e.target.closest("#mailCompose"))persistDraft();});
  dialog.addEventListener("cancel",()=>persistDraft());
  dialog.addEventListener("submit",e=>{
    if(e.target.id!=="mailCompose")return;e.preventDefault();
    const data=Object.fromEntries(new FormData(e.target));
    const valid=s=>s.split(/[;,]/).filter(x=>x.trim()).every(x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim()));
    if(!valid(data.to)||!valid(data.cc)){toast("Проверьте адреса получателей");return;}
    persistDraft();const m=state.mailMessages.find(x=>x.id===editing.id);Object.assign(m,data,{folder:"sent",date:new Date().toISOString()});
    delete overrides()[m.id];selectedId=m.id;editing=null;folder="sent";save();paint();toast("Демо-письмо сохранено в «Отправленных»");
  });
  document.addEventListener("click",e=>{const b=e.target.closest("[data-mail-preview]");if(b)open(b.dataset.mailPreview);});
  document.addEventListener("portal-render",()=>{if(owner!==state.active){editing=null;selectedId=null;owner=state.active;if(dialog.open)dialog.close();}});
  return {open,preview};
})();
render();
