"use strict";

window.managementModel=(()=>{
  const scopes={
    company:{name:"Вся компания",members:[0,1,2,3,4],parent:null},
    products:{name:"Цифровые продукты",members:[0,2,3,4],parent:"company"},
    operations:{name:"Операционная деятельность",members:[1],parent:"company"},
    engineering:{name:"Департамент разработки",members:[0,2,3,4],parent:"products"},
    finance:{name:"Финансы и бухгалтерия",members:[1],parent:"operations"},
    portal:{name:"Команда портала",members:[0,3,4],parent:"engineering"},
    accounting:{name:"Бухгалтерия",members:[1],parent:"finance"},
    "engineering-lead":{name:"Руководство департамента",members:[2],parent:"engineering"},
    datamap:{name:"Продукт Data Map",members:[0,2,3,4],parent:"engineering"},
    emias:{name:"Продукт ЕМИАС",members:[0,3,4],parent:"engineering"}
  };
  const roles={
    ceo:{name:"CEO",description:"Цели и результаты компании",metrics:["goals","throughput","adoption"],actions:["team","roles"]},
    cpo:{name:"CPO",description:"Портфель и результаты продуктов",metrics:["goals","adoption","throughput","cycle"],actions:["team"]},
    po:{name:"PO",description:"Цели и развитие своего продукта",metrics:["goals","adoption","throughput","blocked"],actions:["team"]},
    pm:{name:"PM",description:"Сроки, поток задач и загрузка команды",metrics:["cycle","throughput","blocked","load"],actions:["team"]},
    tl:{name:"TL",description:"Команда, качество и технические блокеры",metrics:["cycle","throughput","blocked","quality","load"],actions:["team"]},
    director:{name:"Директор направления",description:"Сводка по отделам направления",metrics:["cycle","throughput","blocked","load"],actions:["team"]},
    head:{name:"Руководитель отдела",description:"Сотрудники, согласования и адаптация",metrics:["load","throughput","blocked"],actions:["team","onboarding","approvals"]},
    hr:{name:"HR",description:"Планы адаптации и сопровождение сотрудников",metrics:[],actions:["team","onboarding"]},
    mentor:{name:"Наставник",description:"Адаптация закреплённых сотрудников",metrics:[],actions:["mentoring"]}
  };
  const defaults=[{who:0,role:"tl",scope:"portal"},{who:1,role:"hr",scope:"company"},{who:2,role:"ceo",scope:"company"},{who:2,role:"head",scope:"engineering"},{who:3,role:"mentor",scope:"portal"},{who:4,role:"pm",scope:"datamap"}];
  const metrics={
    cycle:{name:"Cycle time",unit:"дн.",definition:"Медиана календарных дней от начала работы до завершения задачи. Учитываются задачи, завершённые в выбранном периоде.",source:"История статусов Jira · демо"},
    throughput:{name:"Завершено задач",unit:"",definition:"Количество задач, завершённых за выбранный период.",source:"Задачи Jira · демо"},
    blocked:{name:"Заблокировано",unit:"",definition:"Задачи из демонстрационного среза на конец периода со статусом «Заблокировано».",source:"Срез Jira на конец периода · демо"},
    load:{name:"Плановая загрузка",unit:"%",definition:"Отношение запланированных часов команды к доступным часам. Демонстрационный план ёмкости; не оценка эффективности отдельного сотрудника.",source:"План команды · демо"},
    goals:{name:"Достижение целей",unit:"%",definition:"Средняя доля достижения целей продукта за период. Каждая цель ограничена 100%.",source:"Продуктовые цели · демо"},
    adoption:{name:"Активные пользователи",unit:"",definition:"Среднее число активных пользователей продукта в месяц за выбранный период.",source:"Продуктовая аналитика · демо"},
    quality:{name:"Без возврата в работу",unit:"%",definition:"Доля завершённых задач, которые не возвращались в работу после проверки.",source:"История проверок Jira · демо"}
  };
  const within=(child,parent)=>{if(!scopes[child]||!scopes[parent])return false;for(let s=child;s;s=scopes[s].parent)if(s===parent)return true;return false;};
  const assignments=data=>Array.isArray(data.managementRoles)?data.managementRoles:defaults;
  const grants=(data,who)=>assignments(data).filter(g=>g.who===who&&roles[g.role]&&scopes[g.scope]);
  function access(data,who,scope){
    const active=grants(data,who).filter(g=>within(scope,g.scope));
    return {grants:active,metrics:[...new Set(active.flatMap(g=>roles[g.role].metrics))],actions:[...new Set(active.flatMap(g=>roles[g.role].actions))]};
  }
  const can=(data,who,scope,action)=>access(data,who,scope).actions.includes(action);
  const availableScopes=(data,who)=>Object.keys(scopes).filter(s=>access(data,who,s).grants.length);
  const dateOK=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const shift=(s,n)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  function period(year,quarter){
    year=Number(year);quarter=Number(quarter);
    if(!Number.isInteger(year)||year<2025||year>2027||![0,1,2,3,4].includes(quarter))throw Error("Выберите доступный год и период.");
    const month=quarter?(quarter-1)*3:0,endMonth=quarter?month+3:12;
    return {year,quarter,start:new Date(Date.UTC(year,month,1)).toISOString().slice(0,10),end:new Date(Date.UTC(year,endMonth,0)).toISOString().slice(0,10),label:quarter?quarter+" квартал "+year:year+" год"};
  }
  function report(data,who,scope,year,quarter){
    const allowed=access(data,who,scope).metrics,p=period(year,quarter),rows=[],monthly=[];
    if(!scopes[scope]||!allowed.length)return {period:p,metrics:[],rows:[],monthly:[]};
    const members=scopes[scope].members.filter(id=>[0,3,4].includes(id));
    for(let month=1;month<=12;month++){
      const monthDate=year+"-"+String(month).padStart(2,"0")+"-15";if(monthDate<p.start||monthDate>p.end)continue;
      const startCount=rows.length;
      for(const member of members)for(let i=0;i<3+(month+member)%5;i++){
        const cycle=2+(month+member*3+i*2+Number(year))%12;
        const end=year+"-"+String(month).padStart(2,"0")+"-"+String(16+i*2).padStart(2,"0");
        rows.push({key:(scope==="emias"?"OMS":scope==="datamap"?"DM":"PORTAL")+"-"+(month*100+member*10+i),title:["Подготовить требования","Реализовать сценарий","Проверить интеграцию","Обновить интерфейс","Подготовить релиз"][i],who:member,start:shift(end,-cycle),end,days:cycle,returned:(member+i+month)%5===0});
      }
      monthly.push({month,count:rows.length-startCount});
    }
    const sorted=rows.map(r=>r.days).sort((a,b)=>a-b),mid=Math.floor(sorted.length/2),median=sorted.length?(sorted[mid]+sorted[Math.max(0,mid-(sorted.length%2===0?1:0))])/2:null;
    const seed=Object.keys(scopes).indexOf(scope)+Number(year)+(Number(quarter)||2);
    const values={cycle:median,throughput:rows.length,blocked:members.length?2+seed%5:0,load:members.length?72+seed%27:null,goals:64+seed%30,adoption:430+seed%200*7,quality:rows.length?Math.round(rows.filter(r=>!r.returned).length/rows.length*100):null};
    return {period:p,metrics:allowed.map(id=>({id,...metrics[id],value:values[id]})),rows,monthly};
  }
  function setRoles(data,actor,who,next){
    if(!can(data,actor,"company","roles"))throw Error("Назначать роли может администратор компании.");
    if(!Number.isInteger(who)||who<0||who>4||!Array.isArray(next))throw Error("Некорректный сотрудник.");
    const unique=new Set();
    for(const g of next){if(!roles[g.role]||!scopes[g.scope]||unique.has(g.role+":"+g.scope))throw Error("Проверьте роли и области: повторения не допускаются.");unique.add(g.role+":"+g.scope);}
    const updated=assignments(data).filter(g=>g.who!==who).concat(next.map(g=>({who,role:g.role,scope:g.scope})));
    if(!updated.some(g=>g.role==="ceo"&&g.scope==="company"))throw Error("Оставьте хотя бы одного администратора CEO для всей компании.");
    data.managementRoles=updated;
  }
  function visiblePlans(data,actor,scope){
    return (data.onboardingPlans||[]).filter(p=>(!scope||within(p.scope,scope)||(scopes[scope]?.members.includes(p.who)&&(p.who===actor||p.manager===actor||p.mentor===actor)))&&(p.who===actor||p.manager===actor||p.mentor===actor||can(data,actor,p.scope,"onboarding")));
  }
  function planProgress(data,plan){const steps=plan.steps.map(s=>({...s,done:!!(data.tasks||[]).find(t=>t.id===s.taskId&&t.done&&!t.onboardingCancelled),cancelled:!!(data.tasks||[]).find(t=>t.id===s.taskId)?.onboardingCancelled}));return {steps,done:steps.filter(s=>s.done).length,total:steps.length};}
  function createPlan(data,actor,input,id,now){
    const scope=input.scope;
    if(!can(data,actor,scope,"onboarding"))throw Error("Нет права создавать планы в этой области.");
    const {who,manager,mentor,start,end}=input;
    if(!scopes[scope].members.includes(who))throw Error("Сотрудник должен входить в выбранную область.");
    if(![manager,mentor].every(p=>Number.isInteger(p)&&p>=0&&p<5&&p!==who))throw Error("Выберите руководителя и наставника, отличных от сотрудника.");
    if(!dateOK(start)||!dateOK(end)||end<start||end>shift(start,366))throw Error("Проверьте даты: окончание не раньше выхода и не позже чем через год.");
    if((data.onboardingPlans||[]).some(p=>p.who===who&&p.status==="active"))throw Error("У сотрудника уже есть действующий план адаптации.");
    if(!["developer","analyst","qa"].includes(input.template))throw Error("Выберите шаблон адаптации.");
    const plan={id:id(),scope,who,manager,mentor,start,end,template:input.template,status:"active",createdBy:actor,createdAt:now,steps:[],automations:[],history:[{text:"Создан план адаптации",actor,date:now}]};
    const task=(title,assignee,due,kind="step")=>{const t={id:id(),kind:"onboarding",onboardingPlanId:plan.id,from:actor,who:assignee,title,due,done:false,description:"План адаптации сотрудника. Контрольная дата завершения ИС: "+end,createdAt:now};(data.tasks??=[]).push(t);return t;};
    const special={developer:"Первое изменение продукта и ревью",analyst:"Первое описание требований и разбор с командой",qa:"Первый тестовый сценарий и проверка результата"}[input.template];
    for(const [title,assignee,offset] of [["Согласовать цели адаптации",manager,0],["Познакомить с командой и рабочими процессами",mentor,0],[special,who,7],["Провести промежуточную обратную связь",mentor,30],["Подвести итоги испытательного срока",manager,null]]){
      const due=offset===null?end:[shift(start,offset),end].sort()[0],t=task(title,assignee,due);
      plan.steps.push({id:id(),title,who:assignee,due,taskId:t.id});
    }
    task("Скоро завершение ИС · проверить план адаптации",manager,[shift(end,-7),start].sort().reverse()[0],"reminder");
    if(input.groups)plan.automations.push({id:id(),kind:"groups",title:"Группы доступа · "+{developer:"Разработка: базовые инструменты",analyst:"Аналитика: базовые инструменты",qa:"Тестирование: базовые инструменты"}[input.template],status:"approval",approver:manager});
    if(input.chats)plan.automations.push({id:id(),kind:"chats",title:"Чаты команды и адаптации",status:"approval",approver:manager});
    if(input.meetings){
      const slots=[["Знакомство и цели адаптации",start],["Обратная связь по адаптации",[shift(start,30),end].sort()[0]],["Итоги испытательного срока",end]],unique=new Set();
      for(const [title,date] of slots){
        const participants=[...new Set([who,manager,mentor])];
        let minutes=600;
        while([...(data.events||[]),...(input.calendarEvents||[])].some(e=>e.date===date&&e.start<clock(minutes+30)&&e.end>clock(minutes)&&e.participants.some(p=>participants.includes(p))))minutes+=30;
        if(minutes>1050){plan.automations.push({id:id(),kind:"meeting",title,date,status:"conflict"});continue;}
        const event={id:id(),kind:"meeting",title,date,start:clock(minutes),end:clock(minutes+30),participants,organizer:manager,description:"Контрольная встреча по плану адаптации.",context:"Обсудить прогресс, вопросы сотрудника и следующие шаги.",url:null,onboardingPlanId:plan.id};
        if(unique.has(date+event.start))continue;unique.add(date+event.start);(data.events??=[]).push(event);plan.automations.push({id:id(),kind:"meeting",title,date,status:"local",eventId:event.id});
      }
    }
    (data.onboardingPlans??=[]).push(plan);return plan;
  }
  const clock=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
  function schedule(data,actor,planId,automationId,date,start,id,now,calendarEvents=[]){
    const plan=(data.onboardingPlans||[]).find(p=>p.id===planId),item=plan?.automations.find(a=>a.id===automationId);
    if(!plan||plan.status!=="active"||!item||item.status!=="conflict"||(actor!==plan.manager&&!can(data,actor,plan.scope,"onboarding")))throw Error("Нет права назначить встречу.");
    if(!dateOK(date)||date<plan.start||date>plan.end||!/^\d{2}:\d{2}$/.test(start))throw Error("Выберите дату внутри плана и корректное время.");
    const [hour,minute]=start.split(":").map(Number),end=clock(hour*60+minute+30);
    if(hour>23||minute>59||hour*60+minute+30>=1440)throw Error("Встреча должна завершиться в этот же день.");
    const participants=[...new Set([plan.who,plan.manager,plan.mentor])];
    if([...(data.events||[]),...calendarEvents].some(e=>e.date===date&&e.start<end&&e.end>start&&e.participants.some(p=>participants.includes(p))))throw Error("У одного из участников уже есть встреча в это время.");
    const event={id:id(),kind:"meeting",title:item.title,date,start,end,participants,organizer:plan.manager,description:"Контрольная встреча по плану адаптации.",context:"Обсудить прогресс и следующие шаги.",url:null,onboardingPlanId:plan.id};
    (data.events??=[]).push(event);item.status="local";item.date=date;item.eventId=event.id;plan.history.push({text:"Назначена встреча: "+item.title,actor,date:now});
  }
  function setStep(data,actor,planId,stepId,done,now){
    const plan=visiblePlans(data,actor).find(p=>p.id===planId),step=plan?.steps.find(s=>s.id===stepId);
    if(!plan||plan.status!=="active"||!step)throw Error("План недоступен или уже завершён.");
    if(actor!==step.who&&actor!==plan.manager&&!can(data,actor,plan.scope,"onboarding"))throw Error("Этот этап может изменить его исполнитель или руководитель.");
    const task=(data.tasks||[]).find(t=>t.id===step.taskId);if(!task)throw Error("Поручение не найдено.");
    task.done=!!done;plan.history.push({text:(done?"Завершён этап: ":"Возвращён в работу: ")+step.title,actor,date:now});
  }
  function completeTask(data,actor,taskId,done,now){
    const task=(data.tasks||[]).find(t=>t.id===taskId&&t.who===actor),plan=(data.onboardingPlans||[]).find(p=>p.id===task?.onboardingPlanId);
    if(!plan||plan.status!=="active")throw Error("План адаптации завершён или отменён.");
    const step=plan.steps.find(s=>s.taskId===task.id);
    if(step)setStep(data,actor,plan.id,step.id,done,now);else task.done=!!done;
  }
  function decideAutomation(data,actor,planId,automationId,decision,now){
    const plan=(data.onboardingPlans||[]).find(p=>p.id===planId),item=plan?.automations.find(a=>a.id===automationId);
    if(!plan||plan.status!=="active"||!item||item.status!=="approval"||item.approver!==actor||!["queued","rejected"].includes(decision))throw Error("Нет доступного согласования.");
    item.status=decision;item.decidedAt=now;plan.history.push({text:(decision==="queued"?"Согласовано: ":"Отклонено: ")+item.title,actor,date:now});
  }
  function confirmManual(data,actor,planId,automationId,note,now){
    const plan=(data.onboardingPlans||[]).find(p=>p.id===planId),item=plan?.automations.find(a=>a.id===automationId);
    if(!plan||plan.status!=="active"||!item||item.status!=="queued"||item.approver!==actor||!String(note).trim())throw Error("Подтверждение доступно согласующему после фактического выполнения. Добавьте комментарий.");
    item.status="manual";item.note=String(note).trim();item.decidedAt=now;plan.history.push({text:"Выполнение подтверждено вручную: "+item.title+" · "+item.note,actor,date:now});
  }
  function finish(data,actor,planId,decision,note,now){
    const plan=(data.onboardingPlans||[]).find(p=>p.id===planId);
    if(!plan||plan.status!=="active"||(actor!==plan.manager&&!can(data,actor,plan.scope,"onboarding")))throw Error("Завершить план может руководитель или HR.");
    if(!["completed","cancelled"].includes(decision)||!String(note).trim())throw Error("Добавьте итоговый комментарий.");
    if(decision==="completed"&&planProgress(data,plan).done!==plan.steps.length)throw Error("Сначала завершите все этапы адаптации.");
    if(decision==="completed"&&plan.automations.some(a=>["approval","queued","conflict"].includes(a.status)))throw Error("Остались неподтверждённые доступы или встречи. Завершение доступно после обработки интеграцией.");
    plan.status=decision;plan.decisionNote=String(note).trim();plan.decidedAt=now;plan.history.push({text:(decision==="completed"?"Адаптация завершена: ":"План отменён: ")+plan.decisionNote,actor,date:now});
    for(const t of data.tasks||[])if(t.onboardingPlanId===plan.id&&!t.done){t.done=true;t.onboardingCancelled=decision==="cancelled";}
    if(decision==="cancelled"){
      for(const a of plan.automations)if(["approval","queued","conflict"].includes(a.status))a.status="cancelled";
      const localStamp=new Date(now).toLocaleString("sv-SE",{timeZone:"Europe/Moscow",hour12:false}).slice(0,16).replace(" ","T");
      const removed=new Set((data.events||[]).filter(e=>e.onboardingPlanId===plan.id&&e.date+"T"+e.start>=localStamp).map(e=>e.id));
      data.events=(data.events||[]).filter(e=>!removed.has(e.id));
      for(const a of plan.automations)if(removed.has(a.eventId)){a.status="cancelled";a.eventId=null;}
    }
  }
  return {scopes,roles,metrics,defaults,assignments,grants,access,can,within,availableScopes,period,report,setRoles,visiblePlans,planProgress,createPlan,setStep,completeTask,decideAutomation,confirmManual,schedule,finish,dateOK,shift};
})();
