"use strict";

(() => {
  const endpoint="/api/v1/integrations/telegram";
  const panel=document.createElement("dialog");
  panel.id="telegramSettings";panel.setAttribute("aria-labelledby","telegramTitle");document.body.append(panel);
  let owner=null,info=null,phase="loading",error="",link=null,confirmDisconnect=false,generation=0,timer=null,controller=null;
  const button=(act,text,attrs="")=>'<button type="button" data-telegram="'+act+'" '+attrs+'>'+text+'</button>';
  function stop(){clearTimeout(timer);timer=null;controller?.abort();controller=null;}
  function validSession(){return owner===state.active&&panel.open;}
  function identityMatches(data){return String(data.employeeId)===String(owner);}
  async function request(path="",method="GET",data){
    const activeController=new AbortController();controller=activeController;const timeout=setTimeout(()=>activeController.abort(),8000);
    try {
      const response=await fetch(endpoint+path,{method,credentials:"same-origin",cache:"no-store",headers:{"Accept":"application/json",...(["localhost","127.0.0.1"].includes(location.hostname)?{"X-DNFX-Demo-Profile":String(owner)}:{}),...(method!=="GET"?{"Content-Type":"application/json","X-Requested-With":"DNFX-Portal"}:{})},...(data?{body:JSON.stringify(data)}:{}),signal:activeController.signal});
      if(response.status===404||response.status===503)return {available:false};
      if(response.status===401)throw new Error("Для подключения Telegram войдите в корпоративный аккаунт.");
      if(!response.ok){let message="Не удалось подтвердить действие. Попробуйте ещё раз.";try{message=(await response.json()).error||message;}catch{}throw new Error(message);}
      return await response.json();
    } finally {clearTimeout(timeout);if(controller===activeController)controller=null;}
  }
  function safeLink(data){
    try {const u=new URL(data.connectUrl);return u.protocol==="https:"&&u.hostname==="t.me"&&u.pathname==="/"+info.botUsername&&/^[-_a-zA-Z0-9]{1,64}$/.test(u.searchParams.get("start")||"")?u.href:null;}catch{return null;}
  }
  function body(){
    if(phase==="loading")return '<div class="tg-wait" role="status">Проверяем подключение…</div>';
    if(phase==="unavailable")return '<div class="tg-state"><span class="tg-status">Ожидает запуска</span><h3>Скоро будем на связи</h3><p>Бот компании ещё не настроен. Когда он появится, вы сможете подключить свой Telegram здесь.</p></div><div class="tg-steps"><h4>Как будет работать подключение</h4><ol><li><b>Откройте DNFX BOT</b><span>Перейдите по персональной ссылке из своего профиля.</span></li><li><b>Нажмите «Запустить»</b><span>Бот предложит связать Telegram с вашим аккаунтом.</span></li><li><b>Подтвердите аккаунт здесь</b><span>Проверьте, что это ваш Telegram, и завершите привязку.</span></li></ol></div><div class="tg-actions"><button class="primary" disabled>Подключить Telegram</button>'+button("refresh","Проверить доступность")+'</div>';
    if(phase==="error")return '<div class="tg-state"><h3>Не удалось проверить подключение</h3><p>'+esc(error)+'</p></div><div class="tg-actions">'+button("refresh","Попробовать ещё раз",'class="primary"')+'</div>';
    if(info?.connected){
      const a=info.account;
      return '<div class="tg-state"><span class="tg-status tg-connected">Telegram подключён</span><h3>'+esc(a.displayName||a.username||"Ваш Telegram")+'</h3><p>'+(a.username?"@"+esc(a.username):"Аккаунт без публичного ника")+'</p></div><div class="tg-connected-note">Этот Telegram связан с профилем <b>'+esc(people[owner][0])+'</b>. Отключение остановит доставку уведомлений на этот аккаунт.</div>'+(confirmDisconnect?'<div class="tg-confirm"><p>Отключить Telegram от вашего профиля?</p><div class="tg-actions">'+button("disconnect-confirm","Да, отключить",'class="primary"')+button("disconnect-cancel","Отмена")+'</div></div>':'<div class="tg-actions">'+button("disconnect","Отключить Telegram")+'</div>');
    }
    if(info?.pending?.candidate){
      const a=info.pending.candidate;
      return '<div class="tg-state"><span class="tg-status">Нужно подтверждение</span><h3>Это ваш Telegram?</h3><p>'+esc(a.displayName||"Telegram-аккаунт")+(a.username?" · @"+esc(a.username):"")+'</p></div><p class="tg-note">Подтвердите привязку к профилю <b>'+esc(people[owner][0])+'</b> только если это ваш аккаунт.</p><div class="tg-actions">'+button("confirm","Да, подключить мой аккаунт",'class="primary"')+button("cancel","Это не я")+'</div>';
    }
    if(link){return '<div class="tg-state"><span class="tg-status">Ожидаем запуска бота</span><h3>Продолжите в Telegram</h3><p>Откройте @'+esc(info.botUsername)+' и нажмите «Запустить». Затем вернитесь сюда, чтобы подтвердить свой аккаунт.</p></div><a class="primary tg-open" href="'+esc(link.url)+'" target="_blank" rel="noopener noreferrer">Открыть DNFX BOT ↗</a><p class="tg-note" role="status">Ссылка действует до '+new Date(link.expiresAt).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})+'. Проверяем подтверждение автоматически.</p><div class="tg-actions">'+button("refresh","Я запустил бота — проверить")+button("cancel","Отменить подключение")+'</div>';}
    return '<div class="tg-state"><span class="tg-status">Не подключён</span><h3>Рабочие уведомления в Telegram</h3><p>Свяжите свой аккаунт с @'+esc(info.botUsername)+', чтобы получать уведомления от DNFX BOT.</p></div><p class="tg-note">Одного ника в профиле недостаточно. Нужно один раз запустить бота и подтвердить свой аккаунт.</p><div class="tg-actions">'+button("connect","Подключить Telegram",'class="primary"')+'</div>';
  }
  function paint(){
    panel.innerHTML='<div class="tg-heading"><span class="tg-icon" aria-hidden="true">➤</span><div><h2 id="telegramTitle">Подключение Telegram</h2><p>'+esc(people[owner][0])+' · '+esc(people[owner][1])+'</p></div>'+button("close","×",'class="round" aria-label="Закрыть подключение Telegram"')+'</div><div class="tg-content">'+(info?.mode==="local-demo"?'<p class="tg-local">Локальный тест · привязка действует для выбранного демо-профиля в этом браузере.</p>':'')+body()+(error&&phase!=="error"?'<p role="alert" class="tg-error">'+esc(error)+'</p>':"")+'</div>';
  }
  function schedule(){
    clearTimeout(timer);
    if(validSession()&&(link||info?.pending))timer=setTimeout(()=>refresh(true),3000);
  }
  async function refresh(silent=false){
    stop();const current=++generation;
    if(!silent){phase="loading";error="";paint();}
    try {
      const data=await request();if(current!==generation||!validSession())return;
      if(data.available===false){phase="unavailable";info=null;link=null;}
      else{
        if(!identityMatches(data))throw new Error("Корпоративный аккаунт не совпадает с выбранным профилем. Войдите под своей учётной записью.");
        if(data.connected&&(!data.account||!data.account.telegramUserId))throw new Error("Сервер не подтвердил Telegram-аккаунт. Повторите проверку.");
        if(!data.connected&&!/^[a-zA-Z0-9_]{5,32}$/.test(data.botUsername||""))throw new Error("Бот компании ещё не готов к подключению.");
        info=data;phase="ready";error="";
        if(info.connected)link=null;
        if(link&&Date.parse(link.expiresAt)<=Date.now()){link=null;error="Срок действия ссылки истёк. Создайте новую ссылку подключения.";}
      }
      paint();schedule();
    }catch(e){if(current!==generation||!validSession())return;error=e.message||"Проверьте соединение и попробуйте ещё раз.";if(!silent)phase="error";paint();}
  }
  async function mutate(action){
    stop();const current=++generation;error="";
    panel.querySelectorAll('button:not([data-telegram="close"])').forEach(b=>b.disabled=true);
    try{
      if(action==="connect"){
        const data=await request("/link","POST",{});if(current!==generation||!validSession())return;
        if(data.available===false){phase="unavailable";info=null;paint();return;}
        const url=safeLink(data);
        if(!url||!data.sessionId||!Number.isFinite(Date.parse(data.expiresAt))||Date.parse(data.expiresAt)<=Date.now())throw new Error("Не удалось получить ссылку подключения. Повторите попытку.");
        link={url,sessionId:data.sessionId,expiresAt:data.expiresAt};paint();schedule();return;
      }
      const id=info?.pending?.sessionId||link?.sessionId;
      if(action==="confirm"&&!id)throw new Error("Запрос подключения устарел. Повторите проверку.");
      const response=await request(action==="disconnect-confirm"?"":action==="confirm"?"/link/confirm":"/link",action==="confirm"?"POST":"DELETE",action==="disconnect-confirm"?{}:{sessionId:id});
      if(current!==generation||!validSession())return;
      if(response.available===false)throw new Error("Подключение временно недоступно. Повторите проверку.");
      link=null;confirmDisconnect=false;await refresh();
    }catch(e){if(current!==generation||!validSession())return;error=e.message||"Не удалось выполнить действие.";paint();}
  }
  document.addEventListener("click",event=>{
    if(!event.target.closest("[data-telegram-open]"))return;
    owner=state.active;info=null;link=null;error="";confirmDisconnect=false;phase="loading";
    const settings=$("settingsPanel");if(settings.matches(":popover-open"))settings.hidePopover();
    paint();panel.showModal();refresh();
  });
  panel.addEventListener("click",event=>{
    const b=event.target.closest("[data-telegram]");if(!b)return;
    switch(b.dataset.telegram){
      case "close":panel.close();break;
      case "refresh":refresh();break;
      case "connect":case "confirm":case "cancel":case "disconnect-confirm":mutate(b.dataset.telegram);break;
      case "disconnect":confirmDisconnect=true;paint();break;
      case "disconnect-cancel":confirmDisconnect=false;paint();break;
    }
  });
  panel.addEventListener("close",()=>{generation++;stop();link=null;info=null;});
  document.addEventListener("portal-render",()=>{if(panel.open&&owner!==state.active)panel.close();});
})();
