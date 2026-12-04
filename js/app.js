window.App=(()=>{
  const routes={
    dashboard:{title:'Dashboard',render:()=>Dashboard.render()},
    styles:{title:'Style Management',render:()=>SheetTable.render('styles')},
    requests:{title:'Imported File',render:()=>SheetTable.render('requests')},
    'sample-requests':{title:'Sample Request Management',render:()=>SampleRequests.render()},
    monitoring:{title:'Sample Room Monitoring',render:()=>SampleRoomMonitoring.render()},
    notifications:{title:'Notifications',render:()=>Notifications.render(),permission:'notifications'},
    files:{title:'Files',render:()=>FilesView.render()},
    activity:{title:'Recent Activity',render:()=>FilesView.renderRecentActivity()},
    import:{title:'Import workbook',render:()=>ImportWizard.render(),permission:'editor'},
    users:{title:'Users',render:()=>UserManagement.render(),permission:'admin'}
  };
  let route='dashboard';
  let searchTimer;
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[char]));
  function renderSearchSuggestions(matches,query){
    const input=document.getElementById('globalSearch');
    const suggestions=document.getElementById('searchSuggestions');
    if(!query||document.activeElement!==input){
      suggestions.hidden=true;
      suggestions.innerHTML='';
      input.setAttribute('aria-expanded','false');
      return;
    }
    if(!AppState.data.sheets.length){
      suggestions.innerHTML='<div class="search-suggestions-empty">Import a workbook to search its data.</div>';
    }else if(!matches.length){
      suggestions.innerHTML='<div class="search-suggestions-empty">No matching records.</div>';
    }else{
      suggestions.innerHTML=matches.slice(0,8).map(({sheet,row,cells},index)=>
        `<button type="button" class="search-suggestion" role="option" aria-selected="false" data-search-suggestion="${index}"><span class="search-suggestion-title">${esc(sheet.name)} · Row ${row.sourceRow}</span><span class="search-suggestion-detail">${cells.slice(0,2).map(({header,value})=>`${esc(header)}: ${esc(value)}`).join(' · ')}</span></button>`
      ).join('');
      suggestions.querySelectorAll('[data-search-suggestion]').forEach(button=>button.onclick=()=>{
        const match=matches[Number(button.dataset.searchSuggestion)];
        input.blur();
        suggestions.hidden=true;
        input.setAttribute('aria-expanded','false');
        navigate('requests');
        SheetTable.selectSheet('requests',match.sheetIndex);
      });
    }
    suggestions.hidden=false;
    input.setAttribute('aria-expanded','true');
  }
  function navigate(next){
    if(!routes[next])return;
    const role=AppState.currentUser?.role;
    const departmentRole=AppState.isDepartmentRole(role);
    if(departmentRole&&!['monitoring','notifications'].includes(next))next='monitoring';
    route=next;
    if(next==='users'&&window.location.hash!=='#users')window.history.replaceState(null,'',`${window.location.pathname}${window.location.search}#users`);
    else if(next!=='users'&&window.location.hash==='#users')window.history.replaceState(null,'',`${window.location.pathname}${window.location.search}`);
    document.querySelectorAll('.nav-item').forEach(button=>button.classList.toggle('active',button.dataset.route===next));
    document.getElementById('breadcrumbs').textContent=`AOI Materials  /  ${routes[next].title}`;
    const permission=routes[next].permission;
    if(permission==='admin'&&role!=='admin'){
      document.getElementById('app').innerHTML='<section class="card access-denied" role="alert"><h1>Access denied</h1><p>Only Admin users can manage accounts.</p></section>';
    }else if(permission==='notifications'&&role!=='admin'&&!departmentRole){
      document.getElementById('app').innerHTML='<section class="card access-denied" role="alert"><h1>Access denied</h1><p>Admin or department permissions are required to view notifications.</p></section>';
    }else if(permission==='editor'&&!AppState.canEdit(role)){
      document.getElementById('app').innerHTML='<section class="card access-denied" role="alert"><h1>Access denied</h1><p>Editor permissions are required for this action.</p></section>';
    }else routes[next].render();
    updateCreateButton();
    renderGlobalSearch();
    window.scrollTo(0,0);
  }
  function syncRoleChrome(){
    const user=AppState.currentUser;
    const admin=user?.role==='admin';
    const editor=AppState.canEdit(user?.role);
    const departmentRole=AppState.isDepartmentRole(user?.role);
    document.querySelectorAll('#navList .nav-item').forEach(button=>{
      button.hidden=button.dataset.route==='notifications'
        ? !(admin||departmentRole)
        : button.dataset.route==='users'
          ? !admin
          : departmentRole&&button.dataset.route!=='monitoring';
    });
    document.querySelectorAll('#navList .nav-divider').forEach(divider=>{divider.hidden=departmentRole});
    document.querySelector('.search-wrap').hidden=departmentRole;
    document.getElementById('profileName').textContent=user?.fullName||'Signed out';
    document.getElementById('profileRole').textContent=user?AppState.roleName(user.role):'';
    document.querySelector('.profile-avatar').textContent=user?.fullName?.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase()||'?';
    document.getElementById('createRecord').hidden=!editor||route==='sample-requests'||route==='monitoring';
    document.getElementById('createRecord').disabled=!editor||!AppState.data.sheets.some(sheet=>sheet.columnCount>0);
    document.getElementById('topImport').hidden=!editor;
    document.getElementById('saveWorkbook').hidden=!editor||!AppState.dirty;
    document.getElementById('discardWorkbook').hidden=!editor||!AppState.dirty;
    updateNotificationBadge();
  }
  async function updateNotificationBadge(){
    const button=document.getElementById('notificationsNav');
    const badge=document.getElementById('notificationsBadge');
    const user=AppState.currentUser;
    if(!user||(user.role!=='admin'&&!AppState.isDepartmentRole(user.role))){
      badge.hidden=true;
      button.setAttribute('aria-label','Notifications');
      button.dataset.tooltip='Notifications';
      return;
    }
    try{
      const count=await AppState.getUnreadNotificationCount();
      if(AppState.currentUser?.id!==user.id)return;
      badge.textContent=count>99?'99+':String(count);
      badge.hidden=count===0;
      button.setAttribute('aria-label',count?`Notifications, ${count} unread`:'Notifications');
      button.dataset.tooltip=count?`Notifications (${count} unread)`:'Notifications';
    }catch(error){if(AppState.currentUser?.id===user.id)toast(`Could not refresh notification count: ${error.message}`,'error')}
  }
  function updateCreateButton(){
    const create=document.getElementById('createRecord');
    const editor=AppState.canEdit();
    create.hidden=!editor||route==='sample-requests'||route==='monitoring';
    create.disabled=!editor||!AppState.data.sheets.some(sheet=>sheet.columnCount>0);
    document.getElementById('topImport').hidden=!editor;
    document.getElementById('saveWorkbook').hidden=!editor||!AppState.dirty;
    document.getElementById('discardWorkbook').hidden=!editor||!AppState.dirty;
  }
  async function updateAppChrome(){
    updateCreateButton();
  }
  function chooseUnsavedAction(){
    const dialog=document.getElementById('unsavedDialog');
    return new Promise(resolve=>{
      let settled=false;
      const finish=value=>{
        if(settled)return;
        settled=true;
        dialog.hidden=true;
        resolve(value);
      };
      document.getElementById('switchSave').onclick=()=>finish('save');
      document.getElementById('switchDiscard').onclick=()=>finish('discard');
      document.getElementById('switchCancel').onclick=()=>finish('cancel');
      dialog.onclick=event=>{if(event.target===dialog)finish('cancel')};
      dialog.hidden=false;
      dialog.querySelector('.settings-dialog').focus();
    });
  }
  async function switchFile(fileId,openDashboard=false){
    if(fileId===AppState.activeFileId)return true;
    try{
      if(AppState.dirty){
        const action=await chooseUnsavedAction();
        if(action==='cancel')return false;
        if(action==='save'){
          const note=window.prompt('Optional note for this version:','');
          if(note===null)return false;
          await AppState.saveActive(note);
        }else{
          await AppState.discardActive();
        }
      }
      await AppState.openFile(fileId);
      await updateAppChrome();
      if(openDashboard)navigate('dashboard');
      else refresh();
      return true;
    }catch(error){
      toast(`Could not open file: ${error.message}`,'error');
      await updateAppChrome();
      return false;
    }
  }
  function activeSheetIndex(){
    if(['styles','requests','monitoring'].includes(route))return SheetTable.currentSheetIndex(route);
    return 0;
  }
  function refresh(){
    routes[route].render();
    updateCreateButton();
    renderGlobalSearch();
    updateAppChrome();
  }
  function toast(message,type='success'){
    const element=document.createElement('div');
    element.className=`toast${type==='error'?' toast-error':''}`;
    element.textContent=message;
    document.getElementById('toastRegion').appendChild(element);
    setTimeout(()=>element.remove(),5000);
  }
  function renderGlobalSearch(){
    const query=(document.getElementById('globalSearch').value||'').trim();
    if(!query){
      renderSearchSuggestions([],query);
      return;
    }
    const foldedQuery=query.toLocaleLowerCase();
    const matches=[];
    AppState.data.sheets.forEach((sheet,sheetIndex)=>{
      AppState.searchRows(sheet,query).forEach(row=>{
        const cells=row.values.reduce((found,value,column)=>{
          const raw=String(value??'').toLocaleLowerCase();
          const display=AppState.displayCell(sheet,row.index,column);
          if(raw.includes(foldedQuery)||display.toLocaleLowerCase().includes(foldedQuery)){
            found.push({header:sheet.headers[column]||`Column ${column+1}`,value:display});
          }
          return found;
        },[]);
        matches.push({sheet,sheetIndex,row,cells});
      });
    });
    renderSearchSuggestions(matches,query);
  }
  document.getElementById('navList').querySelectorAll('.nav-item').forEach(button=>button.onclick=()=>navigate(button.dataset.route));
  document.getElementById('topImport').onclick=()=>navigate('import');
  document.getElementById('createRecord').onclick=()=>Drawer.openCreate(activeSheetIndex());
  document.getElementById('saveWorkbook').onclick=async()=>{
    const note=window.prompt('Optional note for this version:','');
    if(note===null)return;
    try{
      await AppState.saveActive(note);
      toast(`Saved ${AppState.activeFile.name} as version ${AppState.activeVersion.versionNo}`);
      refresh();
    }catch(error){toast(`Could not save changes: ${error.message}`,'error')}
  };
  document.getElementById('discardWorkbook').onclick=async()=>{
    if(!window.confirm('Discard all unsaved changes to this file?'))return;
    try{
      await AppState.discardActive();
      toast('Unsaved changes discarded.');
      refresh();
    }catch(error){toast(`Could not discard changes: ${error.message}`,'error')}
  };
  const settingsModal=document.getElementById('settingsModal'),themeToggle=document.getElementById('themeToggle');
  function closeSettings(){settingsModal.hidden=true;document.getElementById('settingsButton').focus()}
  document.getElementById('settingsButton').onclick=()=>{
    themeToggle.checked=document.body.classList.contains('dark');
    document.getElementById('themeState').textContent=themeToggle.checked?'Dark theme is active':'Light theme is active';
    settingsModal.hidden=false;
    document.getElementById('closeSettings').focus();
  };
  document.getElementById('closeSettings').onclick=closeSettings;
  settingsModal.onclick=event=>{if(event.target===settingsModal)closeSettings()};
  themeToggle.onchange=()=>{
    document.body.classList.toggle('dark',themeToggle.checked);
    document.getElementById('themeState').textContent=themeToggle.checked?'Dark theme is active':'Light theme is active';
    AOIDB.get('settings','uiPreferences').then(current=>{
      const value={...(current?.value||{}),theme:themeToggle.checked?'dark':'light'};
      return AOIDB.put('settings',{key:'uiPreferences',value});
    }).catch(error=>toast(`Could not save appearance preference: ${error.message}`,'error'));
  };
  document.getElementById('globalSearch').addEventListener('input',()=>{
    clearTimeout(searchTimer);
    if(route==='dashboard')Dashboard.search();
    if(route==='styles')SheetTable.search('styles');
    if(route==='requests')SheetTable.search('requests');
    if(route==='monitoring')SampleRoomMonitoring.search();
    searchTimer=setTimeout(renderGlobalSearch,180);
  });
  document.getElementById('globalSearch').addEventListener('focus',()=>renderGlobalSearch());
  document.getElementById('globalSearch').addEventListener('blur',()=>{
    setTimeout(()=>{
      const suggestions=document.getElementById('searchSuggestions');
      if(!suggestions.contains(document.activeElement)){
        suggestions.hidden=true;
        document.getElementById('globalSearch').setAttribute('aria-expanded','false');
      }
    },100);
  });
  document.getElementById('globalSearch').addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'&&!document.getElementById('searchSuggestions').hidden){
      event.preventDefault();
      document.querySelector('#searchSuggestions [data-search-suggestion]')?.focus();
    }else if(event.key==='Escape'){
      document.getElementById('searchSuggestions').hidden=true;
      document.getElementById('globalSearch').setAttribute('aria-expanded','false');
    }
  });
  document.getElementById('searchSuggestions').addEventListener('keydown',event=>{
    const options=[...document.querySelectorAll('#searchSuggestions [data-search-suggestion]')];
    const current=options.indexOf(document.activeElement);
    if(event.key==='ArrowDown'&&current<options.length-1){
      event.preventDefault();
      options[current+1].focus();
    }else if(event.key==='ArrowUp'){
      event.preventDefault();
      if(current>0)options[current-1].focus();
      else document.getElementById('globalSearch').focus();
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!settingsModal.hidden)closeSettings();
    if(event.key==='Escape'&&!document.getElementById('unsavedDialog').hidden){
      document.getElementById('unsavedDialog').hidden=true;
    }
    if(event.key==='/'&&document.activeElement?.tagName!=='INPUT'){event.preventDefault();document.getElementById('globalSearch').focus()}
  });
  window.addEventListener('appstate:change',()=>{
    syncRoleChrome();
    updateAppChrome().catch(error=>toast(`Could not refresh file status: ${error.message}`,'error'));
    if(route==='files')FilesView.render();
    if(route==='activity')FilesView.renderRecentActivity();
  });
  window.addEventListener('notifications:changed',()=>{
    updateNotificationBadge();
    if(route==='notifications')Notifications.render();
  });
  window.addEventListener('focus',updateNotificationBadge);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)updateNotificationBadge();
  });
  window.addEventListener('hashchange',()=>{
    if(window.location.hash==='#users'&&route!=='users')navigate('users');
    else if(route==='users'&&window.location.hash!=='#users')navigate('dashboard');
  });
  window.addEventListener('storage-warning',event=>{
    const warning=document.getElementById('storageWarning');
    warning.hidden=false;
    if(event.detail?.message)warning.textContent=`Browser storage failed. Changes are kept in memory only: ${event.detail.message}`;
  });
  AppState.ready.then(async()=>{
    const preferences=await AOIDB.get('settings','uiPreferences');
    const dark=preferences?.value?.theme==='dark';
    document.body.classList.toggle('dark',dark);
    themeToggle.checked=dark;
    document.getElementById('themeState').textContent=dark?'Dark theme is active':'Light theme is active';
    syncRoleChrome();
    if(window.location.hash==='#users')navigate('users');
    else navigate('dashboard');
  }).catch(error=>{
    document.getElementById('app').innerHTML=`<section class="card storage-error"><strong>Workbook storage is unavailable</strong><p>${esc(error.message)}</p><p>Check browser storage permissions, then refresh the page.</p></section>`;
  });
  return {navigate,toast,refresh,switchFile,openFile:fileId=>switchFile(fileId,true),updateAppChrome,syncRoleChrome};
})();
