"use strict";

const companyDirectory = (() => {
  const departments=[
    {id:"engineering",name:"Департамент разработки",lead:2,description:"Разработка цифровых продуктов, интеграций и аналитических систем.",
      teams:[{id:"portal",name:"Команда портала",lead:0,members:[0,3,4]}]},
    {id:"finance",name:"Финансы и бухгалтерия",lead:2,description:"Бухгалтерское сопровождение и финансовые процессы компании.",
      teams:[{id:"accounting",name:"Бухгалтерия",members:[1]}]}
  ];
  const responsibility=[
    "Разработка функциональности продуктов и внутренних сервисов. Поддержка интеграций и технических решений команды.",
    "Бухгалтерский учёт и сопровождение финансовых документов. Помощь сотрудникам по вопросам расчётов и отчётности.",
    "Координация разработки и работы команды. Приоритеты проектов, распределение ответственности и согласование результатов.",
    "Качество продуктов, тестовые сценарии и проверка интеграций. Контроль исправления обнаруженных дефектов.",
    "Сбор требований, описание бизнес-процессов и моделей данных. Согласование постановок с заказчиками и разработкой."
  ];
  const memberships=[
    {project:"fenix:DM",who:0,role:"Разработчик"},
    {project:"fenix:DM",who:2,role:"Руководитель"},
    {project:"fenix:DM",who:3,role:"Тестировщик"},
    {project:"fenix:DM",who:4,role:"Аналитик"},
    {project:"fenix:OTHERTASKS",who:0,role:"Участник"},
    {project:"fenix:OTHERTASKS",who:1,role:"Финансовое сопровождение"},
    {project:"fenix:OTHERTASKS",who:2,role:"Руководитель"},
    {project:"emias:OMSINFPKG",who:0,role:"Разработчик"},
    {project:"emias:OMSINFPKG",who:3,role:"Тестировщик"},
    {project:"emias:OMSINFPKG",who:4,role:"Аналитик"},
    {project:"portal:UNIT",who:0,role:"Разработчик"},
    {project:"portal:UNIT",who:2,role:"Руководитель"},
    {project:"portal:UNIT",who:4,role:"Аналитик"},
    {project:"portal:PORTAL",who:0,role:"Разработчик"},
    {project:"portal:PORTAL",who:2,role:"Руководитель"},
    {project:"portal:PORTAL",who:3,role:"Тестировщик"},
    {project:"portal:PORTAL",who:4,role:"Аналитик"}
  ];
  const panel=document.createElement("dialog");
  panel.id="companyDirectory";
  panel.setAttribute("aria-labelledby","companyTitle");
  document.body.append(panel);
  const projects=()=>worklogPlanner.getProjects();
  const departmentOf=id=>departments.find(dept=>dept.teams.some(team=>team.members.includes(id))) || departments[0];
  const teamOf=id=>departmentOf(id).teams.find(team=>team.members.includes(id));
  const managerOf=id=>id===2?null:[3,4].includes(id)?0:2;
  const reports=id=>people.map((_,who)=>who).filter(who=>managerOf(who)===id);
  const departmentMembers=dept=>[...new Set([dept.lead,...dept.teams.flatMap(team=>team.members)])];
  let route,trail,query;
  function open(id) {
    if(Number.isInteger(id)&&people[id]&&window.employeeProfiles){employeeProfiles.open(id);return;}
    route=Number.isInteger(id)&&people[id]?{view:"person",id,tab:"overview"}:{view:"company"};
    trail=[];query="";paint();panel.showModal();
  }
  function navigate(next) {
    if(next.view==="person"&&window.employeeProfiles){employeeProfiles.open(Number(next.id));return;}
    trail.push({...route});route=next;query="";paint();
    $("orgContent").focus();
  }
  const action=(view,id,text,style="org-link")=>'<button type="button" class="'+style+'" data-org-view="'+view+'" data-org-id="'+esc(id)+'">'+text+'</button>';
  const personButton=(id,note="")=>action("person",id,personAvatar(id)+'<span><b>'+esc(people[id][0])+(id===state.active?' <em>Вы</em>':'')+'</b><small>'+esc(note||people[id][1])+'</small></span><span aria-hidden="true">→</span>',"org-person");
  function paint() {
    panel.innerHTML='<div class="org-shell"><header class="org-heading"><div><h2 id="companyTitle">Компания и сотрудники</h2>'+
      '<p>АО «Диджитал Феникс» · Демонстрационная структура</p></div><button type="button" class="round" data-org-close aria-label="Закрыть структуру компании">×</button></header>'+
      '<div class="org-body"><nav class="org-sidebar" aria-label="Структура компании">'+
      action("company","","Вся компания","org-nav")+
      action("employees","","Все сотрудники · "+people.length,"org-nav")+
      action("projects","","Открытые проекты · "+projects().length,"org-nav")+
      '<h3>Департаменты</h3>'+departments.map(dept=>'<details open><summary>'+esc(dept.name)+'</summary>'+
        action("department",dept.id,"Обзор департамента","org-nav")+
        dept.teams.map(team=>'<details class="org-team"><summary>'+esc(team.name)+'</summary>'+
          team.members.map(id=>action("person",id,esc(people[id][0]),"org-nav org-nav-person")).join("")+'</details>').join("")+'</details>').join("")+
      '</nav><div class="org-main"><div class="org-toolbar">'+(trail.length?'<button type="button" class="link" data-org-back>← Назад</button>':'')+
      '<label>Поиск по компании<input id="orgSearch" type="search" value="'+esc(query)+'" placeholder="Имя, должность, департамент или проект"></label></div>'+
      '<div id="orgContent" tabindex="-1"></div></div></div></div>';
    paintContent();
    panel.querySelectorAll("[data-org-view]").forEach(button=>{
      if(button.dataset.orgView===route.view && String(route.id??"")===button.dataset.orgId)button.setAttribute("aria-current","page");
    });
  }
  function paintContent() {
    const views={company:companyView,employees:()=>employeeList(people.map((_,id)=>id)),projects:()=>projectList(projects()),
      department:()=>departmentView(route.id),person:()=>personView(Number(route.id)),project:()=>projectView(route.id)};
    $("orgContent").innerHTML=query.trim()?searchView():views[route.view]();
  }
  function companyView() {
    return '<div class="org-content-heading"><small>Структура компании</small><h3>Диджитал Феникс</h3><p>'+people.length+' сотрудников · '+departments.length+' департамента</p></div>'+
      '<section class="org-card"><h4>Курирующий руководитель</h4>'+personButton(2)+'</section>'+
      '<div class="org-departments">'+departments.map(dept=>'<button type="button" class="org-department" data-org-view="department" data-org-id="'+dept.id+'"><small>'+
      dept.teams.length+' '+plural(dept.teams.length,["команда","команды","команд"])+'</small><h4>'+esc(dept.name)+'</h4><p>'+esc(dept.description)+'</p><span>'+
      dept.teams.flatMap(team=>team.members).length+' '+plural(dept.teams.flatMap(team=>team.members).length,["сотрудник","сотрудника","сотрудников"])+' →</span></button>').join("")+'</div>';
  }
  function employeeList(ids,title="Все сотрудники") {
    return '<section class="org-card"><div class="org-section-heading"><h3>'+esc(title)+'</h3><small>'+ids.length+'</small></div>'+
      (ids.map(id=>personButton(id)).join("")||empty("Сотрудники не найдены."))+'</section>';
  }
  function departmentView(id) {
    const dept=departments.find(item=>item.id===id);
    const members=departmentMembers(dept);
    const active=projects().filter(project=>memberships.some(member=>member.project===project.id && members.includes(member.who)));
    return '<div class="org-content-heading"><small>Департамент</small><h3>'+esc(dept.name)+'</h3><p>'+esc(dept.description)+'</p></div>'+
      '<section class="org-card"><h4>Руководитель</h4>'+personButton(dept.lead)+'</section>'+
      dept.teams.map(team=>employeeList(team.members,team.name)).join("")+
      projectList(active,"Проекты департамента");
  }
  function personView(id) {
    const dept=departmentOf(id),manager=managerOf(id),team=reports(id);
    const mine=projects().filter(project=>memberships.some(member=>member.project===project.id && member.who===id));
    const tabs=[["overview","Обзор"],["team","Подчинённые · "+team.length],["projects","Проекты · "+mine.length]];
    let content;
    if(route.tab==="team") content='<section class="org-card"><h4>Зона ответственности</h4><p>'+esc(responsibility[id])+'</p></section>'+
      (team.length?employeeList(team,"Прямые подчинённые"):empty("У сотрудника нет прямых подчинённых."));
    else if(route.tab==="projects") content=projectList(mine,"Подключённые проекты",id);
    else content='<section class="org-card"><h4>Зона ответственности</h4><p>'+esc(responsibility[id])+'</p></section>'+
      '<section class="org-card"><h4>Руководители</h4>'+
      (manager===null?empty("В демонстрационной структуре вышестоящий руководитель не указан."):personButton(manager,"Прямой руководитель · "+people[manager][1]))+'</section>'+
      (team.length?employeeList(team,"Прямые подчинённые"):'')+
      projectList(mine,"Открытые проекты",id);
    return '<div class="org-profile"><span class="avatar">'+people[id][2]+'</span><div><h3>'+esc(people[id][0])+
      (id===state.active?' <em>Вы</em>':'')+'</h3><p>'+esc(people[id][1])+'</p><div class="org-position">'+
      action("department",dept.id,esc(dept.name))+(teamOf(id)?'<small> / '+esc(teamOf(id).name)+'</small>':'')+'</div></div>'+ (id!==state.active?'<button type="button" class="task-profile-assign" data-task-assign="'+id+'">Поручить задачу</button>':'')+'</div>'+
      '<nav class="org-profile-tabs" aria-label="Карточка сотрудника">'+tabs.map(([tab,title])=>'<button type="button" data-org-tab="'+tab+'" aria-pressed="'+(route.tab===tab)+'">'+title+'</button>').join("")+'</nav>'+content;
  }
  function projectList(items,title="Открытые проекты",who=null) {
    return '<section class="org-card"><div class="org-section-heading"><h3>'+esc(title)+'</h3><small>'+items.length+'</small></div>'+
      (items.map(project=>{
        const member=memberships.find(item=>item.project===project.id && item.who===who);
        return action("project",project.id,'<span><small>'+esc(project.sourceName)+' · '+project.key+'</small><b>'+esc(project.name)+'</b>'+
          (member?'<small>Роль · '+esc(member.role)+'</small>':'')+'</span><span class="org-active">В работе →</span>',"org-project");
      }).join("")||empty("Подключённых открытых проектов пока нет."))+'</section>';
  }
  function projectView(id) {
    const project=projects().find(item=>item.id===id);
    const members=memberships.filter(item=>item.project===id),tasks=worklogPlanner.getTasks(id);
    return '<div class="org-content-heading"><small>'+esc(project.sourceName)+' · '+project.key+'</small><h3>'+esc(project.name)+'</h3><p>Открытый проект · В работе</p></div>'+
      '<section class="org-card"><h4>Участники проекта</h4>'+members.map(member=>personButton(member.who,member.role)).join("")+'</section>'+
      '<section class="org-card"><div class="org-section-heading"><h4>Открытые задачи · '+tasks.length+'</h4><button type="button" class="link" data-org-worklog="'+id+'">Открыть задачи и списание времени →</button></div>'+
      tasks.map(task=>'<div class="org-issue"><b>'+task.key+'</b><span>'+esc(task.title)+'</span><small>'+task.status+'</small></div>').join("")+'</section>';
  }
  function searchView() {
    const words=query.toLocaleLowerCase("ru").trim().split(/\s+/);
    const matches=text=>words.every(word=>text.toLocaleLowerCase("ru").includes(word));
    const employees=people.map((_,id)=>id).filter(id=>matches(people[id][0]+" "+people[id][1]+" "+departmentOf(id).name+" "+(teamOf(id)?.name||"")+" "+(window.employeeProfiles?Object.values(employeeProfiles.get(id)).filter(v=>typeof v==="string"&&!v.startsWith("data:")).join(" "):"")));
    const foundProjects=projects().filter(project=>matches(project.name+" "+project.key+" "+project.sourceName));
    return employeeList(employees,"Найденные сотрудники")+projectList(foundProjects,"Найденные проекты");
  }
  panel.addEventListener("input",event=>{if(event.target.id==="orgSearch"){query=event.target.value;paintContent();}});
  panel.addEventListener("click",event=>{
    if(event.target.closest("[data-org-close]")) {panel.close();return;}
    if(event.target.closest("[data-org-back]")) {route=trail.pop()||{view:"company"};query="";paint();return;}
    const worklog=event.target.closest("[data-org-worklog]");
    if(worklog){worklogPlanner.openProject(worklog.dataset.orgWorklog);return;}
    const tab=event.target.closest("[data-org-tab]");
    if(tab){route.tab=tab.dataset.orgTab;paint();return;}
    const button=event.target.closest("[data-org-view]");
    if(button) navigate({view:button.dataset.orgView,id:button.dataset.orgId,tab:"overview"});
  });
  document.addEventListener("portal-render",()=>{if(panel.open)paintContent();});
  function getOrganization(){return [
    {id:"company",name:"Вся компания",kind:"company",parent:null,lead:2,members:people.map((_,id)=>id)},
    {id:"products",name:"Цифровые продукты",kind:"direction",parent:"company",lead:2,members:[0,2,3,4]},
    {id:"operations",name:"Операционная деятельность",kind:"direction",parent:"company",lead:2,members:[1]},
    ...departments.flatMap(d=>[{id:d.id,name:d.name,kind:"department",parent:d.id==="engineering"?"products":"operations",lead:d.lead,members:d.id==="engineering"?[0,2,3,4]:[1]},...d.teams.map(t=>({id:t.id,name:t.name,kind:"team",parent:d.id,lead:t.lead??d.lead,members:[...t.members]}))]),
    {id:"engineering-lead",name:"Руководство департамента",kind:"team",parent:"engineering",lead:2,members:[2]}
  ];}
  return {open,getOrganization,getEmployeeDetail:id=>({department:departmentOf(id).name,direction:teamOf(id)?.name||"Управление",manager:managerOf(id),reports:reports(id),responsibility:responsibility[id],projects:projects().filter(p=>memberships.some(m=>m.project===p.id&&m.who===id)).map(p=>({...p,role:memberships.find(m=>m.project===p.id&&m.who===id).role}))}),getManager:managerOf,getEmployees:()=>people.map(([name,role,initials],id)=>({id,name,role,initials,department:departmentOf(id).name,team:teamOf(id)?.name||""}))};
})();
