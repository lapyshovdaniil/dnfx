"use strict";

window.taskPlanner = (() => {
  const panel=document.createElement("dialog");panel.id="taskPlanner";panel.setAttribute("aria-labelledby","taskPlannerTitle");document.body.append(panel);
  let chosen=new Set(),query="",department="",view="create",owner=state.active,detailId=null;
  const action=(act,text,attrs="")=>'<button type="button" data-task-action="'+act+'" '+attrs+'>'+text+'</button>';
  const directory=()=>companyDirectory.getEmployees();
  const available=()=>directory().filter(p=>p.id!==state.active);
  function open(who){owner=state.active;chosen=new Set(Number.isInteger(who)?[who]:[]);query="";department="";view="create";paint();if(panel.open)panel.close();panel.showModal();}
  function heading(title,subtitle){return '<div class="tp-heading"><div><h2 id="taskPlannerTitle">'+title+'</h2><p>'+subtitle+'</p></div>'+action("close","×",'class="round" aria-label="Закрыть поручения"')+'</div>';}
  function picker(){
    const words=query.toLowerCase().trim().split(/\s+/);
    const matches=available().filter(p=>(!department||p.department===department)&&words.every(w=>(p.name+" "+p.role+" "+p.department+" "+p.team).toLowerCase().includes(w)));
    return '<div class="tp-directory-heading"><h3>Кому поручить</h3><span>Выбрано: '+chosen.size+'</span></div><div class="tp-employees">'+(matches.map(p=>'<label class="tp-employee"><input type="checkbox" data-task-person="'+p.id+'" '+(chosen.has(p.id)?"checked":"")+'>'+personAvatar(p.id)+'<span><b>'+esc(p.name)+'</b><small>'+esc(p.role)+'</small><small>'+esc(p.department)+'</small></span></label>').join("")||empty("Сотрудники не найдены."))+'</div>';
  }
  function selectedPeople(){return [...chosen].map(id=>'<span class="tp-chip"><button type="button" class="ep-person-chip-name" data-person-open="'+id+'">'+esc(people[id][0])+'</button>'+action("remove","×",'data-id="'+id+'" aria-label="Убрать '+esc(people[id][0])+'"')+'</span>').join("")||'<span class="tp-hint">Выберите одного или нескольких сотрудников слева</span>';}
  function paint(){
    if(view==="list"){paintList();return;}
    if(view==="detail"){paintDetail();return;}
    const departments=[...new Set(available().map(p=>p.department))];
    panel.innerHTML=heading("Поручить задачу","Выберите исполнителей из справочника компании")+'<div class="tp-body"><aside class="tp-picker"><label class="tp-search">Поиск сотрудников<input id="taskPeopleSearch" type="search" placeholder="Имя, должность или команда" value="'+esc(query)+'"></label><label class="tp-search">Департамент<select id="taskDepartment"><option value="">Все департаменты</option>'+departments.map(d=>'<option '+(d===department?"selected":"")+'>'+esc(d)+'</option>').join("")+'</select></label><div id="taskPickerResults">'+picker()+'</div></aside><form id="taskAssignForm" class="tp-form"><div><h3>Что нужно сделать</h3><p class="tp-hint">От '+esc(people[state.active][0])+'</p></div><div><span class="tp-field-label">Исполнители</span><div id="taskChosen" class="tp-chosen">'+selectedPeople()+'</div></div><label>Название задачи<input name="title" required maxlength="150" placeholder="Например, подготовить материалы к встрече"></label><label>Описание<textarea name="description" maxlength="6000" placeholder="Контекст, ожидаемый результат и важные ссылки"></textarea></label><label>Выполнить до<input name="due" type="date" required value="'+demoDay+'"></label><div class="tp-note">Каждому выбранному сотруднику будет создано отдельное поручение. Задачи сохраняются в демо-профилях этого браузера. В локальном тесте подключённые исполнители получат уведомление в Telegram.</div><p id="taskError" role="alert" class="tp-error"></p><div class="tp-actions"><button class="primary" type="submit">Поручить задачу</button>'+action("list","Мои поручения")+'</div></form></div>';
  }
  function refreshPicker(){panel.querySelector("#taskPickerResults").innerHTML=picker();panel.querySelector("#taskChosen").innerHTML=selectedPeople();}
  function status(t){if(t.onboardingCancelled)return "Отменено";if(t.kind==="overtime")return window.overtimePlanner?.statusForTask(t)||"На согласовании";return t.done?"Выполнено":t.due<demoDay?"Просрочено":"В работе";}
  function paintList(){
    const tasks=state.tasks.filter(t=>t.from===state.active);
    panel.innerHTML=heading("Мои поручения","Задачи, которые вы поставили сотрудникам")+'<div class="tp-list-toolbar">'+action("create","＋ Поручить задачу",'class="primary"')+'<span>'+tasks.length+' '+plural(tasks.length,["поручение","поручения","поручений"])+'</span></div><div class="tp-list">'+(tasks.map(t=>action("detail",'<span><b>'+esc(t.title)+'</b><small>'+esc(people[t.who][0])+" · до "+short(t.due)+'</small></span><span class="tp-status '+(t.done?"tp-done":"")+'">'+status(t)+(t.telegramDelivery?'<small class="tp-telegram">'+telegramNotifications.label(t.telegramDelivery)+'</small>':'')+'</span>','data-id="'+esc(t.id)+'" class="tp-task-row"')).join("")||empty("У вас пока нет исходящих поручений."))+'</div>';
  }
  function paintDetail(){
    const t=state.tasks.find(t=>t.id===detailId&&(t.who===state.active||t.from===state.active||(t.kind==="onboarding"&&window.managementModel&&managementModel.visiblePlans(state,state.active).some(p=>p.id===t.onboardingPlanId))));if(!t){panel.close();return;}
    if(t.kind==="overtime"){panel.close();overtimePlanner.openRequest(t.overtimeRequestId);return;}
    panel.innerHTML=heading("Поручение",status(t))+'<div class="tp-detail"><h3>'+esc(t.title)+'</h3><section class="card-section"><h4>Участники поручения</h4><div class="tp-detail-people"><div><small>Постановщик</small>'+person(t.from)+'</div><div><small>Исполнитель</small>'+person(t.who)+'</div></div><p class="tp-deadline">Срок · '+format(t.due,{dateStyle:"long"})+'</p></section><section class="card-section"><h4>Описание задачи</h4><p class="tp-description">'+esc(t.description||"Описание не добавлено.")+'</p>'+(t.onboardingPlanId?'<button type="button" class="link" data-onboarding-plan="'+esc(t.onboardingPlanId)+'">Открыть план адаптации →</button>':'')+'</section>'+(t.telegramDelivery?'<p class="tp-telegram">'+telegramNotifications.label(t.telegramDelivery)+'</p>':'')+'<div class="tp-actions">'+(t.who===state.active&&!(t.kind==="onboarding"&&(state.onboardingPlans||[]).find(p=>p.id===t.onboardingPlanId)?.status!=="active")?action("complete",t.done?"Вернуть в работу":"Отметить выполненной",'class="primary"'):"" )+(t.from===state.active?action("list","← Мои поручения"):"")+'</div></div>';
  }
  panel.addEventListener("input",e=>{if(e.target.id==="taskPeopleSearch"){query=e.target.value;refreshPicker();}});
  panel.addEventListener("change",e=>{
    if(e.target.id==="taskDepartment"){department=e.target.value;refreshPicker();}
    if(e.target.matches("[data-task-person]")){const id=Number(e.target.dataset.taskPerson);e.target.checked?chosen.add(id):chosen.delete(id);refreshPicker();}
  });
  panel.addEventListener("click",e=>{
    const b=e.target.closest("[data-task-action]");if(!b)return;
    switch(b.dataset.taskAction){
      case "close":panel.close();break;
      case "remove":chosen.delete(Number(b.dataset.id));refreshPicker();break;
      case "list":view="list";paint();break;
      case "create":open();break;
      case "detail":detailId=b.dataset.id;view="detail";paint();break;
      case "complete":{const t=state.tasks.find(t=>t.id===detailId&&t.who===state.active);if(t&&t.kind!=="overtime"){try{if(t.kind==="onboarding")managementModel.completeTask(state,state.active,t.id,!t.done,new Date().toISOString());else t.done=!t.done;save();paintDetail();}catch(error){toast(error.message);}}break;}
    }
  });
  panel.addEventListener("submit",e=>{
    if(e.target.id!=="taskAssignForm")return;e.preventDefault();
    const data=Object.fromEntries(new FormData(e.target)),ids=[...chosen].filter(id=>available().some(p=>p.id===id));
    const error=message=>panel.querySelector("#taskError").textContent=message;
    if(!ids.length)return error("Выберите хотя бы одного исполнителя.");
    if(!data.title.trim())return error("Введите название задачи.");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(data.due))return error("Укажите срок выполнения.");
    const groupId=uid();
    ids.forEach(who=>state.tasks.unshift({id:uid(),groupId,title:data.title.trim(),description:data.description.trim(),due:data.due,who,from:state.active,done:false,createdAt:new Date().toISOString()}));
    save();view="list";paint();toast("Создано поручений: "+ids.length);
    const sender=state.active,created=state.tasks.filter(t=>t.groupId===groupId);
    if(window.telegramNotifications) telegramNotifications.send(created,sender).then(deliveries=>{
      for(const receipt of deliveries){const t=state.tasks.find(t=>t.id===receipt.id);if(t)t.telegramDelivery=receipt.status;}
      save();if(panel.open&&owner===state.active&&view!=="create")paint();
      if(state.active===sender&&deliveries.some(d=>d.status==="sent"))toast("Telegram подтвердил отправку уведомления");
    });
  });
  document.addEventListener("click",e=>{
    const assign=e.target.closest("[data-task-assign]");if(assign){const id=Number(assign.dataset.taskAssign);open(Number.isInteger(id)&&people[id]?id:undefined);return;}
    if(e.target.closest("[data-task-outgoing]")){owner=state.active;view="list";paint();if(panel.open)panel.close();panel.showModal();return;}
    const detail=e.target.closest("[data-task-detail]");if(detail){const task=state.tasks.find(t=>t.id===detail.dataset.taskDetail);if(task?.kind==="overtime"){overtimePlanner.openRequest(task.overtimeRequestId);return;}if(!task||!(task.who===state.active||task.from===state.active||(task.kind==="onboarding"&&window.managementModel&&managementModel.visiblePlans(state,state.active).some(p=>p.id===task.onboardingPlanId)))){toast("Поручение недоступно для этого профиля");return;}owner=state.active;detailId=detail.dataset.taskDetail;view="detail";paint();if(panel.open)panel.close();panel.showModal();}
  });
  document.addEventListener("portal-render",()=>{if(owner!==state.active&&panel.open)panel.close();});
  return {open};
})();
