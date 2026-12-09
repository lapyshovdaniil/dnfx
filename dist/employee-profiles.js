"use strict";

window.employeeProfiles=(()=>{
  const emails=["nikolay.kotov@example.org","irina.belova@example.org","dmitry.levin@example.org","anton.krylov@example.org","roman.titov@example.org"];
  const panel=document.createElement("dialog");panel.id="employeeProfile";panel.setAttribute("aria-labelledby","employeeProfileTitle");document.body.append(panel);
  let who=0,viewer=0,mode="view",tab="overview",trail=[],draft=null,photoVersion=0;
  const action=(act,text,attrs="")=>'<button type="button" data-employee-action="'+act+'" '+attrs+'>'+text+'</button>';
  const photoSafe=value=>typeof value==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)&&value.length<400000?value:"";
  function get(id){
    const saved=state.employeeProfiles?.[id]||{};
    return {id,name:people[id][0],role:people[id][1],email:emails[id],initials:people[id][2],phone:typeof saved.phone==="string"?saved.phone:"",telegram:typeof saved.telegram==="string"&&/^[a-zA-Z0-9_]{5,32}$/.test(saved.telegram)?saved.telegram:"",location:typeof saved.location==="string"?saved.location:"Москва",about:typeof saved.about==="string"?saved.about:"",photo:photoSafe(saved.photo)};
  }
  function avatar(id,extra=""){
    const p=get(id);
    return '<span class="avatar '+esc(extra)+'">'+(p.photo?'<img src="'+p.photo+'" alt="">':esc(p.initials))+'</span>';
  }
  function link(id,label){return '<button type="button" class="employee-text-link" data-person-open="'+id+'">'+esc(label||people[id][0])+'</button>';}
  function open(id,edit=false){
    if(!Number.isInteger(id)||!people[id])return;
    if(panel.open&&mode==="view"&&!edit&&id!==who)trail.push(who);else if(!panel.open)trail=[];
    who=id;viewer=state.active;mode=edit&&id===viewer?"edit":"view";tab="overview";draft=mode==="edit"?{...get(id)}:null;photoVersion++;
    if(panel.open)panel.close();paint();panel.showModal();
  }
  function heading(){return '<div class="ep-heading"><div>'+(trail.length&&mode==="view"?action("back","← Назад к сотруднику",'class="link ep-back"'):'')+'<h2 id="employeeProfileTitle">'+(mode==="edit"?"Настройки моего профиля":who===state.active?"Мой профиль":"Карточка сотрудника")+'</h2><p>Диджитал Феникс · '+(mode==="edit"?"Личные данные и контакты":"Справочник компании")+'</p></div>'+action("close","×",'class="round" aria-label="Закрыть карточку сотрудника"')+'</div>';}
  function hero(p,detail){return '<div class="ep-hero">'+avatar(who,"ep-avatar")+'<div class="ep-identity"><div class="ep-name-line"><h3>'+esc(p.name)+'</h3>'+(who===state.active?'<span class="ep-you">Это вы</span>':"")+'</div><p>'+esc(p.role)+'</p><div class="ep-chips"><span>'+esc(detail.department)+'</span><span>'+esc(detail.direction)+'</span></div></div><div class="ep-hero-actions">'+(who===state.active?action("edit","Редактировать профиль",'class="primary"'):'<button type="button" class="primary" data-task-assign="'+who+'">Поручить задачу</button>')+'</div></div>';}
  function facts(detail){
    const primary=detail.projects[0];
    return '<section class="ep-card"><h4>Роль и направление</h4><dl class="card-facts"><div><dt>Должность</dt><dd>'+esc(people[who][1])+'</dd></div><div><dt>Направление</dt><dd>'+esc(detail.direction)+'</dd></div><div><dt>Департамент</dt><dd>'+esc(detail.department)+'</dd></div><div><dt>Основной продукт / проект</dt><dd>'+esc(primary?.name||"Не назначен")+'</dd></div><div class="card-fact-wide"><dt>Прямой руководитель</dt><dd>'+(detail.manager===null?"Не указан в демо-структуре":link(detail.manager))+'</dd></div></dl><p class="ep-caption">Рабочие данные из справочника компании.</p></section>';
  }
  function contactRow(label,value,href,field){return '<div class="ep-contact"><div><small>'+label+'</small>'+(value?(href?'<a href="'+esc(href)+'" '+(href.startsWith("https:")?'target="_blank" rel="noopener noreferrer"':"")+'>'+esc(value)+'</a>':'<span>'+esc(value)+'</span>'):'<span class="ep-empty-value">Не указан</span>')+'</div>'+(value&&field?action("copy","Копировать",'data-field="'+field+'" aria-label="Копировать '+label.toLowerCase()+'"'):"")+'</div>';}
  function contacts(p){return '<section class="ep-card"><h4>Контакты</h4>'+contactRow("Рабочая почта",p.email,"mailto:"+p.email,"email")+contactRow("Телефон",p.phone,p.phone?"tel:"+p.phone.replace(/[^+\d]/g,""):"","phone")+contactRow("Telegram",p.telegram?"@"+p.telegram:"",p.telegram?"https://t.me/"+p.telegram:"","telegram")+contactRow("Локация",p.location,"","")+'<p class="ep-caption">Ник Telegram — контакт сотрудника. Подключение уведомлений к боту настраивается отдельно.</p></section>';}
  function projectCards(detail){return '<section class="ep-card"><h4>Продукты и проекты · '+detail.projects.length+'</h4>'+(detail.projects.map(p=>action("project",'<span><small>'+esc(p.sourceName)+" · "+esc(p.key)+'</small><b>'+esc(p.name)+'</b><small>'+esc(p.role)+'</small></span><span aria-hidden="true">↗</span>','data-id="'+esc(p.id)+'" class="ep-project"')).join("")||empty("Сотрудник пока не подключён к проектам."))+'</section>';}
  function teamCards(detail){return '<section class="ep-card"><h4>Прямой руководитель</h4>'+(detail.manager===null?empty("Вышестоящий руководитель не указан."):person(detail.manager))+'</section><section class="ep-card"><h4>Подчинённые · '+detail.reports.length+'</h4>'+(detail.reports.map(id=>person(id)).join("")||empty("Прямых подчинённых нет."))+'</section>';}
  function overview(p,detail){return '<div class="ep-grid"><div>'+facts(detail)+(window.management?'<section class="ep-card"><h4>Управленческие роли</h4>'+(management.roleSummary(who).map(role=>'<p>'+esc(role)+'</p>').join('')||'<p class="ep-caption">Управленческие роли не назначены.</p>')+'</section>':'')+'<section class="ep-card"><h4>Зона ответственности</h4><p>'+esc(detail.responsibility)+'</p></section><section class="ep-card"><h4>О себе</h4><p class="ep-about">'+esc(p.about||"Сотрудник ещё не добавил информацию о себе.")+'</p></section></div><div>'+contacts(p)+'</div></div>';}
  function editor(p,detail){return '<form id="employeeProfileForm" class="ep-edit-form"><div class="ep-edit-photo"><div id="employeePhotoPreview">'+avatar(who,"ep-avatar")+'</div><div><h3>Фотография профиля</h3><p>JPG, PNG или WebP до 5 МБ. Фото появится в карточках и списках сотрудников.</p><div class="ep-photo-actions">'+action("upload","Загрузить фото")+action("remove-photo","Убрать фото",p.photo?'':'disabled')+'</div><input hidden id="employeePhotoInput" type="file" accept="image/jpeg,image/png,image/webp"></div></div><section class="ep-card"><h4>Рабочие данные</h4><dl class="card-facts"><div><dt>ФИО</dt><dd>'+esc(p.name)+'</dd></div><div><dt>Должность</dt><dd>'+esc(p.role)+'</dd></div><div><dt>Направление</dt><dd>'+esc(detail.direction)+'</dd></div><div><dt>Рабочая почта</dt><dd>'+esc(p.email)+'</dd></div></dl><p class="ep-caption">Должность, направление, руководитель и проекты задаются в справочнике компании.</p></section><section class="ep-card"><h4>Мои контакты</h4><div class="ep-fields"><label>Телефон<input type="tel" name="phone" maxlength="40" value="'+esc(p.phone)+'" placeholder="+7 (___) ___-__-__"></label><label>Ник в Telegram<input name="telegram" maxlength="33" value="'+esc(p.telegram?"@"+p.telegram:"")+'" placeholder="@username"></label><label class="ep-field-wide">Локация<input name="location" maxlength="80" value="'+esc(p.location)+'" placeholder="Город, офис или удалённо"></label><label class="ep-field-wide">О себе<textarea name="about" maxlength="2000" placeholder="Чем занимаетесь, с какими вопросами к вам можно обратиться">'+esc(p.about)+'</textarea></label></div></section><p class="ep-caption">В прототипе изменения сохраняются в этом браузере для выбранного профиля.</p><p id="employeeProfileError" role="alert" class="ep-error"></p><div class="ep-footer"><button class="primary" type="submit">Сохранить изменения</button>'+action("cancel","Отмена")+'</div></form>';}
  function paint(){
    const p=get(who),detail=companyDirectory.getEmployeeDetail(who);
    panel.innerHTML='<div class="ep-shell">'+heading()+'<div class="ep-scroll">'+(mode==="edit"?editor(p,detail):hero(p,detail)+'<nav class="ep-tabs" aria-label="Разделы карточки сотрудника">'+[["overview","Обзор"],["projects","Продукты и проекты · "+detail.projects.length],["team","Команда · "+detail.reports.length]].map(([id,label])=>action("tab",label,'data-tab="'+id+'" aria-pressed="'+(tab===id)+'"')).join("")+'</nav><div class="ep-content">'+(tab==="projects"?projectCards(detail):tab==="team"?teamCards(detail):overview(p,detail))+'</div>')+'</div><div class="ep-status" id="employeeProfileStatus" role="status"></div></div>';
  }
  function readDraft(){const form=panel.querySelector("#employeeProfileForm");if(form)Object.assign(draft,Object.fromEntries(new FormData(form)));}
  async function photo(file){
    const version=++photoVersion;readDraft();
    const error=message=>{const node=panel.querySelector("#employeeProfileError");if(node)node.textContent=message;};
    if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)){error("Выберите фотографию JPG, PNG или WebP.");return;}
    if(file.size>5*1024*1024){error("Размер фотографии должен быть не больше 5 МБ.");return;}
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=url;await img.decode();
      if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth>16000||img.naturalHeight>16000)throw Error("Фотография слишком большая по размеру изображения.");
      const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
      const ctx=canvas.getContext("2d"),side=Math.min(img.naturalWidth,img.naturalHeight);
      ctx.fillStyle="#302635";ctx.fillRect(0,0,256,256);ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,256,256);
      if(version!==photoVersion||!panel.open||mode!=="edit"||who!==state.active)return;
      draft.photo=canvas.toDataURL("image/jpeg",.88);
      panel.querySelector("#employeePhotoPreview").innerHTML='<span class="avatar ep-avatar"><img src="'+draft.photo+'" alt="Предпросмотр фото"></span>';
      panel.querySelector('[data-employee-action="remove-photo"]').disabled=false;error("");
    }catch{error("Не удалось прочитать фотографию. Выберите другой файл.");}finally{URL.revokeObjectURL(url);}
  }
  panel.addEventListener("change",event=>{if(event.target.id==="employeePhotoInput")photo(event.target.files[0]);});
  panel.addEventListener("click",async event=>{
    const button=event.target.closest("[data-employee-action]");if(!button)return;
    switch(button.dataset.employeeAction){
      case "close":panel.close();break;
      case "back":{const id=trail.pop();who=id;tab="overview";paint();break;}
      case "tab":tab=button.dataset.tab;paint();break;
      case "edit":if(who===state.active){mode="edit";draft={...get(who)};paint();}break;
      case "cancel":photoVersion++;mode="view";draft=null;paint();break;
      case "upload":panel.querySelector("#employeePhotoInput").click();break;
      case "remove-photo":readDraft();photoVersion++;draft.photo="";panel.querySelector("#employeePhotoPreview").innerHTML='<span class="avatar ep-avatar">'+esc(people[who][2])+'</span>';button.disabled=true;break;
      case "project":worklogPlanner.openProject(button.dataset.id);break;
      case "copy":{
        const p=get(who),value=button.dataset.field==="telegram"?"@"+p.telegram:p[button.dataset.field];
        try{await navigator.clipboard.writeText(value);panel.querySelector("#employeeProfileStatus").textContent="Контакт скопирован";}catch{panel.querySelector("#employeeProfileStatus").textContent="Не удалось скопировать. Выделите контакт вручную.";}break;
      }
    }
  });
  panel.addEventListener("submit",event=>{
    if(event.target.id!=="employeeProfileForm")return;event.preventDefault();
    const error=message=>panel.querySelector("#employeeProfileError").textContent=message;
    if(who!==state.active||viewer!==state.active)return error("Редактировать можно только свой профиль.");
    readDraft();const phone=draft.phone.trim(),telegram=draft.telegram.trim().replace(/^@/,""),location=draft.location.trim(),about=draft.about.trim();
    if(phone&&(phone.length>40||!/^[+\d\s()\-]+$/.test(phone)||phone.replace(/\D/g,"").length<6))return error("Проверьте номер телефона.");
    if(telegram&&!/^[a-zA-Z0-9_]{5,32}$/.test(telegram))return error("Ник Telegram: от 5 до 32 букв, цифр или знаков подчёркивания.");
    if(location.length>80||about.length>2000)return error("Сократите локацию до 80 символов, а информацию о себе — до 2000.");
    try{
      const latest=load();if(latest.active!==who)throw Error("Профиль изменился. Откройте настройки заново.");
      (latest.employeeProfiles??={})[who]={phone,telegram,location,about,photo:photoSafe(draft.photo)};
      localStorage.setItem(key,JSON.stringify(latest));state=latest;mode="view";draft=null;render();paint();panel.querySelector("#employeeProfileStatus").textContent="Профиль сохранён";
    }catch{error("Не удалось сохранить профиль. Проверьте доступность хранилища браузера.");}
  });
  document.addEventListener("click",event=>{
    const link=event.target.closest("[data-person-open]");if(link){open(Number(link.dataset.personOpen));return;}
    if(event.target.closest("[data-my-profile]")){
      const settings=$("settingsPanel");if(settings.matches(":popover-open"))settings.hidePopover();open(state.active,true);
    }
  });
  panel.addEventListener("close",()=>{if(!panel.open){photoVersion++;draft=null;trail=[];}});
  document.addEventListener("portal-render",()=>{if(panel.open&&viewer!==state.active)panel.close();else if(panel.open&&mode==="view")paint();});
  return {open,get,avatar,link};
})();
render();
