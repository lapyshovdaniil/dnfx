"use strict";

const worklogPlanner = (() => {
  // Source + project + issue IDs remain distinct across connected Jira instances.
  const sources = [
    {id:"fenix",name:"Jira Феникс"},
    {id:"emias",name:"Jira ЕМИАС"},
    {id:"portal",name:"Jira Портал"}
  ];
  const projects = [
    {id:"fenix:DM",source:"fenix",key:"DM",name:"Data Map"},
    {id:"fenix:OTHERTASKS",source:"fenix",key:"OTHERTASKS",name:"Общие задачи"},
    {id:"emias:OMSINFPKG",source:"emias",key:"OMSINFPKG",name:"Информационные посылки ЕРЗЛ"},
    {id:"portal:UNIT",source:"portal",key:"UNIT",name:"Unit 32"},
    {id:"portal:PORTAL",source:"portal",key:"PORTAL",name:"Корпоративный портал"}
  ];
  const tasks = [
    {id:"fenix:10001",project:"fenix:DM",key:"DM-2",title:"Data Map",status:"В работе",assignee:0},
    {id:"fenix:10002",project:"fenix:DM",key:"DM-12",title:"Проверить источники данных",status:"На проверке",assignee:4},
    {id:"fenix:10003",project:"fenix:DM",key:"DM-18",title:"Подготовить сценарии тестирования",status:"В работе",assignee:3},
    {id:"fenix:20001",project:"fenix:OTHERTASKS",key:"OTHERTASKS-117",title:"Общие задачи",status:"В работе",assignee:0},
    {id:"fenix:20002",project:"fenix:OTHERTASKS",key:"OTHERTASKS-124",title:"Подготовить материалы для команды",status:"К выполнению",assignee:1},
    {id:"emias:30001",project:"emias:OMSINFPKG",key:"OMSINFPKG-17",title:"ОМС.ЕРЗЛ",status:"В работе",assignee:0},
    {id:"emias:30002",project:"emias:OMSINFPKG",key:"OMSINFPKG-26",title:"Проверить обработку информационных посылок",status:"На проверке",assignee:3},
    {id:"portal:40001",project:"portal:UNIT",key:"UNIT-32",title:"Уточнить требования к отчёту",status:"В работе",assignee:0},
    {id:"portal:40002",project:"portal:UNIT",key:"UNIT-45",title:"Согласовать план итерации",status:"К выполнению",assignee:2},
    {id:"portal:50001",project:"portal:PORTAL",key:"PORTAL-8",title:"Обновить карточку сотрудника",status:"В работе",assignee:0},
    {id:"portal:50002",project:"portal:PORTAL",key:"PORTAL-15",title:"Проработать согласование отпусков",status:"В работе",assignee:4},
    {id:"portal:50003",project:"portal:PORTAL",key:"PORTAL-21",title:"Проверить бронирование рабочих мест",status:"На проверке",assignee:3}
  ];
  const panel=document.createElement("dialog");
  panel.id="worklogPlanner";
  panel.setAttribute("aria-labelledby","worklogTitle");
  document.body.append(panel);
  const sourceName=id=>sources.find(source=>source.id===id).name;
  let projectId,taskId,sourceId,query,view,date,minutes,comment,onlyMine,owner,entryId,submitting;
  const action=(act,text,extra="")=>'<button type="button" data-worklog="'+act+'" '+extra+'>'+text+'</button>';

  function open() {
    owner=state.active;projectId=null;taskId=null;sourceId="all";query="";view="tasks";
    date=demoDay;minutes=60;comment="";onlyMine=false;entryId=uid();submitting=false;
    paint();panel.showModal();
  }
  function paint() {
    panel.innerHTML='<div class="wl-shell"><header class="wl-heading"><div><h2 id="worklogTitle">Списать время</h2>'+
      '<p>'+esc(people[owner][0])+' · Демоданные Jira</p></div>'+
      action("close","×",'class="round" aria-label="Закрыть списание времени"')+'</header>'+
      '<nav class="wl-tabs" aria-label="Списание времени">'+action("tasks","Проекты и задачи",'aria-pressed="'+(view==="tasks")+'"')+
      action("history","История списаний",'aria-pressed="'+(view==="history")+'"')+'</nav>'+
      '<div class="wl-body">'+(view==="history"?historyView():browserView())+'</div>'+
      '<div class="wl-status" id="worklogStatus" role="status">Записи сохраняются в этом браузере.</div></div>';
    if(view==="tasks") {
      paintResults();
      if(taskId) updateDuration();
    }
  }
  function browserView() {
    const project=projects.find(item=>item.id===projectId);
    return '<div class="wl-toolbar">'+(project? action("back","← Все проекты",'class="link"'):'')+
      '<label>Источник<select id="worklogSource"><option value="all">Все Jira</option>'+sources.map(source=>
      '<option value="'+source.id+'" '+(sourceId===source.id?"selected":"")+'>'+source.name+'</option>').join("")+'</select></label>'+
      '<label class="wl-search">Поиск<input type="search" id="worklogSearch" placeholder="Проект, ключ или название задачи" value="'+esc(query)+'"></label>'+
      '<label class="wl-only"><input type="checkbox" id="worklogMine" '+(onlyMine?"checked":"")+'> Мои задачи</label></div>'+
      (project?'<div class="wl-project-heading"><small>'+sourceName(project.source)+' · '+project.key+'</small><h3>'+esc(project.name)+'</h3></div>':'<h3 class="wl-browse-title">Выберите проект</h3>')+
      '<div class="wl-content '+(taskId?"wl-has-task":"")+'"><div id="worklogResults"></div>'+ (taskId?editorView():'')+'</div>';
  }
  function paintResults() {
    const words=query.trim().toLocaleLowerCase("ru").split(/\s+/);
    const matches=text=>words.every(word=>text.toLocaleLowerCase("ru").includes(word));
    let candidates=tasks.filter(task=>(!onlyMine||task.assignee===owner) && (!projectId||task.project===projectId));
    candidates=candidates.filter(task=>{
      const project=projects.find(item=>item.id===task.project);
      return (sourceId==="all"||project.source===sourceId) && matches(project.name+" "+project.key+" "+task.key+" "+task.title);
    });
    const results=$("worklogResults");
    if(!projectId && !query.trim()) {
      results.className="wl-projects";
      results.innerHTML=projects.filter(project=>(sourceId==="all"||project.source===sourceId) &&
        candidates.some(task=>task.project===project.id)).map(project=>{
        const count=candidates.filter(task=>task.project===project.id).length;
        return '<button class="wl-project" data-project="'+project.id+'"><span class="wl-project-key">'+project.key.slice(0,3)+'</span><small>'+
          sourceName(project.source)+'</small><h4>'+esc(project.name)+'</h4><span>'+count+' '+plural(count,["задача","задачи","задач"])+' <b aria-hidden="true">↗</b></span></button>';
      }).join("")||empty("Проекты с подходящими задачами не найдены.");
      return;
    }
    results.className="wl-task-list";
    results.innerHTML=candidates.map(task=>{
      const project=projects.find(item=>item.id===task.project);
      return '<button class="wl-task" data-task="'+task.id+'" aria-pressed="'+(task.id===taskId)+'"><div><b>'+task.key+'</b><span>'+task.status+'</span></div>'+
        '<strong>'+esc(task.title)+'</strong><small>'+sourceName(project.source)+' · '+esc(people[task.assignee][0])+'</small></button>';
    }).join("")||empty("Задачи не найдены. Измените поиск или фильтры.");
  }
  function editorView() {
    const task=tasks.find(item=>item.id===taskId);
    const project=projects.find(item=>item.id===task.project);
    return '<form id="worklogForm" class="wl-editor"><small>'+sourceName(project.source)+' · '+project.key+'</small><h3>'+task.key+'</h3>'+
      '<p>'+esc(task.title)+'</p><label>Дата работы<input id="worklogDate" type="date" value="'+date+'" max="'+iso(new Date())+'" required></label>'+
      '<fieldset class="wl-duration"><legend>Затраченное время</legend><div class="wl-counters"><label><input id="worklogHours" type="number" min="0" max="24" step="1" value="'+Math.floor(minutes/60)+'" required>h</label>'+
      '<label><input id="worklogMinutes" type="number" min="0" max="59" step="1" value="'+minutes%60+'" required>min</label></div>'+
      '<label class="sr-v" for="worklogSlider">Затраченное время в минутах</label><input id="worklogSlider" type="range" min="0" max="1440" step="1" value="'+minutes+'">'+
      '<div class="wl-range-labels"><span>0 h</span><span>12 h</span><span>24 h</span></div>'+
      '<div class="wl-presets">'+[15,30,60,120,240,480].map(value=>action("duration",durationText(value*60),'data-minutes="'+value+'"')).join("")+'</div></fieldset>'+
      '<label>Что было сделано<textarea id="worklogComment" rows="3" maxlength="2000" placeholder="Краткий комментарий к работе">'+esc(comment)+'</textarea></label>'+
      '<p id="worklogDayTotal" class="detail"></p><div class="checkmsg" role="alert" id="worklogError"></div><button class="primary" id="worklogSubmit">Списать время</button></form>';
  }
  function setDuration(value) {
    minutes=value;
    $("worklogHours").value=Math.floor(value/60);
    $("worklogMinutes").value=value%60;
    $("worklogSlider").value=value;
    updateDuration();
  }
  function updateDuration() {
    const hours=$("worklogHours"),mins=$("worklogMinutes");
    const valid=hours.value!=="" && mins.value!=="" && hours.validity.valid && mins.validity.valid &&
      minutes>0 && minutes<=1440;
    $("worklogSubmit").disabled=!valid||submitting;
    $("worklogSlider").setAttribute("aria-valuetext",durationText(Math.max(0,minutes)*60));
    const projected=loggedSecondsForDate(date,owner)+minutes*60;
    $("worklogDayTotal").textContent=valid?"За "+short(date)+" получится "+durationText(projected)+(projected>28800?" · Переработка +"+durationText(projected-28800)+". После списания потребуется согласование.":""):"";
    $("worklogDayTotal").classList.toggle("ot-projected",valid&&projected>28800);
    $("worklogError").textContent=valid?"": "Укажите время от 1 минуты до 24 часов.";
  }
  function historyView() {
    const records=own(state.logs).slice().reverse();
    return '<div class="wl-history"><div class="wl-history-heading"><h3>Ваши записи</h3><span class="detail">'+records.length+' '+plural(records.length,["запись","записи","записей"])+'</span></div>'+
      (records.map(log=>'<article class="wl-history-row"><div><strong>'+esc(log.issueKey || log.work || "Работа")+'</strong><small>'+
        esc(log.sourceName || "Старая запись")+' · '+short(log.date||demoDay)+'</small>'+
        (log.comment?'<p>'+esc(log.comment)+'</p>':'')+'</div><b>'+durationText(worklogSeconds(log))+'</b></article>').join("")||empty("Пока нет записей. Выберите проект и задачу, чтобы списать время."))+'</div>';
  }
  panel.addEventListener("click",event=>{
    const project=event.target.closest("[data-project]");
    if(project){projectId=project.dataset.project;taskId=null;query="";paint();return;}
    const task=event.target.closest("[data-task]");
    if(task){taskId=task.dataset.task;projectId=tasks.find(item=>item.id===taskId).project;paint();$("worklogHours").focus();return;}
    const button=event.target.closest("[data-worklog]");
    if(!button)return;
    switch(button.dataset.worklog) {
      case "close":panel.close();return;
      case "back":projectId=null;taskId=null;query="";break;
      case "tasks":view="tasks";break;
      case "history":view="history";break;
      case "duration":setDuration(Number(button.dataset.minutes));return;
      default:return;
    }
    paint();
  });
  panel.addEventListener("input",event=>{
    const {id,value}=event.target;
    switch(id) {
      case "worklogSearch":query=value;paintResults();return;
      case "worklogComment":comment=value;return;
      case "worklogSlider":setDuration(Number(value));return;
      case "worklogHours":case "worklogMinutes":
        minutes=Number($("worklogHours").value)*60+Number($("worklogMinutes").value);
        $("worklogSlider").value=Math.max(0,Math.min(1440,minutes));
        updateDuration();return;
    }
  });
  panel.addEventListener("change",event=>{
    switch(event.target.id) {
      case "worklogSource":sourceId=event.target.value;projectId=null;taskId=null;paint();break;
      case "worklogMine":onlyMine=event.target.checked;paintResults();break;
      case "worklogDate":if(event.target.value) {date=event.target.value;updateDuration();}break;
    }
  });
  panel.addEventListener("submit",event=>{
    if(event.target.id!=="worklogForm")return;
    event.preventDefault();
    if(submitting||$("worklogSubmit").disabled||!event.target.reportValidity())return;
    const task=tasks.find(item=>item.id===taskId);
    if(!task)return;
    submitting=true;updateDuration();
    try {
      // Read the latest state before appending, preserving changes made in other tabs.
      const latest=load();
      if(latest.active!==owner)throw Error("Профиль изменился. Откройте списание заново.");
      const project=projects.find(item=>item.id===task.project);
      latest.logs ??= [];
      if(!latest.logs.some(log=>log.id===entryId)) latest.logs.push({
        id:entryId,who:owner,date,seconds:minutes*60,issueId:task.id,issueKey:task.key,projectId:project.id,
        sourceId:project.source,sourceName:sourceName(project.source),work:task.key+" · "+task.title,
        comment:comment.trim(),createdAt:new Date().toISOString()
      });
      localStorage.setItem(key,JSON.stringify(latest));
      state=latest;render();view="history";paint();
      $("worklogStatus").textContent=durationText(minutes*60)+" списано в "+task.key+". Запись сохранена в браузере.";
      entryId=uid();
      if(loggedSecondsForDate(date,owner)>28800&&window.overtimePlanner)overtimePlanner.open(date);
    } catch(error) {
      $("worklogError").textContent=error.message || "Не удалось сохранить запись. Повторите попытку.";
    } finally {submitting=false;if($("worklogSubmit"))$("worklogSubmit").disabled=false;}
  });
  window.addEventListener("storage",event=>{if((event.key===key||event.key===null)&&panel.open)panel.close();});
  function getProjects() {
    return projects.map(project=>({...project,sourceName:sourceName(project.source)}));
  }
  function getTasks(projectId) {
    return tasks.filter(task=>task.project===projectId).map(task=>({...task}));
  }
  function openProject(project) {
    open();
    if(projects.some(item=>item.id===project)) {projectId=project;paint();}
  }
  return {open,getProjects,getTasks,openProject};
})();
