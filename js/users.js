window.UserManagement=(()=>{
  const app=()=>document.getElementById('app');
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[char]));
  const roles={admin:'Admin',marker:'Marker',cutting:'Cutting',embellishment:'Embellishment',sewing:'Sewing',washing:'Washing',cft:'CFT',editor:'Editor (legacy)',viewer:'Viewer (legacy)'};
  const assignableRoles=['admin','marker','cutting','embellishment','sewing','washing','cft'];
  const state={users:[],query:'',role:'all',status:'all',sort:'fullName',direction:1,page:1,pageSize:10,selected:new Set(),highlighted:null,dialogTrigger:null};
  const roleOptions=(currentRole=null,includeLegacy=false)=>Object.entries(roles)
    .filter(([value])=>assignableRoles.includes(value)||includeLegacy||value===currentRole)
    .map(([value,label])=>`<option value="${value}">${esc(label)}</option>`).join('');
  const dateText=value=>value?new Date(value).toLocaleDateString(undefined,{day:'2-digit',month:'short',year:'numeric'}):'—';
  const dateTime=value=>value?new Date(value).toLocaleString():'Never';
  const initials=name=>String(name||'?').trim().split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toLocaleUpperCase();
  const safeColor=color=>/^hsl\(\d{1,3} 55% 45%\)$/.test(color||'')?color:'#526170';
  const currentUserId=()=>AppState.currentUser?.id;

  function accessDenied(){
    app().innerHTML='<section class="card access-denied" role="alert"><h1>Access denied</h1><p>Only Admin users can manage accounts.</p></section>';
  }
  async function render(){
    if(AppState.currentUser?.role!=='admin'){accessDenied();return}
    app().innerHTML='<section class="users-skeleton" aria-label="Loading users"><div></div><div></div><div></div><div></div></section>';
    try{
      state.users=await AppState.listUsers();
      state.selected.clear();
      renderPage();
    }catch(error){
      app().innerHTML=`<section class="card storage-error"><strong>Could not load users</strong><p>${esc(error.message)}</p></section>`;
    }
  }
  function visibleUsers(){
    const query=state.query.toLocaleLowerCase();
    return state.users.filter(user=>
      (!query||`${user.fullName} ${user.username} ${user.email}`.toLocaleLowerCase().includes(query))&&
      (state.role==='all'||user.role===state.role)&&
      (state.status==='all'||user.status===state.status)
    ).sort((a,b)=>{
      const left=a[state.sort]||'',right=b[state.sort]||'';
      const compare=['lastLoginAt','createdAt','updatedAt'].includes(state.sort)
        ?(Date.parse(left)||0)-(Date.parse(right)||0)
        :String(left).localeCompare(String(right),undefined,{sensitivity:'base'});
      return compare*state.direction;
    });
  }
  function renderPage(){
    if(AppState.currentUser?.role!=='admin'){accessDenied();return}
    const total=state.users.length;
    const active=state.users.filter(user=>user.status==='Active').length;
    const inactive=state.users.filter(user=>user.status==='Inactive').length;
    const countRole=role=>state.users.filter(user=>user.role===role).length;
    const users=visibleUsers(),pageCount=Math.max(1,Math.ceil(users.length/state.pageSize));
    state.page=Math.min(Math.max(1,state.page),pageCount);
    const start=(state.page-1)*state.pageSize;
    const pageUsers=users.slice(start,start+state.pageSize);
    const allSelected=pageUsers.length>0&&pageUsers.every(user=>state.selected.has(user.id));
    app().innerHTML=`<header class="page-heading users-page-heading"><div><p class="eyebrow">ACCOUNT ADMINISTRATION</p><h1>User Management</h1><p class="page-subtitle">Create and manage workspace accounts, roles, and access.</p></div><button id="createUserButton" class="primary-btn">＋ Create user</button></header>
      <div class="user-kpi-grid" aria-label="User summary">
        ${kpi('Total users',total)}${kpi('Active',active)}${kpi('Inactive',inactive)}${kpi('Admins',countRole('admin'))}${kpi('Marker',countRole('marker'))}${kpi('Cutting',countRole('cutting'))}${kpi('Embellishment',countRole('embellishment'))}${kpi('Sewing',countRole('sewing'))}${kpi('Washing',countRole('washing'))}${kpi('CFT',countRole('cft'))}
      </div>
      <section class="card users-panel" aria-labelledby="usersTableHeading">
        <div class="users-toolbar"><div><h2 id="usersTableHeading">Users</h2><p>${users.length} matching ${users.length===1?'account':'accounts'}</p></div>
          <div class="users-filters"><label><span class="sr-only">Search users</span><input id="usersSearch" class="filter-input" type="search" placeholder="Search name, username, email" value="${esc(state.query)}"></label>
            <label><span class="sr-only">Filter by role</span><select id="usersRoleFilter" class="select"><option value="all">All roles</option>${roleOptions(null,true)}</select></label>
            <label><span class="sr-only">Filter by status</span><select id="usersStatusFilter" class="select"><option value="all">All statuses</option><option>Active</option><option>Inactive</option><option>Locked</option></select></label>
          </div></div>
        <div class="users-bulkbar"><label class="users-select-page"><input id="selectUsersPage" type="checkbox" ${allSelected?'checked':''} aria-label="Select all users on this page"> Select page</label>
          <div><button type="button" class="select" data-bulk-action="activate" ${state.selected.size?'':'disabled'}>Bulk activate</button><button type="button" class="select" data-bulk-action="deactivate" ${state.selected.size?'':'disabled'}>Bulk deactivate</button><button type="button" class="select" data-bulk-action="delete" ${state.selected.size?'':'disabled'}>Bulk delete</button></div>
        </div>
        <div class="users-table-scroll" role="region" aria-label="User accounts" tabindex="0">
          ${pageUsers.length?`<table class="data-table users-table"><thead><tr><th><span class="sr-only">Select</span></th>${sortableHeader('fullName','Full name')}${sortableHeader('username','Username')}${sortableHeader('email','Email')}${sortableHeader('role','Role')}${sortableHeader('department','Department')}${sortableHeader('status','Status')}${sortableHeader('lastLoginAt','Last login')}${sortableHeader('createdAt','Created date')}<th><span class="sr-only">Actions</span></th></tr></thead><tbody>${pageUsers.map(renderUserRow).join('')}</tbody></table>`:renderEmpty(users.length===0&&state.users.length===0)}
        </div>
        <div class="users-pagination"><span>${users.length?`Showing ${start+1}–${Math.min(start+state.pageSize,users.length)} of ${users.length}`:'Showing 0 users'}</span><div><label for="usersPageSize">Rows</label><select id="usersPageSize" class="select"><option>10</option><option>25</option><option>50</option></select><button id="usersPrevious" class="select" type="button" ${state.page<=1?'disabled':''}>Previous</button><span>Page ${state.page} of ${pageCount}</span><button id="usersNext" class="select" type="button" ${state.page>=pageCount?'disabled':''}>Next</button></div></div>
      </section>
      ${renderPermissions()}`;
    document.getElementById('usersRoleFilter').value=state.role;
    document.getElementById('usersStatusFilter').value=state.status;
    document.getElementById('usersPageSize').value=String(state.pageSize);
    bindPage();
  }
  function kpi(label,value){return `<article class="card user-kpi"><span>${esc(label)}</span><strong>${value}</strong></article>`}
  function sortableHeader(key,label){
    const arrow=state.sort===key?(state.direction===1?' ↑':' ↓'):'';
    return `<th aria-sort="${state.sort===key?(state.direction===1?'ascending':'descending'):'none'}"><button type="button" data-sort="${key}" aria-label="Sort by ${esc(label)}">${esc(label)}${arrow}</button></th>`;
  }
  function renderUserRow(user){
    const isCurrent=user.id===currentUserId();
    return `<tr data-user-row="${esc(user.id)}" class="${state.highlighted===user.id?'user-row-highlight':''}">
      <td><input type="checkbox" data-user-select="${esc(user.id)}" aria-label="Select ${esc(user.fullName)}" ${state.selected.has(user.id)?'checked':''} ${isCurrent?'disabled':''}></td>
      <td><div class="user-name-cell"><span class="user-avatar" style="--user-avatar-color:${esc(safeColor(user.avatarColor))}">${esc(initials(user.fullName))}</span><strong>${esc(user.fullName)}</strong>${isCurrent?'<span class="user-you-tag">You</span>':''}</div></td>
      <td>${esc(user.username)}</td><td>${esc(user.email)}</td><td><span class="user-role-chip role-${esc(user.role)}">${esc(roles[user.role])}</span></td>
      <td>${esc(user.department||'—')}</td><td><span class="user-status-chip status-${esc(user.status.toLowerCase())}">${esc(user.status)}</span></td>
      <td>${esc(dateTime(user.lastLoginAt))}</td><td>${esc(dateText(user.createdAt))}</td>
      <td><details class="user-kebab"><summary aria-label="Actions for ${esc(user.fullName)}">•••</summary><div class="user-kebab-menu">
        <button type="button" data-user-action="edit" data-id="${esc(user.id)}">Edit</button><button type="button" data-user-action="reset" data-id="${esc(user.id)}">Reset password</button>
        <button type="button" data-user-action="status" data-id="${esc(user.id)}">${user.status==='Active'?'Deactivate':'Activate'}</button><button type="button" data-user-action="role" data-id="${esc(user.id)}">Change role</button><button type="button" data-user-action="delete" data-id="${esc(user.id)}">Delete</button>
      </div></details></td></tr>`;
  }
  function renderEmpty(noAccounts){
    return `<div class="users-empty"><span aria-hidden="true">♙</span><strong>${noAccounts?'No user accounts yet':'No users match these filters'}</strong><p>${noAccounts?'Create an account to give a teammate access.':'Try another search or filter.'}</p>${noAccounts?'<button type="button" class="primary-btn" id="emptyCreateUser">Create user</button>':''}</div>`;
  }
  function renderPermissions(){
    const processRoles=[['marker','Marker'],['cutting','Cutting'],['embellishment','Embellishment'],['sewing','Sewing'],['washing','Washing'],['cft','CFT']];
    const allRoles=['admin',...processRoles.map(([role])=>role)];
    const rows=[
      ['View Sample Room Monitoring',allRoles],
      ['Import and update workbooks',['admin','cft']],
      ['Edit other workbook rows and save versions',['admin','cft']],
      ['Edit RCV',['admin','marker']],
      ['Edit DATE and PIC Cutting',['admin','cutting']],
      ['Edit SEND PANEL, RCV PANEL, and SECONDARY PROCESS',['admin','embellishment']],
      ['Edit LINE, NAME OPERATORS, START, and FINISH',['admin','sewing']],
      ['Edit WASHING IN and WASHING OUT',['admin','washing']],
      ['Export Sample Room Monitoring CSV',['admin','cft']],
      ['Delete files, restore versions, and manage accounts',['admin']]
    ];
    const mark=allowed=>allowed?'<span class="permission-yes" aria-label="Allowed">✓</span>':'<span class="permission-no" aria-label="Not allowed">—</span>';
    return `<section class="card users-permissions"><div><h2>Permissions reference</h2><p>Department accounts can access only their Sample Room Monitoring dashboard and edit their assigned fields. Admin creates and manages accounts; CFT retains Editor-level access.</p></div><div class="users-table-scroll"><table class="data-table permission-table"><thead><tr><th>Capability</th><th>Admin</th>${processRoles.map(([,role])=>`<th>${role}</th>`).join('')}</tr></thead><tbody>${rows.map(([label,allowedRoles])=>`<tr><th scope="row">${esc(label)}</th>${allRoles.map(role=>`<td>${mark(allowedRoles.includes(role))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  }
  function bindPage(){
    document.getElementById('createUserButton').onclick=()=>openUserForm('create');
    document.getElementById('emptyCreateUser')?.addEventListener('click',()=>openUserForm('create'));
    document.getElementById('usersSearch').oninput=event=>{state.query=event.target.value;state.page=1;renderPage()};
    document.getElementById('usersRoleFilter').onchange=event=>{state.role=event.target.value;state.page=1;renderPage()};
    document.getElementById('usersStatusFilter').onchange=event=>{state.status=event.target.value;state.page=1;renderPage()};
    document.getElementById('usersPageSize').onchange=event=>{state.pageSize=Number(event.target.value);state.page=1;renderPage()};
    document.getElementById('usersPrevious').onclick=()=>{state.page--;renderPage()};
    document.getElementById('usersNext').onclick=()=>{state.page++;renderPage()};
    document.querySelectorAll('[data-sort]').forEach(button=>button.onclick=()=>{
      const key=button.dataset.sort;
      state.direction=state.sort===key?-state.direction:1;
      state.sort=key;renderPage();
    });
    document.getElementById('selectUsersPage').onchange=event=>{
      const users=visibleUsers().slice((state.page-1)*state.pageSize,state.page*state.pageSize);
      users.forEach(user=>{if(user.id!==currentUserId()){if(event.target.checked)state.selected.add(user.id);else state.selected.delete(user.id)}});
      renderPage();
    };
    document.querySelectorAll('[data-user-select]').forEach(input=>input.onchange=()=>{
      if(input.checked)state.selected.add(input.dataset.userSelect);else state.selected.delete(input.dataset.userSelect);
      renderPage();
    });
    document.querySelectorAll('[data-bulk-action]').forEach(button=>button.onclick=()=>runBulkAction(button.dataset.bulkAction));
    document.querySelectorAll('[data-user-row]').forEach(row=>row.addEventListener('click',event=>{
      if(event.target.closest('button,input,summary,select,a'))return;
      openUserDrawer(row.dataset.userRow);
    }));
    document.querySelectorAll('.user-kebab').forEach(details=>details.addEventListener('toggle',()=>{
      if(!details.open)return;
      const summary=details.querySelector('summary');
      const menu=details.querySelector('.user-kebab-menu');
      const anchor=summary.getBoundingClientRect();
      const menuWidth=menu.offsetWidth;
      const menuHeight=menu.offsetHeight;
      const left=Math.max(8,Math.min(window.innerWidth-menuWidth-8,anchor.right-menuWidth));
      const top=anchor.bottom+menuHeight<=window.innerHeight-8?anchor.bottom:Math.max(8,anchor.top-menuHeight);
      menu.style.left=`${left}px`;
      menu.style.top=`${top}px`;
    }));
    document.querySelectorAll('[data-user-action]').forEach(button=>button.onclick=event=>{
      event.stopPropagation();
      button.closest('details').open=false;
      runUserAction(button.dataset.userAction,button.dataset.id);
    });
  }
  async function reload(){
    state.users=await AppState.listUsers();
    renderPage();
  }
  async function runUserAction(action,id){
    const user=state.users.find(item=>item.id===id);
    if(!user)return;
    try{
      if(action==='edit')openUserForm('edit',user);
      else if(action==='reset')openResetPassword(user);
      else if(action==='status'){
        const next=user.status==='Active'?'Inactive':'Active';
        await AppState.setUserStatus(id,next);
        App.toast(`User ${next==='Active'?'activated':'deactivated'}.`);
        await reload();
      }else if(action==='role')openRoleForm(user);
      else if(action==='delete')await deleteUser(user);
    }catch(error){App.toast(error.message,'error')}
  }
  async function runBulkAction(action){
    const ids=[...state.selected];
    if(!ids.length)return;
    const labels={activate:'activate',deactivate:'deactivate',delete:'permanently delete'};
    if(!window.confirm(`Are you sure you want to ${labels[action]} ${ids.length} selected account${ids.length===1?'':'s'}?`))return;
    try{
      const count=await AppState.bulkUserAction(ids,action);
      state.selected.clear();
      App.toast(`${count} user account${count===1?'':'s'} updated.`);
      await reload();
    }catch(error){App.toast(error.message,'error')}
  }
  async function deleteUser(user){
    const typed=window.prompt(`Permanently delete ${user.fullName}. Type the username "${user.username}" to confirm:`);
    if(typed===null)return;
    if(typed!==user.username){App.toast('The username did not match. User was not deleted.','error');return}
    await AppState.removeUser(user.id);
    closeDrawer();
    App.toast('User deleted. Existing audit history is retained.');
    await reload();
  }
  function openDialog(markup,trigger=document.activeElement){
    closeDialog(false);
    state.dialogTrigger=trigger;
    document.body.insertAdjacentHTML('beforeend',markup);
    const backdrop=document.getElementById('userDialogBackdrop');
    const dialog=backdrop.querySelector('[role="dialog"]');
    const close=()=>closeDialog(true);
    backdrop.addEventListener('click',event=>{if(event.target===backdrop)close()});
    dialog.querySelectorAll('[data-dialog-close]').forEach(button=>button.addEventListener('click',close));
    dialog.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();close();return}
      if(event.key==='Tab'){
        const focusable=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')].filter(item=>!item.hidden);
        if(!focusable.length)return;
        if(event.shiftKey&&document.activeElement===focusable[0]){event.preventDefault();focusable[focusable.length-1].focus()}
        else if(!event.shiftKey&&document.activeElement===focusable[focusable.length-1]){event.preventDefault();focusable[0].focus()}
      }
    });
    dialog.querySelector('input,button,select')?.focus();
    return {backdrop,dialog,close};
  }
  function closeDialog(restoreFocus=true){
    document.getElementById('userDialogBackdrop')?.remove();
    const trigger=state.dialogTrigger;
    state.dialogTrigger=null;
    if(restoreFocus&&trigger?.isConnected)trigger.focus();
  }
  function getPicNames(){
    const names=new Set();
    AppState.data.sheets.forEach(sheet=>{
      if(!String(sheet.name||'').toLocaleLowerCase().includes('csi'))return;
      const column=sheet.headers.findIndex(header=>String(header||'').trim().toLocaleLowerCase()==='user');
      if(column<0)return;
      AppState.rowsFor(sheet).forEach(row=>{
        const value=String(row.values[column]??'').trim();
        if(value)names.add(value);
      });
    });
    return [...names].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
  }
  function openUserForm(mode,user=null){
    if(AppState.currentUser?.role!=='admin'){accessDenied();return}
    const editing=mode==='edit';
    const picNames=getPicNames();
    const dialog=openDialog(`<div id="userDialogBackdrop" class="settings-backdrop user-dialog-backdrop"><section class="settings-dialog user-form-dialog" role="dialog" aria-modal="true" aria-labelledby="userFormTitle" tabindex="-1">
      <header class="settings-header"><div><p class="eyebrow">ACCOUNT ADMINISTRATION</p><h2 id="userFormTitle">${editing?'Edit user':'Create user'}</h2></div><button class="icon-btn" type="button" data-dialog-close aria-label="Close dialog">×</button></header>
      <form id="userForm" novalidate><div class="user-form-grid">
        <label class="user-form-field"><span>Full name <b>*</b></span><input class="filter-input" id="userFullName" name="fullName" required value="${esc(user?.fullName||'')}"><small data-error="fullName"></small></label>
        <label class="user-form-field"><span>Username <b>*</b></span><input class="filter-input" id="userUsername" name="username" required ${editing?'readonly':''} value="${esc(user?.username||'')}"><small data-error="username"></small></label>
        <label class="user-form-field"><span>Email <b>*</b></span><input class="filter-input" id="userEmail" name="email" type="email" required value="${esc(user?.email||'')}"><small data-error="email"></small></label>
        <label class="user-form-field"><span>Role <b>*</b></span><select class="select" id="userRole" name="role" required>${roleOptions(user?.role)}</select><small id="userRoleDescription" class="user-field-help"></small><small data-error="role"></small></label>
        <label class="user-form-field"><span>Department</span><input class="filter-input" id="userDepartment" name="department" value="${esc(user?.department||'')}"><small data-error="department"></small></label>
        <label class="user-form-field"><span>PIC name</span><select class="select" id="userPicName" name="picName"><option value="">Not linked</option>${picNames.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('')}</select><small class="user-field-help">Links this account to a PIC in the CSI “User” column.</small></label>
        ${editing?'':`<label class="user-form-field user-form-wide"><span>Password <b>*</b></span><div class="password-input-row"><input class="filter-input" id="userPassword" name="password" type="password" autocomplete="new-password" required><button class="select" id="generateUserPassword" type="button">Generate secure password</button><button class="icon-btn" id="toggleUserPassword" type="button" aria-label="Show password" aria-pressed="false">◉</button></div><div class="password-guidance"><div class="password-strength"><span id="userPasswordStrength"></span></div><ul id="userPasswordChecklist"></ul></div><small data-error="password"></small></label>
          <label class="user-form-field user-form-wide"><span>Confirm password <b>*</b></span><input class="filter-input" id="userPasswordConfirm" name="confirmPassword" type="password" autocomplete="new-password" required><small data-error="confirmPassword"></small></label>
          <label class="user-checkbox user-form-wide"><input id="userMustChange" type="checkbox" checked> Require password change at first login</label>`}
      </div><p class="mock-security-note">Front-end mock only, NOT real security. Passwords are hashed locally with Web Crypto and are never saved as plain text.</p>
      <div class="user-dialog-actions"><button type="button" class="select" data-dialog-close>Cancel</button><button id="userFormSubmit" type="submit" class="primary-btn" disabled>${editing?'Save changes':'Create user'}</button></div></form></section></div>`);
    const form=dialog.dialog.querySelector('#userForm');
    form.dataset.userId=user?.id||'';
    const role=dialog.dialog.querySelector('#userRole');
    role.value=user?.role||'marker';
    const processDescription='Can import, edit, save, and update workbooks; cannot delete files or restore versions.';
    const roleDescriptions={
      admin:'Full workspace access, including user and file management.',
      marker:'Can use the Marker Dashboard and edit only RCV. Admin creates and manages this account.',
      cutting:'Can use the Cutting Dashboard and edit only DATE and PIC Cutting. Admin creates and manages this account.',
      embellishment:'Can use the Embellishment Dashboard and edit only SEND PANEL, RCV PANEL, and SECONDARY PROCESS. Admin creates and manages this account.',
      sewing:'Can use the Sewing Dashboard and edit only LINE, NAME OPERATORS, START, and FINISH. Admin creates and manages this account.',
      washing:'Can use the Washing Dashboard and edit only WASHING IN and WASHING OUT. Admin creates and manages this account.',
      cft:processDescription,editor:'Legacy role: Editor-level access.',viewer:'Legacy role: view-only access.'
    };
    const updateRoleDescription=()=>{dialog.dialog.querySelector('#userRoleDescription').textContent=roleDescriptions[role.value]};
    role.addEventListener('change',updateRoleDescription);
    updateRoleDescription();
    const pic=dialog.dialog.querySelector('#userPicName');
    pic.value=user?.picName||'';
    const username=dialog.dialog.querySelector('#userUsername');
    const fullName=dialog.dialog.querySelector('#userFullName');
    if(!editing){
      username.dataset.manual='false';
      username.addEventListener('input',()=>{username.dataset.manual='true';validateUserForm(form,editing)});
      fullName.addEventListener('input',()=>{
        if(username.dataset.manual!=='true')username.value=suggestUsername(fullName.value);
        validateUserForm(form,editing);
      });
      form.querySelector('#userPassword').addEventListener('input',()=>validateUserForm(form,editing));
      form.querySelector('#userPasswordConfirm').addEventListener('input',()=>validateUserForm(form,editing));
      form.querySelector('#generateUserPassword').onclick=()=>{
        const password=generatePassword();
        form.querySelector('#userPassword').value=password;
        form.querySelector('#userPasswordConfirm').value=password;
        validateUserForm(form,editing);
      };
      form.querySelector('#toggleUserPassword').onclick=event=>{
        const input=form.querySelector('#userPassword'),show=input.type==='password';
        input.type=show?'text':'password';
        event.currentTarget.setAttribute('aria-pressed',String(show));
        event.currentTarget.setAttribute('aria-label',show?'Hide password':'Show password');
      };
    }
    form.querySelectorAll('input:not([type="checkbox"]),select').forEach(input=>{
      input.addEventListener('input',()=>{input.dataset.touched='true';validateUserForm(form,editing)});
      input.addEventListener('change',()=>{input.dataset.touched='true';validateUserForm(form,editing)});
      input.addEventListener('blur',()=>{input.dataset.touched='true';validateUserForm(form,editing)});
    });
    form.onsubmit=async event=>{
      event.preventDefault();
      const errors=validateUserForm(form,editing,true);
      const firstInvalid=form.querySelector('[aria-invalid="true"]');
      if(errors||firstInvalid){firstInvalid?.focus();return}
      const submit=form.querySelector('#userFormSubmit');
      submit.disabled=true;
      submit.textContent=editing?'Saving…':'Creating…';
      const fields={
        fullName:fullName.value,username:username.value,email:form.querySelector('#userEmail').value,
        role:role.value,department:form.querySelector('#userDepartment').value,picName:pic.value
      };
      try{
        if(editing){
          await AppState.updateUser(user.id,fields);
          dialog.close();
          App.toast('User details saved.');
          await reload();
        }else{
          const password=form.querySelector('#userPassword').value;
          const created=await AppState.createUser({...fields,password,mustChangePassword:form.querySelector('#userMustChange').checked});
          dialog.close();
          state.highlighted=created.id;
          App.toast('User created.');
          await reload();
          showCredentials(created.username,password);
          window.setTimeout(()=>{if(state.highlighted===created.id){state.highlighted=null;renderPage()}},5000);
        }
      }catch(error){
        submit.disabled=false;
        submit.textContent=editing?'Save changes':'Create user';
        const duplicateField=error.message.toLocaleLowerCase().includes('username')?'username':error.message.toLocaleLowerCase().includes('email')?'email':null;
        if(duplicateField){
          setFieldError(form,duplicateField,error.message);
          form.querySelector(`[name="${duplicateField}"]`).focus();
        }else App.toast(error.message,'error');
      }
    };
    validateUserForm(form,editing);
  }
  function suggestUsername(name){
    return String(name||'').trim().toLocaleLowerCase().replace(/\s+/g,'.').replace(/[^a-z0-9._]/g,'').slice(0,20);
  }
  function passwordChecks(value){
    return [
      ['At least 8 characters',value.length>=8],
      ['Uppercase letter',/[A-Z]/.test(value)],
      ['Lowercase letter',/[a-z]/.test(value)],
      ['Number',/\d/.test(value)],
      ['Symbol',/[^A-Za-z0-9]/.test(value)]
    ];
  }
  function validPassword(value){return passwordChecks(value).every(([,valid])=>valid)}
  function generatePassword(){
    const upper='ABCDEFGHJKLMNPQRSTUVWXYZ',lower='abcdefghijkmnopqrstuvwxyz',digits='23456789',symbols='!@#$%&*?-_';
    const sets=[upper,lower,digits,symbols],all=sets.join('');
    const bytes=window.crypto.getRandomValues(new Uint8Array(16));
    const chars=sets.map((set,index)=>set[bytes[index]%set.length]);
    bytes.slice(4).forEach(byte=>chars.push(all[byte%all.length]));
    for(let i=chars.length-1;i>0;i--){const j=window.crypto.getRandomValues(new Uint8Array(1))[0]%(i+1);[chars[i],chars[j]]=[chars[j],chars[i]]}
    return chars.join('');
  }
  function setFieldError(form,name,message){
    const field=form.querySelector(`[name="${name}"]`);
    const output=form.querySelector(`[data-error="${name}"]`);
    if(output)output.textContent=message||'';
    if(field)field.setAttribute('aria-invalid',message?'true':'false');
  }
  function validateUserForm(form,editing,showAll=false){
    const values=Object.fromEntries(new FormData(form).entries());
    const errors={};
    const required=name=>{if(!String(values[name]||'').trim())errors[name]=`${name==='fullName'?'Full name':name[0].toUpperCase()+name.slice(1)} is required.`};
    required('fullName');required('username');required('email');required('role');
    if(values.username&&!/^[a-z0-9._]{3,20}$/.test(values.username.toLocaleLowerCase()))errors.username='Use 3-20 lowercase letters, numbers, dot, or underscore.';
    if(values.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))errors.email='Enter a valid email address.';
    if(!editing){
      const password=String(values.password||''),confirm=form.querySelector('#userPasswordConfirm').value;
      if(!validPassword(password))errors.password='Include 8+ characters, uppercase, lowercase, a number, and a symbol.';
      if(!confirm)errors.confirmPassword='Confirm the password.';
      else if(password!==confirm)errors.confirmPassword='Passwords do not match.';
      const duplicateUsername=state.users.some(user=>user.username===String(values.username||'').toLocaleLowerCase());
      const duplicateEmail=state.users.some(user=>user.email.toLocaleLowerCase()===String(values.email||'').toLocaleLowerCase());
      if(duplicateUsername)errors.username='That username is already in use.';
      if(duplicateEmail)errors.email='That email is already in use.';
      const checks=passwordChecks(password);
      form.querySelector('#userPasswordStrength').style.width=`${checks.filter(([,valid])=>valid).length*20}%`;
      form.querySelector('#userPasswordChecklist').innerHTML=checks.map(([label,valid])=>`<li class="${valid?'is-valid':''}">${valid?'✓':'○'} ${esc(label)}</li>`).join('');
    }else{
      if(state.users.some(item=>item.id!==form.dataset.userId&&item.email.toLocaleLowerCase()===String(values.email||'').toLocaleLowerCase()))errors.email='That email is already in use.';
    }
    Object.keys(errors).forEach(name=>{
      const field=form.querySelector(`[name="${name}"]`);
      if(showAll||field?.dataset.touched==='true')setFieldError(form,name,errors[name]);
    });
    ['fullName','username','email','role','password','confirmPassword'].forEach(name=>{
      const field=form.querySelector(`[name="${name}"]`);
      if(!errors[name]&&(showAll||field?.dataset.touched==='true'))setFieldError(form,name,'');
    });
    if(showAll)form.querySelectorAll('input:not([type="checkbox"]),select').forEach(field=>field.setAttribute('aria-invalid',errors[field.name]?'true':'false'));
    const valid=Object.keys(errors).length===0;
    form.querySelector('#userFormSubmit').disabled=!valid;
    return !valid;
  }
  function showCredentials(username,password){
    document.getElementById('oneTimeCredentials')?.remove();
    const panel=document.createElement('section');
    panel.id='oneTimeCredentials';
    panel.className='card one-time-credentials';
    panel.setAttribute('role','status');
    panel.innerHTML=`<div><strong>Copy credentials now</strong><p>This password is shown once and will not be available again.</p></div><dl><div><dt>Username</dt><dd></dd></div><div><dt>Password</dt><dd></dd></div></dl><button type="button" class="select" id="copyCredentials">Copy credentials</button><button type="button" class="icon-btn" id="closeCredentials" aria-label="Close credentials">×</button>`;
    panel.querySelectorAll('dd')[0].textContent=username;
    panel.querySelectorAll('dd')[1].textContent=password;
    app().prepend(panel);
    panel.querySelector('#copyCredentials').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(`Username: ${username}\nPassword: ${password}`);
        App.toast('Credentials copied.');
      }catch(error){
        App.toast('Clipboard access is unavailable here. Select and copy the credentials manually.','error');
      }
    };
    panel.querySelector('#closeCredentials').onclick=()=>panel.remove();
  }
  function openResetPassword(user){
    const dialog=openDialog(`<div id="userDialogBackdrop" class="settings-backdrop user-dialog-backdrop"><section class="settings-dialog user-form-dialog" role="dialog" aria-modal="true" aria-labelledby="resetPasswordTitle" tabindex="-1"><header class="settings-header"><div><p class="eyebrow">ACCOUNT ADMINISTRATION</p><h2 id="resetPasswordTitle">Reset password</h2></div><button class="icon-btn" type="button" data-dialog-close aria-label="Close dialog">×</button></header><form id="resetPasswordForm" novalidate><p>Set a new password for <strong>${esc(user.fullName)}</strong>. They will be asked to change it at their next sign-in.</p><label class="user-form-field user-form-wide"><span>New password</span><div class="password-input-row"><input class="filter-input" id="resetPasswordInput" type="password" autocomplete="new-password"><button class="select" id="generateResetPassword" type="button">Generate secure password</button><button class="icon-btn" id="toggleResetPassword" type="button" aria-label="Show password">◉</button></div><div class="password-guidance"><div class="password-strength"><span id="resetPasswordStrength"></span></div><ul id="resetPasswordChecklist"></ul></div><small id="resetPasswordError"></small></label><div class="user-dialog-actions"><button type="button" class="select" data-dialog-close>Cancel</button><button id="resetPasswordSave" type="submit" class="primary-btn" disabled>Reset password</button></div></form></section></div>`);
    const form=dialog.dialog.querySelector('#resetPasswordForm');
    const input=form.querySelector('#resetPasswordInput');
    const update=()=>{
      const checks=passwordChecks(input.value);
      form.querySelector('#resetPasswordStrength').style.width=`${checks.filter(([,valid])=>valid).length*20}%`;
      form.querySelector('#resetPasswordChecklist').innerHTML=checks.map(([label,valid])=>`<li class="${valid?'is-valid':''}">${valid?'✓':'○'} ${esc(label)}</li>`).join('');
      form.querySelector('#resetPasswordSave').disabled=!validPassword(input.value);
    };
    input.oninput=update;
    form.querySelector('#generateResetPassword').onclick=()=>{input.value=generatePassword();update()};
    form.querySelector('#toggleResetPassword').onclick=event=>{input.type=input.type==='password'?'text':'password';event.currentTarget.setAttribute('aria-label',input.type==='password'?'Show password':'Hide password')};
    form.onsubmit=async event=>{
      event.preventDefault();
      if(!validPassword(input.value)){form.querySelector('#resetPasswordError').textContent='Password does not meet the requirements.';return}
      const password=input.value,button=form.querySelector('#resetPasswordSave');
      button.disabled=true;
      try{
        await AppState.resetUserPassword(user.id,password);
        dialog.close();
        App.toast('Password reset. The user must change it at first sign-in.');
        await reload();
        showCredentials(user.username,password);
      }catch(error){button.disabled=false;form.querySelector('#resetPasswordError').textContent=error.message}
    };
  }
  function openRoleForm(user){
    const processDescription='Import, edit, save, and update workbooks; cannot delete files or restore versions.';
    const dialog=openDialog(`<div id="userDialogBackdrop" class="settings-backdrop user-dialog-backdrop"><section class="settings-dialog user-form-dialog" role="dialog" aria-modal="true" aria-labelledby="changeRoleTitle" tabindex="-1"><header class="settings-header"><div><p class="eyebrow">ACCOUNT ADMINISTRATION</p><h2 id="changeRoleTitle">Change role</h2></div><button class="icon-btn" type="button" data-dialog-close aria-label="Close dialog">×</button></header><form id="roleForm"><p>Change access for <strong>${esc(user.fullName)}</strong>.</p><label class="user-form-field"><span>Role</span><select id="changeRoleSelect" class="select">${roleOptions(user.role)}</select></label><div class="user-role-descriptions"><p><strong>Admin:</strong> Full access, including user and file management.</p><p><strong>Marker:</strong> View Sample Room Monitoring and edit only the RCV field.</p><p><strong>Cutting, Embellishment, Sewing, CFT:</strong> ${processDescription}</p></div><div class="user-dialog-actions"><button type="button" class="select" data-dialog-close>Cancel</button><button type="submit" class="primary-btn">Save role</button></div></form></section></div>`);
    const form=dialog.dialog.querySelector('#roleForm');
    form.querySelector('#changeRoleSelect').value=user.role;
    form.onsubmit=async event=>{
      event.preventDefault();
      try{
        await AppState.changeUserRole(user.id,form.querySelector('#changeRoleSelect').value);
        dialog.close();App.toast('User role updated.');await reload();
      }catch(error){App.toast(error.message,'error')}
    };
  }
  async function openUserDrawer(userId){
    const user=state.users.find(item=>item.id===userId);
    if(!user||AppState.currentUser?.role!=='admin')return;
    const drawer=document.getElementById('drawer');
    drawer.innerHTML='<div class="files-loading" role="status">Loading user activity…</div>';
    drawer.classList.add('open');drawer.setAttribute('aria-hidden','false');document.getElementById('drawerBackdrop').classList.add('open');
    try{
      const activity=await AppState.getRecentUserActivity(userId);
      if(!drawer.classList.contains('open'))return;
      drawer.innerHTML=`<header class="drawer-head user-profile-drawer-head"><div><span class="user-avatar user-avatar-large" style="--user-avatar-color:${esc(safeColor(user.avatarColor))}">${esc(initials(user.fullName))}</span><div><div class="font-semibold">${esc(user.fullName)}</div><div class="text-xs text-slate-500">${esc(roles[user.role])} · ${esc(user.status)}</div></div></div><div class="drawer-head-actions"><button id="userDrawerClose" class="icon-btn" type="button" aria-label="Close user profile">×</button></div></header>
        <div class="drawer-body user-profile-body"><section><h3>Profile</h3><dl class="user-profile-list">${profileItem('Username',user.username)}${profileItem('Email',user.email)}${profileItem('Department',user.department)}${profileItem('PIC name',user.picName)}${profileItem('Created',dateTime(user.createdAt))}${profileItem('Last login',dateTime(user.lastLoginAt))}</dl></section>
          <section><h3>Recent activity</h3>${activity.length?`<ul class="user-activity-list">${activity.map(entry=>`<li><strong>${esc(entry.what||entry.action)}</strong><span>${esc(entry.details||entry.targetUserName||'')}</span><time datetime="${esc(entry.at)}">${esc(dateTime(entry.at))}</time></li>`).join('')}</ul>`:'<p class="text-slate-500">No recent account activity.</p>'}</section>
          <section class="user-profile-actions"><h3>Actions</h3><button class="select" type="button" id="drawerEditUser">Edit user</button><button class="select" type="button" id="drawerResetUser">Reset password</button><button class="select" type="button" id="drawerChangeRole">Change role</button><button class="select" type="button" id="drawerToggleStatus">${user.status==='Active'?'Deactivate':'Activate'}</button><button class="select danger-action" type="button" id="drawerDeleteUser">Delete user</button></section>
        </div>`;
      document.getElementById('userDrawerClose').onclick=closeDrawer;
      document.getElementById('drawerEditUser').onclick=()=>openUserForm('edit',user);
      document.getElementById('drawerResetUser').onclick=()=>openResetPassword(user);
      document.getElementById('drawerChangeRole').onclick=()=>openRoleForm(user);
      document.getElementById('drawerToggleStatus').onclick=()=>runUserAction('status',user.id);
      document.getElementById('drawerDeleteUser').onclick=()=>deleteUser(user);
    }catch(error){
      drawer.innerHTML=`<div class="drawer-head"><strong>Could not load user</strong><button class="icon-btn" id="userDrawerClose" aria-label="Close">×</button></div><div class="drawer-body">${esc(error.message)}</div>`;
      document.getElementById('userDrawerClose').onclick=closeDrawer;
    }
  }
  function profileItem(label,value){return `<div><dt>${esc(label)}</dt><dd>${esc(value||'—')}</dd></div>`}
  function closeDrawer(){
    document.getElementById('drawer').classList.remove('open');
    document.getElementById('drawer').setAttribute('aria-hidden','true');
    document.getElementById('drawerBackdrop').classList.remove('open');
  }
  function openProfile(){
    const user=AppState.currentUser;
    if(!user)return;
    const dialog=openDialog(`<div id="userDialogBackdrop" class="settings-backdrop user-dialog-backdrop"><section class="settings-dialog user-form-dialog" role="dialog" aria-modal="true" aria-labelledby="myProfileTitle" tabindex="-1"><header class="settings-header"><div><p class="eyebrow">ACCOUNT</p><h2 id="myProfileTitle">My profile</h2></div><button class="icon-btn" type="button" data-dialog-close aria-label="Close profile">×</button></header><form id="profileForm" novalidate><div class="user-form-grid"><label class="user-form-field"><span>Full name</span><input class="filter-input" name="fullName" value="${esc(user.fullName)}"></label><label class="user-form-field"><span>Username</span><input class="filter-input" value="${esc(user.username)}" readonly></label><label class="user-form-field user-form-wide"><span>Email</span><input class="filter-input" name="email" type="email" value="${esc(user.email)}"><small data-error="email"></small></label><label class="user-form-field user-form-wide"><span>New password (optional)</span><input class="filter-input" id="profilePassword" type="password" autocomplete="new-password"><div class="password-guidance"><div class="password-strength"><span id="profilePasswordStrength"></span></div><ul id="profilePasswordChecklist"></ul></div><small id="profilePasswordError"></small></label><label class="user-form-field user-form-wide"><span>Confirm new password</span><input class="filter-input" id="profilePasswordConfirm" type="password" autocomplete="new-password"><small id="profileConfirmError"></small></label></div><p class="mock-security-note">Front-end mock only, NOT real security.</p><div class="user-dialog-actions"><button type="button" class="select" data-dialog-close>Cancel</button><button id="profileSave" type="submit" class="primary-btn">Save profile</button></div></form></section></div>`);
    const form=dialog.dialog.querySelector('#profileForm');
    const password=form.querySelector('#profilePassword'),confirm=form.querySelector('#profilePasswordConfirm');
    const updatePasswordState=()=>{
      const checks=passwordChecks(password.value);
      form.querySelector('#profilePasswordStrength').style.width=`${checks.filter(([,valid])=>valid).length*20}%`;
      form.querySelector('#profilePasswordChecklist').innerHTML=checks.map(([label,valid])=>`<li class="${valid?'is-valid':''}">${valid?'✓':'○'} ${esc(label)}</li>`).join('');
      form.querySelector('#profilePasswordError').textContent=password.value&&!validPassword(password.value)?'Password must meet all listed requirements.':'';
      form.querySelector('#profileConfirmError').textContent=password.value&&password.value!==confirm.value?'Passwords do not match.':'';
      form.querySelector('#profileSave').disabled=Boolean(password.value)&&(!validPassword(password.value)||password.value!==confirm.value);
    };
    password.oninput=updatePasswordState;confirm.oninput=updatePasswordState;
    form.onsubmit=async event=>{
      event.preventDefault();
      const name=form.querySelector('[name="fullName"]').value.trim();
      const email=form.querySelector('[name="email"]').value.trim();
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
        App.toast('Enter a full name and valid email address.','error');return;
      }
      if(password.value&&(!validPassword(password.value)||password.value!==confirm.value)){
        updatePasswordState();(validPassword(password.value)?confirm:password).focus();return;
      }
      const button=form.querySelector('#profileSave');button.disabled=true;
      try{
        await AppState.updateOwnProfile({fullName:name,email});
        if(password.value)await AppState.changeOwnPassword(user.id,password.value);
        dialog.close();App.toast('Profile updated.');
      }catch(error){button.disabled=false;App.toast(error.message,'error')}
    };
  }
  return {render,openProfile};
})();
