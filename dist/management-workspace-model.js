"use strict";

window.managementWorkspaceModel=(()=>{
  const base=managementModel,day=86400000,asOf="2026-12-12";
  const modules={overview:"Обзор",team:"Команда",tasks:"Задачи",blockers:"Блокеры",resources:"Ресурсы",leaves:"Отпуска",onboarding:"Адаптация",approvals:"Согласования",dynamics:"Динамика"};
  const flow=["throughput","blocked","stale","cycle","lead","overdue","returns","planfact","delta"];
  const common=["overview","team","tasks","blockers","resources","leaves","onboarding","dynamics"];
  const templates={
    tl:{level:"people",modules:common,metrics:flow,personal:true,taskDetails:true,leaveBalances:true,leaveDates:true,resources:true},
    pm:{level:"people",modules:common,metrics:flow,personal:true,taskDetails:true,leaveBalances:false,leaveDates:true,resources:true},
    head:{level:"team",modules:[...common,"approvals"],metrics:flow,personal:true,taskDetails:true,leaveBalances:true,leaveDates:true,resources:true},
    director:{level:"department",modules:common,metrics:flow,personal:false,taskDetails:false,leaveBalances:false,leaveDates:false,resources:true},
    ceo:{level:"direction",modules:common,metrics:flow,personal:false,taskDetails:false,leaveBalances:false,leaveDates:false,resources:true},
    cpo:{level:"department",modules:common.filter(k=>k!=="leaves"),metrics:flow,personal:false,taskDetails:false,leaveBalances:false,leaveDates:false,resources:true},
    po:{level:"people",modules:common.filter(k=>k!=="leaves"),metrics:flow,personal:true,taskDetails:true,leaveBalances:false,leaveDates:false,resources:true},
    hr:{level:"people",modules:["overview","team","leaves","onboarding"],metrics:[],personal:true,taskDetails:false,leaveBalances:true,leaveDates:true,resources:false},
    mentor:{level:"people",modules:["overview","onboarding"],metrics:[],personal:false,taskDetails:false,leaveBalances:false,leaveDates:false,resources:false}
  };
  const metricDefs={
    throughput:{name:"Завершено",kind:"period",unit:"",tab:"tasks",filter:"done",definition:"Задачи, завершённые в выбранном периоде. Текущие открытые задачи сюда не входят."},
    blocked:{name:"Блокеры",kind:"current",unit:"",tab:"blockers",filter:"blocked",definition:"Открытые блокировки на дату среза. Длительность — календарное время с начала блокировки."},
    stale:{name:"Без смены статуса",kind:"current",unit:"",tab:"tasks",filter:"stale",definition:"Открытые задачи, статус которых не менялся дольше настроенного числа календарных дней."},
    cycle:{name:"Cycle Time",kind:"period",unit:"дн.",tab:"tasks",filter:"done",definition:"Медиана календарного времени от начала работы до завершения. Только задачи, завершённые за период."},
    lead:{name:"Lead Time",kind:"period",unit:"дн.",tab:"tasks",filter:"done",definition:"Медиана календарного времени от создания задачи до завершения. Только завершённые за период."},
    overdue:{name:"Просрочка",kind:"current",unit:"",tab:"tasks",filter:"overdue",definition:"Незавершённые задачи, срок которых уже прошёл на дату среза."},
    returns:{name:"Возвраты",kind:"period",unit:"",tab:"tasks",filter:"returns",definition:"Завершённые за период задачи с возвратом из проверки в работу. Показатель относится к процессу, а не к оценке человека."},
    planfact:{name:"План / факт",kind:"period",unit:"ч",tab:"resources",definition:"Плановые часы и фактические списания за период. Факт берётся из журнала времени, независимо от количества задач."},
    delta:{name:"Динамика завершения",kind:"period",unit:"%",tab:"dynamics",definition:"Изменение числа завершённых задач относительно предыдущего сопоставимого периода."}
  };
  const columnDefs={job:{name:"Должность",permission:"personal"},allocation:{name:"План по проектам",permission:"resources"},open:{name:"Открыто сейчас"},done:{name:"Завершено за период"},blocked:{name:"Блокеры"},stale:{name:"Без смены статуса"},overdue:{name:"Просрочено"},cycle:{name:"Cycle Time"},lead:{name:"Lead Time"},returns:{name:"Возвраты"},planfact:{name:"План / факт, ч",permission:"resources"},free:{name:"Свободно / перегруз, ч",permission:"resources"},leave:{name:"Отпуск: исп. / ост.",permission:"leaveBalances"}};
  const views={daily:{name:"Ежедневный контроль",tab:"team",pins:["throughput","blocked","stale"],columns:["job","allocation","open","done","blocked","stale","leave"]},sprint:{name:"Планирование спринта",tab:"tasks",pins:["throughput","cycle","overdue"],columns:["allocation","open","blocked","stale","overdue"]},resources:{name:"Ресурсы команды",tab:"resources",pins:["planfact","blocked","throughput"],columns:["allocation","planfact","free","leave"]},oneone:{name:"Подготовка к 1:1",tab:"team",pins:["throughput","stale","returns"],columns:["job","open","done","stale","returns","leave"]},quarter:{name:"Квартальный отчёт",tab:"overview",pins:["throughput","cycle","delta"],columns:["done","cycle","lead","returns","planfact"]}};
  const projectDefs=[{id:"fenix:DM",name:"Data Map",key:"DM",color:"#ec896c"},{id:"fenix:OTHERTASKS",name:"Общие задачи",key:"OTHERTASKS",color:"#b39ada"},{id:"emias:OMSINFPKG",name:"ЕРЗЛ",key:"OMSINFPKG",color:"#72bfb0"},{id:"portal:UNIT",name:"Unit 32",key:"UNIT",color:"#e0b569"},{id:"portal:PORTAL",name:"Портал",key:"PORTAL",color:"#7ba7d9"}];
  const allocations=[[45,0,20,10,35],[0,60,0,0,0],[25,20,0,20,20],[40,0,25,0,35],[30,0,25,25,20]];
  const causes=["Доступы","Смежная команда","Решение продукта","Внешний сервис"];
  const shift=base.shift,days=(a,b)=>Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/day));
  const median=arr=>{const a=arr.slice().sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length?(a[i]+a[Math.floor((a.length-1)/2)])/2:null;};
  function period(input={}){
    const type=["week","sprint","month","quarter","year"].includes(input.type)?input.type:"quarter",year=[2025,2026,2027].includes(Number(input.year))?Number(input.year):2026,quarter=[1,2,3,4].includes(Number(input.quarter))?Number(input.quarter):4,month=Number(input.month)||12;
    let start,end,label,previous;
    if(type==="week"||type==="sprint"){end=asOf;start=shift(end,type==="week"?-6:-13);label=type==="week"?"Последние 7 дней":"Последние 14 дней";}
    else {const first=type==="year"?0:type==="quarter"?(quarter-1)*3:Math.max(0,Math.min(11,month-1)),count=type==="year"?12:type==="quarter"?3:1;start=new Date(Date.UTC(year,first,1)).toISOString().slice(0,10);end=new Date(Date.UTC(year,first+count,0)).toISOString().slice(0,10);previous={start:new Date(Date.UTC(year,first-count,1)).toISOString().slice(0,10),end:new Date(Date.UTC(year,first,0)).toISOString().slice(0,10)};label=type==="year"?year+" год":type==="quarter"?["I","II","III","IV"][quarter-1]+" квартал "+year:new Date(Date.UTC(year,first,1)).toLocaleDateString("ru",{month:"long",year:"numeric"});}
    return {type,year:["week","sprint"].includes(type)?Number(asOf.slice(0,4)):year,quarter:["week","sprint"].includes(type)?Math.ceil(Number(asOf.slice(5,7))/3):quarter,month:["week","sprint"].includes(type)?Number(asOf.slice(5,7)):month,start,end,label,previous:previous||{start:shift(start,-(days(start,end)+1)),end:shift(start,-1)}};
  }
  function rights(data,actor,scope){
    const grants=base.access(data,actor,scope).grants,ts=grants.map(g=>templates[g.role]).filter(Boolean),r={scope,grants,level:ts[0]?.level||"people",modules:[...new Set(ts.flatMap(t=>t.modules))],metrics:[...new Set(ts.flatMap(t=>t.metrics))]};
    for(const k of ["personal","taskDetails","leaveBalances","leaveDates","resources"])r[k]=ts.some(t=>t[k]);
    const overrides=Object.entries(data.managementAccess?.[actor]||{}).filter(([id])=>base.within(scope,id));
    overrides.sort(([a],[b])=>base.within(a,b)?1:-1);
    for(const [,o] of overrides){for(const k of ["personal","taskDetails","leaveBalances","leaveDates","resources"])if(typeof o[k]==="boolean")r[k]=o[k];if(Array.isArray(o.modules))r.modules=o.modules.filter(k=>modules[k]);}
    if(!grants.length)return {...r,modules:[],metrics:[],personal:false,taskDetails:false,leaveBalances:false,leaveDates:false,resources:false};
    if(!r.personal){r.taskDetails=false;r.leaveBalances=false;r.leaveDates=false;}
    r.resources=r.resources&&r.modules.includes("resources");r.leaveBalances=r.leaveBalances&&r.modules.includes("leaves");r.leaveDates=r.leaveDates&&r.modules.includes("leaves");r.taskDetails=r.taskDetails&&(r.modules.includes("tasks")||r.modules.includes("blockers"));
    if(!r.resources){r.modules=r.modules.filter(k=>k!=="resources");r.metrics=r.metrics.filter(k=>k!=="planfact");}
    if(!r.modules.includes("tasks"))r.metrics=r.metrics.filter(k=>!["throughput","cycle","lead","overdue","returns","stale"].includes(k));
    if(!r.modules.includes("blockers"))r.metrics=r.metrics.filter(k=>k!=="blocked");
    if(!r.modules.includes("dynamics"))r.metrics=r.metrics.filter(k=>k!=="delta");
    return r;
  }
  function allowedColumns(r){return Object.keys(columnDefs).filter(k=>(!columnDefs[k].permission||r[columnDefs[k].permission])&&(k!=="job"||r.modules.includes("team"))&&(!["open","done","stale","overdue","cycle","lead","returns"].includes(k)||r.modules.includes("tasks"))&&(k!=="blocked"||r.modules.includes("blockers")));}
  function preferences(data,actor,scope){
    const r=rights(data,actor,scope),saved=data.managementWorkspace?.[actor]?.[scope]||{},template=views[saved.view]||views.daily,allowed=allowedColumns(r);
    const legacy=data.managementPreferences?.[actor]?.[scope],pins=Array.isArray(saved.pins)?saved.pins:Array.isArray(legacy)?legacy:template.pins;
    const filteredPins=[...new Set(pins.filter(k=>r.metrics.includes(k)))];for(const k of r.metrics)if(filteredPins.length<Math.min(3,r.metrics.length)&&!filteredPins.includes(k))filteredPins.push(k);
    const tabs=(Array.isArray(saved.modules)?saved.modules:Object.keys(modules)).filter(k=>r.modules.includes(k));for(const k of r.modules)if(!tabs.includes(k)&&!Array.isArray(saved.modules))tabs.push(k);
    return {view:views[saved.view]?saved.view:"daily",pins:filteredPins.slice(0,3),columns:(Array.isArray(saved.columns)?saved.columns:template.columns).filter(k=>allowed.includes(k)),modules:tabs.length?tabs:r.modules.slice(0,1),density:saved.density==="comfortable"?"comfortable":"compact",startTab:r.modules.includes(saved.startTab)?saved.startTab:r.modules.includes(template.tab)?template.tab:r.modules[0]||"onboarding",stale:clamp(saved.stale,3,60,7),block:clamp(saved.block,1,60,5),warning:clamp(saved.warning,1,90,14),overload:clamp(saved.overload,100,200,100),period:period(saved.period||{type:data.managementPeriod?.[actor]?.quarter===0?"year":"quarter",...data.managementPeriod?.[actor]})};
  }
  const clamp=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Math.round(Number(n)))):fallback;
  function savePreferences(data,actor,scope,value){
    const r=rights(data,actor,scope);if(!r.grants.length)throw Error("Нет доступа к этой области.");
    if(!Array.isArray(value.pins)||new Set(value.pins).size!==value.pins.length||value.pins.length!==Math.min(3,r.metrics.length)||value.pins.some(k=>!r.metrics.includes(k)))throw Error("Выберите три разных доступных показателя.");
    const cols=allowedColumns(r);if(value.columns.some(k=>!cols.includes(k))||value.modules.some(k=>!r.modules.includes(k))||!value.modules.includes(value.startTab))throw Error("Столбцы и стартовый раздел должны быть доступны по правам и включены.");
    ((data.managementWorkspace??={})[actor]??={})[scope]={...value,pins:[...value.pins],columns:[...new Set(value.columns)],modules:[...new Set(value.modules)]};
    return preferences(data,actor,scope);
  }
  function setAccess(data,actor,target,scope,value){
    if(!base.can(data,actor,"company","roles"))throw Error("Настройка прав доступна администратору компании.");
    if(!base.access(data,target,scope).grants.length)throw Error("Сначала назначьте сотруднику роль для этой области.");
    if(!Array.isArray(value.modules)||value.modules.some(k=>!modules[k]))throw Error("Неизвестный модуль.");
    const next={modules:[...new Set(value.modules)]};for(const k of ["personal","taskDetails","leaveBalances","leaveDates","resources"]){if(typeof value[k]!=="boolean")throw Error("Проверьте права на персональные данные.");next[k]=value[k];}
    ((data.managementAccess??={})[target]??={})[scope]=next;
  }
  function relation(directory,id,actor){if(id===actor)return "Это вы";let manager=directory.find(p=>p.id===id)?.manager;const seen=new Set();if(manager===actor)return "Прямое подчинение";while(manager!==null&&manager!==undefined&&!seen.has(manager)){if(manager===actor)return "Косвенное подчинение";seen.add(manager);manager=directory.find(p=>p.id===manager)?.manager;}return "В области ответственности";}
  function orgMembers(nodes,id){return nodes.find(n=>n.id===id)?.members||base.scopes[id]?.members||[];}
  function fixtureTasks(directory){
    const rows=[],titles=["Подключить единый вход","Обновить профиль сотрудника","Проверить интеграцию","Уточнить контракт API","Подготовить релиз","Обновить уведомления","Согласовать требования"];
    for(const p of directory){const projects=projectDefs.filter((_,i)=>allocations[p.id]?.[i]);
      for(let i=0;i<6;i++){
        const project=projects[i%projects.length],age=[9,12,8,2,7,1][(i+p.id)%6],blocked=i<2&&p.id!==1?2+(p.id+i*5)%11:0;
        rows.push({id:"open:"+p.id+":"+i,key:project.key+"-"+(100+p.id*10+i),title:titles[(i+p.id)%titles.length],who:p.id,project:project.id,status:blocked?"Заблокировано":["В работе","На проверке","Тестирование"][i%3],created:shift(asOf,-(Math.max(age,blocked)+8)),started:shift(asOf,-(Math.max(age,blocked)+3)),changed:shift(asOf,-Math.max(age,blocked)),due:shift(asOf,i%3===0?-3:5),done:null,returned:false,blockStart:blocked?shift(asOf,-blocked):null,cause:blocked?causes[(p.id+i)%causes.length]:null,reason:blocked?["Нужен доступ к стенду","Ждём контракт API","Согласовать решение по интерфейсу","Ожидаем восстановления сервиса"][(p.id+i)%4]:null,blockOwner:blocked?(i?2:0):null,source:"demo"});
      }
      for(let i=0;i<15;i++){const project=projects[i%projects.length],done=shift(asOf,-[1,3,7,10,15,23,35,48,65,84,110,160,230,300,370][i]),cycle=2+(i*3+p.id)%13;rows.push({id:"done:"+p.id+":"+i,key:project.key+"-"+(300+p.id*20+i),title:titles[(i+p.id)%titles.length],who:p.id,project:project.id,status:"Завершено",created:shift(done,-cycle-3-i%5),started:shift(done,-cycle),changed:done,due:done,done,returned:i%4===0,blockStart:null,cause:null,source:"demo"});}
    }return rows;
  }
  function leaveRecords(data,ids,year){
    const local=(data.leaves||[]).filter(l=>ids.includes(l.who)&&!l.deletedAt&&(!l.type||l.type==="paid")&&["approved","pending",undefined].includes(l.status)).map(l=>({...l,status:l.status||([1,3].includes(l.who)&&["2026-11-16","2026-11-23"].includes(l.start)?"approved":"pending"),source:"portal"})),records=[...local];
    for(const who of ids){
      if(!local.some(l=>l.who===who&&l.status==="approved"&&l.start<=asOf&&l.end>=year+"-01-01"))records.push({id:"demo-leave-past-"+who+year,who,start:year+"-06-01",end:year+"-06-"+String(10+who).padStart(2,"0"),status:"approved",source:"demo"});
      if(year===2026&&[0,3].includes(who)&&!local.some(l=>l.who===who&&l.end>asOf))records.push({id:"demo-leave-future-"+who,who,start:who===0?"2026-12-21":"2026-12-23",end:who===0?"2026-12-25":"2026-12-28",status:"approved",source:"demo"});
    }return records;
  }
  function leaveSummary(data,ids,year){
    const records=leaveRecords(data,ids,year),until=asOf<year+"-12-31"?asOf:year+"-12-31",rows=ids.map(who=>{
      const mine=records.filter(l=>l.who===who&&l.end>=year+"-01-01"&&l.start<=year+"-12-31"),used=new Set(),planned=new Set();
      for(const l of mine)for(let d=[l.start,year+"-01-01"].sort().reverse()[0],end=[l.end,year+"-12-31"].sort()[0];d<=end;d=shift(d,1)){if(d<=until&&l.status==="approved")used.add(d);if(d>asOf)planned.add(d);}
      const accrued=year>2026?0:28,carry=[4,0,2,0,3][who]||0;
      return {who,accrued,carry,used:used.size,remaining:accrued+carry-used.size,planned:planned.size,records:mine,source:mine.some(l=>l.source==="portal")?"Периоды портала + демо-баланс":"Демо-периоды и баланс"};
    });
    const overlaps=[];for(let i=0;i<records.length;i++)for(let j=i+1;j<records.length;j++){const a=records[i],b=records[j];if(a.who!==b.who&&a.end>=asOf&&b.end>=asOf&&a.start<=b.end&&b.start<=a.end)overlaps.push({a:a.who,b:b.who,start:[a.start,b.start].sort().reverse()[0],end:[a.end,b.end].sort()[0],pending:a.status==="pending"||b.status==="pending"});}
    return {rows,overlaps,records};
  }
  function workdays(start,end){let n=0;for(let d=start;d<=end;d=shift(d,1)){const wd=new Date(d+"T12:00:00Z").getUTCDay();if(wd!==0&&wd!==6)n++;}return n;}
  function resources(data,ids,p,project){
    const end=[p.end,asOf].sort()[0],rows=[];
    for(const who of ids){const absent=new Set();for(const l of leaveRecords(data,[who],p.year).filter(l=>l.status==="approved"))for(let d=[l.start,p.start].sort().reverse()[0],last=[l.end,p.end].sort()[0];d<=last;d=shift(d,1))if(workdays(d,d))absent.add(d);
      const capacity=Math.max(0,workdays(p.start,p.end)*8-absent.size*8),plan=allocations[who]||[],portal=(data.logs||[]).filter(l=>l.who===who&&(l.date||"2026-11-03")>=p.start&&(l.date||"2026-11-03")<=end),records=[];
      if(portal.length){for(const l of portal){const seconds=l.seconds??Number(l.hours||0)*3600;if(Number.isFinite(seconds)&&seconds>=0)records.push({date:l.date||"2026-11-03",project:l.projectId||"unknown",hours:seconds/3600,source:"portal"});}}
      else if(p.start<=end){for(let d=p.start;d<=end;d=shift(d,1)){if(!workdays(d,d)||absent.has(d))continue;for(let i=0;i<plan.length;i++)if(plan[i])records.push({date:d,project:projectDefs[i].id,hours:(5.5+(Number(d.slice(-2))+who)%4)*plan[i]/100,source:"demo"});}}
      const projects=projectDefs.map((pr,i)=>({...pr,share:plan[i]||0,plan:capacity*(plan[i]||0)/100,fact:records.filter(r=>r.project===pr.id).reduce((s,r)=>s+r.hours,0)})),planAll=projects.reduce((s,x)=>s+x.plan,0),selected=projects.filter(pr=>!project||pr.id===project),fact=records.filter(r=>!project||r.project===project).reduce((s,r)=>s+r.hours,0);
      rows.push({who,capacity,plan: selected.reduce((s,x)=>s+x.plan,0),planAll,fact,unknown:records.filter(r=>r.project==="unknown").reduce((s,r)=>s+r.hours,0),free:Math.max(0,capacity-planAll),over:Math.max(0,planAll-capacity),load:capacity?planAll/capacity*100:0,projects,source:portal.length?"Журнал портала":"Демо-журнал времени",recordCount:records.length,calendarHours:(data.events||[]).filter(e=>e.participants.includes(who)&&e.date>=p.start&&e.date<=p.end).reduce((s,e)=>{const a=e.start.split(":").map(Number),b=e.end.split(":").map(Number);return s+(b[0]*60+b[1]-a[0]*60-a[1])/60;},0)});
    }return rows;
  }
  function stats(tasks,ids,p,pref,resourceRows){
    const pool=tasks.filter(t=>ids.includes(t.who)),done=pool.filter(t=>t.done&&t.done>=p.start&&t.done<=p.end),previous=pool.filter(t=>t.done&&t.done>=p.previous.start&&t.done<=p.previous.end),open=pool.filter(t=>!t.done),blocked=open.filter(t=>t.blockStart),stale=open.filter(t=>days(t.changed,asOf)>=pref.stale),rs=resourceRows.filter(r=>ids.includes(r.who));
    return {open:open.length,done:done.length,throughput:done.length,blocked:blocked.length,stale:stale.length,overdue:open.filter(t=>t.due<asOf).length,cycle:median(done.map(t=>days(t.started,t.done))),lead:median(done.map(t=>days(t.created,t.done))),returns:done.filter(t=>t.returned).length,plan:rs.reduce((s,r)=>s+r.plan,0),fact:rs.reduce((s,r)=>s+r.fact,0),free:rs.reduce((s,r)=>s+r.free,0),over:rs.reduce((s,r)=>s+r.over,0),capacity:rs.reduce((s,r)=>s+r.capacity,0),blockMean:blocked.length?blocked.reduce((s,t)=>s+days(t.blockStart,asOf),0)/blocked.length:0,blockMax:Math.max(0,...blocked.map(t=>days(t.blockStart,asOf))),delta:previous.length?(done.length-previous.length)/previous.length*100:null,previousDone:previous.length};
  }
  function report(data,actor,scope,filter={},directory=[],nodes=[]){
    const r=rights(data,actor,scope),pref=preferences(data,actor,scope),p=period(filter.period||pref.period);if(!r.grants.length||!r.modules.length)return {rights:r,pref,period:p,people:[],tasks:[],groups:[],attention:[],metrics:[],resources:[],leaves:{rows:[],overlaps:[]},projects:[],totals:{}};
    const allowedIds=orgMembers(nodes,scope),node=filter.node||scope;
    if(node!==scope&&!base.within(node,scope))throw Error("Подразделение вне области ответственности.");
    let ids=orgMembers(nodes,node).filter(id=>allowedIds.includes(id));
    if(filter.person!==undefined&&filter.person!==null){if(!r.personal||!ids.includes(Number(filter.person)))throw Error("Персональная детализация недоступна.");ids=[Number(filter.person)];}
    const visibleProjects=projectDefs.filter((pr,i)=>ids.some(id=>allocations[id]?.[i]));if(filter.project&&!visibleProjects.some(pr=>pr.id===filter.project))throw Error("Проект вне области ответственности.");
    if(filter.project)ids=ids.filter(id=>allocations[id]?.[projectDefs.findIndex(p=>p.id===filter.project)]);
    const all=fixtureTasks(directory).filter(t=>ids.includes(t.who)&&(!filter.project||t.project===filter.project)),rs=resources(data,ids,p,filter.project),leaves=leaveSummary(data,ids,p.year),totals=stats(all,ids,p,pref,rs);
    const members=r.personal&&r.modules.includes("team")?ids.map(id=>({...directory.find(e=>e.id===id),relation:relation(directory,id,actor),...stats(all,[id],p,pref,rs),resource:r.resources?rs.find(x=>x.who===id):null,leave:r.leaveBalances?leaves.rows.find(x=>x.who===id):null,leaveDates:r.leaveDates?leaves.records.filter(x=>x.who===id):[]})):[];
    const groupNodes=nodes.filter(n=>n.parent===node&&base.within(n.id,scope)),groups=groupNodes.map(n=>({id:n.id,name:n.name,kind:n.kind,count:n.members.filter(id=>ids.includes(id)).length,...stats(all,n.members.filter(id=>ids.includes(id)),p,pref,rs),allocation:r.resources?projectDefs.map((pr,i)=>({...pr,share:rs.filter(row=>n.members.includes(row.who)).reduce((sum,row)=>sum+(row.projects.find(x=>x.id===pr.id)?.plan||0),0)/Math.max(1,rs.filter(row=>n.members.includes(row.who)).reduce((sum,row)=>sum+row.capacity,0))*100})):[]})).filter(g=>g.count);
    const attention=[];if(r.modules.includes("blockers")){const long=all.filter(t=>!t.done&&t.blockStart&&days(t.blockStart,asOf)>=pref.block);if(long.length)attention.push({id:"blockers",title:"Долгие блокировки",count:long.length,detail:"От "+pref.block+" дн.; максимум "+totals.blockMax+" дн.",tab:"blockers",filter:"long"});}
    if(r.modules.includes("tasks")&&totals.stale)attention.push({id:"stale",title:"Без смены статуса",count:totals.stale,detail:"От "+pref.stale+" календарных дней",tab:"tasks",filter:"stale"});
    if(r.resources&&rs.some(x=>x.load>pref.overload))attention.push({id:"overload",title:"Плановая перегрузка",count:rs.filter(x=>x.load>pref.overload).length,detail:"План выше "+pref.overload+"% доступной ёмкости",tab:"resources",filter:"overload"});
    if(r.modules.includes("leaves")&&leaves.overlaps.length)attention.push({id:"leaves",title:"Пересечение отпусков",count:leaves.overlaps.length,detail:"Периоды сотрудников пересекаются",tab:"leaves",filter:"overlap"});
    const plans=base.visiblePlans(data,actor).filter(x=>ids.includes(x.who)&&x.status==="active"&&x.end<=shift(asOf,pref.warning));if(r.modules.includes("onboarding")&&plans.length)attention.push({id:"onboarding",title:"Контрольные даты адаптации",count:plans.length,detail:"В ближайшие "+pref.warning+" дней или уже прошли",tab:"onboarding"});
    const trend=[];const trendEnd=[p.end,asOf].sort()[0];let cursor=p.start;
    while(cursor<=trendEnd){const end=(p.type==="year"||p.type==="quarter")?new Date(Date.UTC(Number(cursor.slice(0,4)),Number(cursor.slice(5,7)),0)).toISOString().slice(0,10):shift(cursor,p.type==="week"?0:p.type==="sprint"?1:6),last=[end,trendEnd].sort()[0];trend.push({start:cursor,end:last,count:all.filter(t=>t.done&&t.done>=cursor&&t.done<=last).length});cursor=shift(last,1);}
    const metrics=r.metrics.map(id=>({...metricDefs[id],id,value:id==="throughput"?totals.done:id==="planfact"?totals.fact:totals[id],plan:totals.plan}));
    const taskRows=r.taskDetails?all.filter(t=>r.modules.includes("tasks")||(!t.done&&t.blockStart)).map(t=>({...t,age:days(t.changed,asOf),blockDays:t.blockStart?days(t.blockStart,asOf):0})):[];
    const blockGroups=causes.map(cause=>{const rows=all.filter(t=>!t.done&&t.cause===cause),long=rows.filter(t=>days(t.blockStart,asOf)>=pref.block);return {cause,count:rows.length,mean:rows.length?rows.reduce((s,t)=>s+days(t.blockStart,asOf),0)/rows.length:0,max:Math.max(0,...rows.map(t=>days(t.blockStart,asOf))),longCount:long.length,longMean:long.length?long.reduce((s,t)=>s+days(t.blockStart,asOf),0)/long.length:0,longMax:Math.max(0,...long.map(t=>days(t.blockStart,asOf)))};}).filter(g=>g.count);
    const safeLeaves=r.modules.includes("leaves")?{rows:r.personal&&r.leaveBalances?leaves.rows:[],dates:r.personal&&r.leaveDates?leaves.records:[],overlaps:r.personal&&r.leaveDates?leaves.overlaps:[],overlapCount:leaves.overlaps.length,used:leaves.rows.reduce((s,x)=>s+x.used,0),remaining:leaves.rows.reduce((s,x)=>s+x.remaining,0),planned:leaves.rows.reduce((s,x)=>s+x.planned,0)}:{rows:[],dates:[],overlaps:[]};
    if(!r.modules.includes("tasks"))for(const obj of members)for(const key of ["open","done","throughput","cycle","lead","stale","returns","overdue"])delete obj[key];
    if(!r.modules.includes("blockers"))for(const obj of members)for(const key of ["blocked","blockMean","blockMax"])delete obj[key];
    if(!r.resources)for(const obj of [totals,...members,...groups])for(const key of ["plan","fact","capacity","free","over"])delete obj[key];
    return {rights:r,pref,period:p,scope,node,asOf,people:members,tasks:taskRows,groups,attention,metrics,blockGroups,trend,resources:r.resources&&r.personal?rs:[],resourceProjects:r.resources?visibleProjects.map(pr=>({...pr,plan:rs.reduce((s,r)=>s+(r.projects.find(x=>x.id===pr.id)?.plan||0),0),fact:rs.reduce((s,r)=>s+(r.projects.find(x=>x.id===pr.id)?.fact||0),0)})):[],leaves:safeLeaves,projects:visibleProjects,totals,count:ids.length,hasLocalTime:rs.some(x=>x.source==="Журнал портала"),hiddenDetails:!r.personal||!r.taskDetails};
  }
  function taskDetail(data,actor,scope,id,directory,nodes){const r=report(data,actor,scope,{},directory,nodes),task=r.tasks.find(t=>t.id===id);if(!task)throw Error("Карточка задачи недоступна по правам.");return task;}
  return {asOf,modules,templates,metricDefs,columnDefs,views,projectDefs,causes,period,rights,preferences,allowedColumns,savePreferences,setAccess,report,taskDetail,days,median,orgMembers,relation};
})();
