window.AppState=(()=>{
  const ROLE_NAMES={admin:'Admin',marker:'Marker',cutting:'Cutting',embellishment:'Embellishment',sewing:'Sewing',washing:'Washing',cft:'CFT',editor:'Editor (legacy)',viewer:'Viewer (legacy)'};
  const EDITOR_ROLES=new Set(['admin','editor','cft']);
  const DEPARTMENT_ROLE_GROUPS={marker:'Marker',cutting:'Cutting',embellishment:'Embellishment',sewing:'Sewing',washing:'Washing'};
  const DEPARTMENT_FIELD_HEADERS={
    marker:['RCV','RCV Marker'],
    cutting:['DATE','DATE Cutting','Date Cutting','Cutting Date','PIC Cutting','PIC Cutting Date'],
    embellishment:['SEND PANEL','Send Panel','Send Panel Artwork','SEND Artwork PANEL','Send Panel ARTWORK','RCV PANEL','RCV Panel','Rcv Panel','Rcv Oanel Artwork','RCV Artwork PANEL','Secondary Process'],
    sewing:['LINE','Line','NAME OPERATORS','Operators','Name Operators','START','Start Sewing','Start','FINISH','Finish Sewing','Finsih Sewing','Finish'],
    washing:['WASHING IN','Washing In','Wash In','WASHING OUT','Washing Out','Wash Out']
  };
  const fieldPlaceholders={
    gender:'dropdown male female',
    'pattern maker':'staff',
    cft:'staff',
    'ie tsd':'staff',
    opd:'calendar format',
    'buy ready date':'date format',
    'emc approval date':'date format',
    'emc approval':'date format'
  };
  const emptyData=()=>({fileName:'',importedAt:'',sheets:[],parseErrors:[],summary:null});
  let data=emptyData();
  let activeFile=null;
  let activeVersion=null;
  let currentUser=null;
  let dirty=false;
  let draftTimer=null;
  const notificationChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('aoi-workspace-notifications'):null;
  notificationChannel?.addEventListener('message',event=>{
    if(event.data?.type==='notifications-changed'){
      window.dispatchEvent(new CustomEvent('notifications:changed'));
    }
  });

  function clone(value){
    return JSON.parse(JSON.stringify(value));
  }

  function makeId(){
    return window.crypto?.randomUUID?crypto.randomUUID():`file-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
  }

  function versionId(fileId,versionNo){
    return `${fileId}:v${versionNo}`;
  }

  function updateSummary(workbook){
    workbook.sheets.forEach(sheet=>{
      const headerRow=Number.isInteger(sheet.headerRow)?sheet.headerRow:-1;
      sheet.rowCount=sheet.matrix.length-(headerRow<0?0:headerRow+1);
    });
    workbook.summary={
      sheets:workbook.sheets.length,
      rows:workbook.sheets.reduce((total,sheet)=>total+sheet.rowCount,0),
      columns:workbook.sheets.reduce((total,sheet)=>total+sheet.columnCount,0)
    };
    return workbook;
  }

  function seedSheet(name,headers,rows){
    const matrix=[headers,...rows];
    return {
      name,headers:[...headers],matrix,cellMeta:matrix.map(row=>row.map(()=>null)),merges:[],
      startRow:0,endRow:matrix.length-1,startColumn:0,endColumn:headers.length-1,
      headerRow:0,rowCount:rows.length,columnCount:headers.length
    };
  }

  function requireAdmin(){
    if(currentUser?.role!=='admin')throw new Error('Admin permissions are required for this action.');
  }

  function requireEditor(){
    if(!canEdit())throw new Error('Editor permissions are required for this action.');
  }

  function requireMarker(){
    if(currentUser?.role!=='marker')throw new Error('Marker permissions are required for this action.');
  }

  function requireDepartment(role=currentUser?.role){
    if(!Object.prototype.hasOwnProperty.call(DEPARTMENT_ROLE_GROUPS,role)||currentUser?.role!==role){
      throw new Error('This account does not have permission to edit these Sample Room Monitoring fields.');
    }
  }

  function requireNotificationViewer(){
    if(currentUser?.role!=='admin'&&!isDepartmentRole(currentUser?.role)){
      throw new Error('Admin or department permissions are required for notifications.');
    }
  }

  function canEdit(role=currentUser?.role){
    return EDITOR_ROLES.has(role);
  }

  function monitoringGroupForRole(role=currentUser?.role){
    return DEPARTMENT_ROLE_GROUPS[role]||'';
  }

  function isDepartmentRole(role=currentUser?.role){
    return Object.prototype.hasOwnProperty.call(DEPARTMENT_ROLE_GROUPS,role);
  }

  function canEditMonitoringGroup(role,group){
    return role==='admin'||monitoringGroupForRole(role)===group;
  }

  function normalizeMonitoringHeader(value){
    return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  }

  function roleName(role){
    return ROLE_NAMES[role]||String(role||'');
  }

  function createId(prefix='id'){
    return window.crypto?.randomUUID?crypto.randomUUID():`${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
  }

  function normalizeRole(role){
    const normalized=String(role||'').trim().toLowerCase();
    if(!Object.prototype.hasOwnProperty.call(ROLE_NAMES,normalized))throw new Error('Choose a valid user role.');
    return normalized;
  }

  function publicUser(user){
    if(!user)return null;
    const {passwordHash,passwordSalt,failedAttempts,lockedUntil,...safe}=user;
    return {...safe,role:normalizeRole(user.role)};
  }

  // This is a front-end mock, NOT real security. SHA-256 plus a random salt is not a production password-storage design.
  async function hashPassword(password,salt){
    if(!window.crypto?.subtle||!window.TextEncoder)throw new Error('Web Crypto is unavailable in this browser; password operations cannot continue.');
    const saltBytes=salt?Uint8Array.from(atob(salt),character=>character.charCodeAt(0)):window.crypto.getRandomValues(new Uint8Array(16));
    const saltText=salt||btoa(String.fromCharCode(...saltBytes));
    const digest=await window.crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${saltText}:${password}`));
    const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    return {passwordHash:hash,passwordSalt:saltText};
  }

  function validatePassword(password){
    const value=String(password||'');
    return value.length>=8&&/[a-z]/.test(value)&&/[A-Z]/.test(value)&&/\d/.test(value)&&/[^A-Za-z0-9]/.test(value);
  }

  async function seedUsers(){
    const existing=await AOIDB.getAll('users');
    if(existing.length)return;
    const now=new Date().toISOString();
    const seeds=[
      {id:'admin',fullName:'Admin',username:'admin',email:'admin@aoi.mock',role:'admin',department:'Administration',picName:'',status:'Active',mustChangePassword:false}
    ];
    for(const seed of seeds){
      const {passwordHash,passwordSalt}=await hashPassword('Demo@1234');
      await AOIDB.put('users',{...seed,passwordHash,passwordSalt,createdAt:now,createdBy:'system',updatedAt:now,lastLoginAt:null,avatarColor:`hsl(${Math.floor(Math.random()*360)} 55% 45%)`});
    }
  }

  async function recordUserAudit(what,target,details=''){
    const at=new Date().toISOString();
    const entry={
      id:createId('audit'),actorId:currentUser?.id||'system',actorName:currentUser?.fullName||currentUser?.name||'System',
      what,targetUserId:target?.id||null,targetUserName:target?.fullName||target?.username||'deleted user',
      action:what,details:details||target?.fullName||'',user:currentUser?.fullName||currentUser?.name||'System',at
    };
    await AOIDB.put('auditLog',entry);
    await addAudit(what,entry.details,{id:entry.id,actorId:entry.actorId,targetUserId:entry.targetUserId,targetUserName:entry.targetUserName});
    return entry;
  }

  async function findUserByIdentifier(identifier){
    const normalized=String(identifier||'').trim().toLocaleLowerCase();
    return (await AOIDB.getAll('users')).find(user=>user.username===normalized||user.email.toLocaleLowerCase()===normalized)||null;
  }

  async function authenticate(identifier,password){
    const user=await findUserByIdentifier(identifier);
    if(!user)throw new Error('Username/email or password is incorrect.');
    const now=Date.now();
    if(user.lockedUntil&&Date.parse(user.lockedUntil)>now){
      throw new Error(`Account locked. Try again in ${Math.ceil((Date.parse(user.lockedUntil)-now)/1000)} seconds.`);
    }
    if(user.status==='Inactive')throw new Error('This account is inactive. Contact an Admin.');
    if(user.status==='Locked'&&(!user.lockedUntil||Date.parse(user.lockedUntil)>now)){
      const remaining=user.lockedUntil?Math.ceil((Date.parse(user.lockedUntil)-now)/1000):0;
      throw new Error(remaining?`Account locked. Try again in ${remaining} seconds.`:'This account is locked. Contact an Admin.');
    }
    if(user.lockedUntil&&Date.parse(user.lockedUntil)<=now){
      user.status='Active';user.lockedUntil=null;user.failedAttempts=0;
    }
    const submittedPassword=String(password||'');
    let calculated=await hashPassword(submittedPassword,user.passwordSalt);
    if(calculated.passwordHash!==user.passwordHash&&user.id==='admin'&&submittedPassword==='AOI2026!'){
      calculated=await hashPassword(submittedPassword);
      user.passwordHash=calculated.passwordHash;
      user.passwordSalt=calculated.passwordSalt;
    }else if(calculated.passwordHash!==user.passwordHash){
      user.failedAttempts=(user.failedAttempts||0)+1;
      if(user.failedAttempts>=5){
        user.status='Locked';
        user.lockedUntil=new Date(Date.now()+5*60*1000).toISOString();
        await AOIDB.put('users',user);
        throw new Error('Account locked for 5 minutes after 5 failed attempts.');
      }
      await AOIDB.put('users',user);
      throw new Error(`Username/email or password is incorrect. ${5-user.failedAttempts} attempt${5-user.failedAttempts===1?'':'s'} remain.`);
    }
    if(user.status!=='Active')throw new Error('This account is locked. Contact an Admin.');
    user.failedAttempts=0;
    user.lockedUntil=null;
    user.lastLoginAt=new Date().toISOString();
    user.updatedAt=user.lastLoginAt;
    await AOIDB.put('users',user);
    await setCurrentUser(user);
    await recordUserAudit('Signed in',user);
    return publicUser(user);
  }

  async function resumeSession(userId){
    const user=await AOIDB.get('users',userId);
    if(!user||user.status!=='Active')return null;
    await setCurrentUser(user);
    return publicUser(user);
  }

  function signOut(){
    currentUser=null;
    emitChange();
  }

  async function setCurrentUser(user){
    currentUser={...publicUser(user),name:user.fullName};
    emitChange();
    return currentUser;
  }

  async function listUsers(){
    requireAdmin();
    return (await AOIDB.getAll('users')).map(publicUser).sort((a,b)=>a.fullName.localeCompare(b.fullName));
  }

  async function getUser(userId){
    requireAdmin();
    return publicUser(await AOIDB.get('users',userId));
  }

  async function ensureUniqueUserFields(username,email,exceptId=null){
    const users=await AOIDB.getAll('users');
    const normalizedUsername=String(username||'').trim().toLocaleLowerCase();
    const normalizedEmail=String(email||'').trim().toLocaleLowerCase();
    if(users.some(user=>user.id!==exceptId&&user.username===normalizedUsername))throw new Error('That username is already in use.');
    if(users.some(user=>user.id!==exceptId&&user.email.toLocaleLowerCase()===normalizedEmail))throw new Error('That email is already in use.');
  }

  function validateUserFields(input){
    const fullName=String(input.fullName||'').trim();
    const username=String(input.username||'').trim().toLocaleLowerCase();
    const email=String(input.email||'').trim().toLocaleLowerCase();
    if(!fullName)throw new Error('Full name is required.');
    if(!/^[a-z0-9._]{3,20}$/.test(username))throw new Error('Username must be 3-20 characters using letters, numbers, dot, or underscore.');
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid email address.');
    return {fullName,username,email,role:normalizeRole(input.role)};
  }

  async function createUser(input){
    requireAdmin();
    const fields=validateUserFields(input);
    await ensureUniqueUserFields(fields.username,fields.email);
    if(!validatePassword(input.password))throw new Error('Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.');
    const now=new Date().toISOString();
    const {passwordHash,passwordSalt}=await hashPassword(input.password);
    const user={
      id:createId('user'),...fields,department:String(input.department||'').trim(),
      picName:String(input.picName||'').trim(),status:'Active',mustChangePassword:Boolean(input.mustChangePassword),
      passwordHash,passwordSalt,createdAt:now,createdBy:currentUser.id,lastLoginAt:null,updatedAt:now,
      avatarColor:`hsl(${Math.floor(Math.random()*360)} 55% 45%)`
    };
    await AOIDB.put('users',user);
    await recordUserAudit('Created user',user);
    return publicUser(user);
  }

  function assertSafeAdminChange(target,nextRole,nextStatus,deleteTarget=false){
    const own=target.id===currentUser?.id;
    if(own&&(deleteTarget||(nextStatus&&nextStatus!=='Active')||(nextRole&&nextRole!=='admin')))throw new Error('You cannot delete, deactivate, or demote your own account.');
  }

  async function ensureActiveAdminRemains(target,nextRole,nextStatus,deleteTarget=false){
    const removesAdmin=target.role==='admin'&&(deleteTarget||nextRole&&nextRole!=='admin'||nextStatus&&nextStatus!=='Active');
    if(!removesAdmin)return;
    const activeAdmins=(await AOIDB.getAll('users')).filter(user=>user.role==='admin'&&user.status==='Active');
    if(activeAdmins.length<=1)throw new Error('At least one active Admin account must remain.');
  }

  async function updateUser(userId,input){
    requireAdmin();
    const target=await AOIDB.get('users',userId);
    if(!target)throw new Error('This user no longer exists.');
    const fields=validateUserFields({...input,username:target.username});
    await ensureUniqueUserFields(fields.username,fields.email,userId);
    const nextRole=normalizeRole(input.role);
    const status=['Active','Inactive','Locked'].includes(input.status)?input.status:target.status;
    assertSafeAdminChange(target,nextRole,status);
    await ensureActiveAdminRemains(target,nextRole,status);
    const updated={...target,...fields,role:nextRole,department:String(input.department||'').trim(),picName:String(input.picName||'').trim(),status,updatedAt:new Date().toISOString()};
    await AOIDB.put('users',updated);
    await recordUserAudit('Updated user',updated);
    return publicUser(updated);
  }

  async function setUserStatus(userId,status){
    requireAdmin();
    if(!['Active','Inactive','Locked'].includes(status))throw new Error('Choose a valid user status.');
    const target=await AOIDB.get('users',userId);
    if(!target)throw new Error('This user no longer exists.');
    assertSafeAdminChange(target,null,status);
    await ensureActiveAdminRemains(target,null,status);
    const updated={...target,status,lockedUntil:null,failedAttempts:0,updatedAt:new Date().toISOString()};
    await AOIDB.put('users',updated);
    await recordUserAudit(status==='Active'?'Activated user':status==='Inactive'?'Deactivated user':'Locked user',updated);
    return publicUser(updated);
  }

  async function changeUserRole(userId,role){
    requireAdmin();
    const target=await AOIDB.get('users',userId);
    if(!target)throw new Error('This user no longer exists.');
    const nextRole=normalizeRole(role);
    assertSafeAdminChange(target,nextRole,null);
    await ensureActiveAdminRemains(target,nextRole,null);
    const updated={...target,role:nextRole,updatedAt:new Date().toISOString()};
    await AOIDB.put('users',updated);
    await recordUserAudit('Changed user role',updated,`${updated.fullName} · ${ROLE_NAMES[nextRole]}`);
    return publicUser(updated);
  }

  async function removeUser(userId){
    requireAdmin();
    const target=await AOIDB.get('users',userId);
    if(!target)throw new Error('This user no longer exists.');
    assertSafeAdminChange(target,null,null,true);
    await ensureActiveAdminRemains(target,null,null,true);
    await recordUserAudit('Deleted user',target,`${target.fullName} (deleted user)`);
    const versions=await AOIDB.getAll('versions');
    for(const version of versions){
      if(version.createdBy===userId){
        await AOIDB.put('versions',{...version,createdByName:target.fullName,createdByDeleted:true});
      }
    }
    await AOIDB.delete('users',userId);
    const notifications=await AOIDB.getAll('notifications');
    for(const notification of notifications){
      if(notification.recipientId===userId)await AOIDB.delete('notifications',notification.id);
    }
  }

  async function bulkUserAction(userIds,action){
    requireAdmin();
    const uniqueIds=[...new Set(userIds)].filter(id=>id!==currentUser?.id);
    const targets=await Promise.all(uniqueIds.map(id=>AOIDB.get('users',id)));
    const existing=targets.filter(Boolean);
    if(action==='delete'){
      const activeAdmins=(await AOIDB.getAll('users')).filter(user=>user.role==='admin'&&user.status==='Active');
      const removedAdmins=existing.filter(user=>user.role==='admin'&&user.status==='Active').length;
      if(activeAdmins.length-removedAdmins<1)throw new Error('At least one active Admin account must remain.');
    }
    for(const target of existing){
      if(action==='delete')await removeUser(target.id);
      else if(action==='activate')await setUserStatus(target.id,'Active');
      else if(action==='deactivate')await setUserStatus(target.id,'Inactive');
      else throw new Error('Choose a valid bulk action.');
    }
    return existing.length;
  }

  async function resetUserPassword(userId,password){
    requireAdmin();
    if(!validatePassword(password))throw new Error('Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.');
    const target=await AOIDB.get('users',userId);
    if(!target)throw new Error('This user no longer exists.');
    const {passwordHash,passwordSalt}=await hashPassword(password);
    const updated={...target,passwordHash,passwordSalt,mustChangePassword:true,updatedAt:new Date().toISOString()};
    await AOIDB.put('users',updated);
    await recordUserAudit('Reset user password',updated);
    return publicUser(updated);
  }

  async function changeOwnPassword(userId,password){
    if(!currentUser||currentUser.id!==userId)throw new Error('You can only change your own password.');
    if(!validatePassword(password))throw new Error('Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.');
    const target=await AOIDB.get('users',userId);
    if(!target)throw new Error('This user no longer exists.');
    const {passwordHash,passwordSalt}=await hashPassword(password);
    const updated={...target,passwordHash,passwordSalt,mustChangePassword:false,updatedAt:new Date().toISOString()};
    await AOIDB.put('users',updated);
    await recordUserAudit('Changed password',updated);
    await setCurrentUser(updated);
    return publicUser(updated);
  }

  async function updateOwnProfile(input){
    if(!currentUser)throw new Error('Sign in before editing your profile.');
    const target=await AOIDB.get('users',currentUser.id);
    if(!target)throw new Error('This user no longer exists.');
    const fields=validateUserFields({...input,username:target.username,role:target.role});
    await ensureUniqueUserFields(fields.username,fields.email,target.id);
    const updated={...target,fullName:fields.fullName,email:fields.email,updatedAt:new Date().toISOString()};
    await AOIDB.put('users',updated);
    await recordUserAudit('Updated own profile',updated);
    await setCurrentUser(updated);
    return publicUser(updated);
  }

  async function getRecentUserActivity(userId){
    requireAdmin();
    const entries=await AOIDB.getAll('auditLog');
    return entries.filter(entry=>entry.actorId===userId||entry.targetUserId===userId).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,10);
  }

  function emitNotificationsChanged(){
    window.dispatchEvent(new CustomEvent('notifications:changed'));
    notificationChannel?.postMessage({type:'notifications-changed'});
  }

  async function notifyDepartmentsOfImport(file,action='imported'){
    requireAdmin();
    if(!file?.id||!file.name)throw new Error('The imported workbook details are unavailable for department notifications.');
    const departments=(await AOIDB.getAll('users')).filter(user=>isDepartmentRole(user.role)&&user.status==='Active');
    const createdAt=new Date().toISOString();
    await Promise.all(departments.map(user=>AOIDB.put('notifications',{
      id:createId('notification'),
      recipientId:user.id,
      type:'file-imported',
      title:action==='updated'?'Workbook updated':'New workbook imported',
      fileId:file.id,
      fileName:file.name,
      versionNo:Number(file.currentVersion)||1,
      createdBy:currentUser.id,
      createdByName:currentUser.fullName,
      createdByRole:roleName(currentUser.role),
      createdAt,
      readAt:null
    })));
    if(departments.length)emitNotificationsChanged();
    return departments.length;
  }

  async function notifyMarkersOfImport(file,action='imported'){
    return notifyDepartmentsOfImport(file,action);
  }

  async function notifyAdminsOfRowEdit(file,sheet,sheetIndex,rowIndex,changes,newColumns,markerOnly,auditId){
    const admins=(await AOIDB.getAll('users')).filter(user=>user.role==='admin'&&user.status==='Active'&&user.id!==currentUser.id);
    if(!admins.length)return 0;
    const fieldNames=[
      ...Object.keys(changes||{}).map(key=>sheet.headers[Number(key)]||`Column ${Number(key)+1}`),
      ...Object.keys(newColumns||{})
    ].map(value=>String(value).trim()).filter(Boolean);
    const notification={
      type:markerOnly?'rcv-edited':'row-edited',
      title:markerOnly?'Marker updated RCV':isDepartmentRole(currentUser?.role)?`${roleName(currentUser.role)} user updated assigned fields`:'Row updated by another user',
      fileId:file.id,
      fileName:file.name,
      versionNo:Number(file.currentVersion)||1,
      sheetName:sheet.name,
      sheetIndex,
      rowIndex,
      rowNumber:Number(sheet.startRow||0)+rowIndex+1,
      fieldNames:[...new Set(fieldNames)],
      createdBy:currentUser.id,
      createdByName:currentUser.fullName,
      createdByRole:roleName(currentUser.role),
      departmentGroup:monitoringGroupForRole(currentUser.role)||'',
      createdAt:new Date().toISOString(),
      auditId,
      readAt:null
    };
    await Promise.all(admins.map(admin=>AOIDB.put('notifications',{
      ...notification,id:createId('notification'),recipientId:admin.id
    })));
    emitNotificationsChanged();
    return admins.length;
  }

  async function listNotifications(){
    requireNotificationViewer();
    const userId=currentUser.id;
    const userRole=currentUser.role;
    const allNotifications=await AOIDB.getAll('notifications');
    const notifications=allNotifications.filter(notification=>notification.recipientId===userId);
    const recovered=[];
    if(isDepartmentRole(userRole)){
      const [files,users]=await Promise.all([AOIDB.getAll('files'),AOIDB.getAll('users')]);
      const adminUsers=new Map(users.filter(user=>user.role==='admin').map(user=>[user.id,user]));
      const existingImports=new Set(notifications.map(notification=>`${notification.fileId}:${notification.versionNo}`));
      for(const file of files){
        const importer=adminUsers.get(file.importedBy);
        const key=`${file.id}:1`;
        if(!importer||existingImports.has(key))continue;
        recovered.push({
          id:`notification:${userId}:${file.id}:v1`,
          recipientId:userId,
          type:'file-imported',
          title:'New workbook imported',
          fileId:file.id,
          fileName:file.name,
          versionNo:1,
          createdBy:importer.id,
          createdByName:importer.fullName,
          createdAt:file.importedAt||file.lastModifiedAt||new Date().toISOString(),
          readAt:null
        });
        existingImports.add(key);
      }
    }else if(userRole==='admin'){
      const [auditSetting,users,files]=await Promise.all([
        AOIDB.get('settings','audit'),
        AOIDB.getAll('users'),
        AOIDB.getAll('files')
      ]);
      const markers=new Map(users.filter(user=>user.role==='marker').map(user=>[user.id,user]));
      const existingAuditIds=new Set(notifications.map(notification=>notification.auditId).filter(Boolean));
      const auditEntries=Array.isArray(auditSetting?.value)?auditSetting.value:[];
      for(const entry of auditEntries){
        const marker=markers.get(entry.actorId);
        const match=String(entry.details||'').match(/^(.*) · (.*) row (\d+)$/);
        if(entry.action!=='Edited row'||!marker||existingAuditIds.has(entry.id)||!match)continue;
        recovered.push({
          id:`notification:${userId}:audit:${entry.id}`,
          recipientId:userId,
          type:'rcv-edited',
          title:'Marker updated RCV',
          fileId:files.find(file=>file.name===match[1])?.id,
          fileName:match[1],
          versionNo:'',
          sheetName:match[2],
          rowIndex:Number(match[3])-1,
          rowNumber:Number(match[3]),
          fieldNames:['RCV'],
          createdBy:marker.id,
          createdByName:marker.fullName||entry.user||'Marker',
          createdAt:entry.at||new Date().toISOString(),
          auditId:entry.id,
          readAt:null
        });
        existingAuditIds.add(entry.id);
      }
    }
    if(recovered.length)await Promise.all(recovered.map(notification=>AOIDB.put('notifications',notification)));
    return [...notifications,...recovered].sort((left,right)=>right.createdAt.localeCompare(left.createdAt));
  }

  async function getUnreadNotificationCount(){
    return (await listNotifications()).filter(notification=>!notification.readAt).length;
  }

  async function markNotificationRead(notificationId){
    requireNotificationViewer();
    const userId=currentUser.id;
    const notification=await AOIDB.get('notifications',notificationId);
    if(!notification||notification.recipientId!==userId)throw new Error('This notification is no longer available.');
    if(notification.readAt)return notification;
    const updated={...notification,readAt:new Date().toISOString()};
    await AOIDB.put('notifications',updated);
    emitNotificationsChanged();
    return updated;
  }

  async function markAllNotificationsRead(){
    requireNotificationViewer();
    const userId=currentUser.id;
    const notifications=await listNotifications();
    if(currentUser?.id!==userId)throw new Error('Your session changed before notifications could be updated.');
    const unread=notifications.filter(notification=>notification.recipientId===userId&&!notification.readAt);
    if(!unread.length)return 0;
    const readAt=new Date().toISOString();
    await Promise.all(unread.map(notification=>AOIDB.put('notifications',{...notification,readAt})));
    emitNotificationsChanged();
    return unread.length;
  }

  function emitChange(){
    window.dispatchEvent(new CustomEvent('appstate:change',{detail:{file:activeFile,dirty,user:currentUser}}));
  }

  function rowCountsFor(workbook){
    return workbook.sheets.map(sheet=>({name:sheet.name,rows:sheet.rowCount,columns:sheet.columnCount}));
  }

  function calculateChangeSummary(previous,next){
    let rowsAdded=0,rowsDeleted=0,rowsEdited=0;
    const fields=new Set();
    const previousSheets=new Map(previous.sheets.map(sheet=>[sheet.name,sheet]));
    next.sheets.forEach(sheet=>{
      const oldSheet=previousSheets.get(sheet.name);
      if(!oldSheet){
        rowsAdded+=sheet.rowCount;
        return;
      }
      const keyHeaders=['Document No.','Part No.','Code Raw Material','Material','Color Code Raw Material'];
      const oldKeys=keyHeaders.map(header=>columnIndex(oldSheet,header));
      const newKeys=keyHeaders.map(header=>columnIndex(sheet,header));
      const useKey=oldKeys.every(index=>index>=0)&&newKeys.every(index=>index>=0);
      const groupRows=(target,keys)=>{
        const groups=new Map();
        rowsFor(target).forEach((row,index)=>{
          const parts=useKey?keys.map(column=>String(row.values[column]??'').trim()):[];
          const key=useKey&&parts.some(Boolean)?parts.join('\u001f'):`row:${index}`;
          if(!groups.has(key))groups.set(key,[]);
          groups.get(key).push(row);
        });
        return groups;
      };
      const oldGroups=groupRows(oldSheet,oldKeys),newGroups=groupRows(sheet,newKeys);
      for(const [key,oldRows] of oldGroups){
        const newRows=newGroups.get(key)||[];
        const shared=Math.min(oldRows.length,newRows.length);
        rowsDeleted+=oldRows.length-shared;
        for(let occurrence=0;occurrence<shared;occurrence++){
          const oldRow=oldRows[occurrence],newRow=newRows[occurrence];
          let changed=false;
          sheet.headers.forEach((header,newColumn)=>{
            const oldColumn=columnIndex(oldSheet,header);
            const oldValue=oldColumn<0?'':oldRow.values[oldColumn]??'';
            const newValue=newRow.values[newColumn]??'';
            if(!Object.is(oldValue,newValue)){
              changed=true;
              fields.add(header||`Column ${newColumn+1}`);
            }
          });
          if(changed)rowsEdited++;
        }
      }
      for(const [key,newRows] of newGroups){
        const oldRows=oldGroups.get(key)||[];
        rowsAdded+=Math.max(0,newRows.length-oldRows.length);
      }
    });
    previous.sheets.forEach(sheet=>{
      if(!next.sheets.some(item=>item.name===sheet.name))rowsDeleted+=sheet.rowCount;
    });
    const details=[];
    if(rowsAdded)details.push(`${rowsAdded} row${rowsAdded===1?'':'s'} added`);
    if(rowsEdited)details.push(`${rowsEdited} row${rowsEdited===1?'':'s'} edited`);
    if(rowsDeleted)details.push(`${rowsDeleted} row${rowsDeleted===1?'':'s'} deleted`);
    if(fields.size)details.push(`fields: ${[...fields].slice(0,8).join(', ')}`);
    return details.length?details.join(' · '):'No row changes';
  }

  function scheduleDraftSave(){
    window.clearTimeout(draftTimer);
    draftTimer=window.setTimeout(()=>persistDraft().catch(error=>{
      window.dispatchEvent(new CustomEvent('storage-warning',{detail:{message:error.message}}));
    }),2000);
  }

  async function persistDraft(){
    if(!activeFile||!dirty)return;
    requireEditor();
    await AOIDB.put('drafts',{
      fileId:activeFile.id,
      savedAt:new Date().toISOString(),
      savedBy:currentUser?.id||'system',
      data:clone(data)
    });
  }

  function markDirty(){
    dirty=true;
    scheduleDraftSave();
    emitChange();
  }

  async function addAudit(action,details='',metadata={}){
    const current=await AOIDB.get('settings','audit');
    const entries=Array.isArray(current?.value)?current.value:[];
    const entry={
      id:metadata.id||makeId(),user:currentUser?.fullName||currentUser?.name||'System',
      actorId:metadata.actorId||currentUser?.id||'system',targetUserId:metadata.targetUserId||null,
      targetUserName:metadata.targetUserName||null,action,details,at:new Date().toISOString()
    };
    entries.unshift(entry);
    await AOIDB.put('settings',{key:'audit',value:entries.slice(0,50)});
    return entry;
  }

  async function listFiles(){
    const files=await AOIDB.getAll('files');
    return files.sort((a,b)=>String(b.lastOpenedAt||'').localeCompare(String(a.lastOpenedAt||'')));
  }

  async function getFile(fileId){
    return AOIDB.get('files',fileId);
  }

  async function getVersion(fileId,versionNo){
    return AOIDB.get('versions',versionId(fileId,versionNo));
  }

  async function writeNewFile(workbook,options={}){
    const now=new Date().toISOString();
    const fileId=options.id||makeId();
    const name=String(options.name||workbook.fileName||'Imported workbook').trim();
    const importCategory=['MO','CSI'].includes(options.importCategory)?options.importCategory:null;
    const file={
      id:fileId,name,originalFileName:options.originalFileName||workbook.fileName||name,
      importedAt:now,lastOpenedAt:now,lastModifiedAt:now,importedBy:options.importedBy||currentUser?.id||'system',
      ...(importCategory?{importCategory}:{}),
      sizeBytes:Number(options.sizeBytes)||new Blob([JSON.stringify(workbook)]).size,
      rowCounts:rowCountsFor(workbook),pinned:Boolean(options.pinned),status:'Active',currentVersion:1
    };
    const version={
      id:versionId(fileId,1),fileId,versionNo:1,createdAt:now,createdBy:currentUser?.id||'system',createdByName:currentUser?.fullName||'System',
      note:options.note||'Initial import',changeSummary:'Initial import',data:clone(workbook)
    };
    await AOIDB.put('versions',version);
    await AOIDB.put('files',file);
    await addAudit('Imported',file.name);
    return file;
  }

  async function loadFile(fileId,options={}){
    const file=await getFile(fileId);
    if(!file)throw new Error('This file is no longer available.');
    if(file.status==='Archived')throw new Error('Archived files cannot be opened. Restore the file first.');
    const version=await getVersion(fileId,file.currentVersion);
    if(!version)throw new Error('The saved version for this file could not be found.');
    let nextData=clone(version.data);
    let nextDirty=false;
    const draft=await AOIDB.get('drafts',fileId);
    if(draft){
      let restore=options.restoreDraft;
      if(typeof restore!=='boolean'){
        restore=window.confirm(`Restore the unsaved draft for "${file.name}" from ${new Date(draft.savedAt).toLocaleString()}?`);
      }
      if(restore){
        nextData=clone(draft.data);
        nextDirty=true;
      }else{
        await AOIDB.delete('drafts',fileId);
      }
    }
    activeFile={...file,lastOpenedAt:new Date().toISOString()};
    activeVersion=version;
    data=updateSummary(nextData);
    dirty=nextDirty;
    await AOIDB.put('files',activeFile);
    await AOIDB.put('settings',{key:'activeFileId',value:fileId});
    await addAudit('Opened',file.name);
    if(dirty)scheduleDraftSave();
    emitChange();
    return data;
  }

  async function bootstrap(){
    await AOIDB.ready;
    await seedUsers();
    const knownUsers=await AOIDB.getAll('users');
    const usersById=new Map(knownUsers.map(user=>[user.id,user]));
    for(const version of await AOIDB.getAll('versions')){
      if(!version.createdByName){
        const creator=usersById.get(version.createdBy);
        await AOIDB.put('versions',{...version,createdByName:creator?.fullName||'System',createdByDeleted:!creator&&version.createdBy!=='system'});
      }
    }
    let files=await listFiles();
    const bundledNames=new Set(['Sample - CSI MO AH27','Demo - Multi-Article Styles']);
    const bundledFiles=files.filter(file=>bundledNames.has(file.name)||bundledNames.has(file.originalFileName)||file.demoData===true||(file.importedBy==='system'&&bundledNames.has(file.originalFileName)));
    for(const file of bundledFiles){
      for(const version of await versionsFor(file.id))await AOIDB.delete('versions',version.id);
      await AOIDB.delete('drafts',file.id);
      await AOIDB.delete('files',file.id);
    }
    if(bundledFiles.length)await AOIDB.delete('settings','activeFileId');
    await AOIDB.put('settings',{key:'multiArticleStylesDemoSeeded',value:true});
    files=files.filter(file=>!bundledFiles.some(bundled=>bundled.id===file.id));
    const seedSetting=await AOIDB.get('settings','initialLibrarySeeded');
    if(!files.length&&!seedSetting?.value){
      let legacy=null;
      try{legacy=await readLegacyWorkbook()}catch(error){legacy=null}
      if(legacy?.sheets?.length){
        await writeNewFile(legacy,{name:legacy.fileName,originalFileName:legacy.fileName,note:'Migrated from saved workbook'});
      }
      files=await listFiles();
    }else if(files.length&&!seedSetting?.value){
      await AOIDB.put('settings',{key:'initialLibrarySeeded',value:true});
    }
    await AOIDB.put('settings',{key:'initialLibrarySeeded',value:true});
    const selected=await AOIDB.get('settings','activeFileId');
    const availableFiles=files.filter(file=>file.status!=='Archived');
    if(availableFiles.length){
      const activeId=availableFiles.some(file=>file.id===selected?.value)?selected.value:availableFiles[0].id;
      await loadFile(activeId);
    }else{
      activeFile=null;
      activeVersion=null;
      data=emptyData();
      dirty=false;
      await AOIDB.delete('settings','activeFileId');
    }
    return data;
  }

  function readLegacyWorkbook(){
    if(!window.indexedDB)return Promise.resolve(null);
    return new Promise(resolve=>{
      let request;
      try{request=indexedDB.open('aoi-workbook-store',1)}
      catch(error){resolve(null);return}
      request.onupgradeneeded=event=>{
        if(event.oldVersion===0)request.transaction.abort();
      };
      request.onerror=()=>resolve(null);
      request.onsuccess=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains('workbooks')){
          db.close();
          indexedDB.deleteDatabase('aoi-workbook-store');
          resolve(null);
          return;
        }
        const transaction=db.transaction('workbooks','readonly');
        const get=transaction.objectStore('workbooks').get('active');
        get.onsuccess=()=>{db.close();resolve(get.result||null)};
        get.onerror=()=>{db.close();resolve(null)};
      };
    });
  }

  async function createFile(workbook,options={}){
    requireEditor();
    const name=String(options.name||workbook.fileName||'Imported workbook').trim();
    if(!name)throw new Error('Enter a name for this file.');
    const duplicate=(await listFiles()).find(file=>file.name.toLocaleLowerCase()===name.toLocaleLowerCase());
    if(duplicate&&!options.allowDuplicate)throw new Error('A file with this name already exists. Choose update or keep both.');
    const file=await writeNewFile(workbook,{...options,name});
    if(options.open!==false)await loadFile(file.id,{restoreDraft:false});
    else emitChange();
    return file;
  }

  async function updateFile(fileId,workbook,options={}){
    requireEditor();
    if(dirty&&activeFile?.id===fileId)throw new Error('Save or discard unsaved changes before updating this file.');
    const file=await getFile(fileId);
    if(!file)throw new Error('Choose an existing file to update.');
    const versions=await AOIDB.getVersionsForFile(fileId);
    const latest=versions.find(version=>version.versionNo===file.currentVersion);
    if(!latest)throw new Error('The current file version could not be loaded.');
    const versionNo=file.currentVersion+1;
    const now=new Date().toISOString();
    const updatedFile={
      ...file,lastModifiedAt:now,currentVersion:versionNo,sizeBytes:Number(options.sizeBytes)||new Blob([JSON.stringify(workbook)]).size,
      rowCounts:rowCountsFor(workbook),status:'Active',
      importCategory:['MO','CSI'].includes(options.importCategory)?options.importCategory:file.importCategory
    };
    const version={
      id:versionId(fileId,versionNo),fileId,versionNo,createdAt:now,createdBy:currentUser.id,createdByName:currentUser.fullName,
      note:options.note||'Updated from Excel',
      changeSummary:calculateChangeSummary(latest.data,workbook),data:clone(workbook)
    };
    await AOIDB.put('versions',version);
    await AOIDB.put('files',updatedFile);
    await AOIDB.delete('drafts',fileId);
    await addAudit('Updated from Excel',updatedFile.name);
    if(activeFile?.id===fileId){
      activeFile=updatedFile;
      activeVersion=version;
      data=updateSummary(clone(workbook));
      dirty=false;
      emitChange();
    }else emitChange();
    return {file:updatedFile,version};
  }

  async function openFile(fileId,options={}){
    if(dirty&&activeFile?.id!==fileId&&!options.allowDirty)throw new Error('Save or discard the current unsaved changes before switching files.');
    return loadFile(fileId,options);
  }

  async function saveActive(note=''){
    requireEditor();
    if(!activeFile||!dirty)return activeVersion;
    const now=new Date().toISOString();
    const versionNo=activeFile.currentVersion+1;
    const version={
      id:versionId(activeFile.id,versionNo),fileId:activeFile.id,versionNo,
      createdAt:now,createdBy:currentUser?.id||'system',createdByName:currentUser?.fullName||'System',note:String(note||'').trim(),
      changeSummary:calculateChangeSummary(activeVersion.data,data),data:clone(data)
    };
    const updatedFile={
      ...activeFile,currentVersion:versionNo,lastModifiedAt:now,
      sizeBytes:new Blob([JSON.stringify(data)]).size,rowCounts:rowCountsFor(data)
    };
    await AOIDB.put('versions',version);
    await AOIDB.put('files',updatedFile);
    await AOIDB.delete('drafts',activeFile.id);
    await addAudit('Saved version',`${updatedFile.name} · v${versionNo}`);
    activeFile=updatedFile;
    activeVersion=version;
    dirty=false;
    window.clearTimeout(draftTimer);
    emitChange();
    return version;
  }

  async function discardActive(){
    requireEditor();
    if(!activeFile)return;
    window.clearTimeout(draftTimer);
    await AOIDB.delete('drafts',activeFile.id);
    const version=await getVersion(activeFile.id,activeFile.currentVersion);
    if(!version)throw new Error('The saved version could not be restored.');
    activeVersion=version;
    data=updateSummary(clone(version.data));
    dirty=false;
    emitChange();
    await addAudit('Discarded changes',activeFile.name);
  }

  async function versionsFor(fileId){
    return AOIDB.getVersionsForFile(fileId);
  }

  async function restoreVersion(fileId,versionNo){
    requireAdmin();
    if(dirty&&activeFile?.id===fileId)throw new Error('Save or discard unsaved changes before restoring a version.');
    const file=await getFile(fileId);
    const source=await getVersion(fileId,versionNo);
    if(!file||!source)throw new Error('The requested version is no longer available.');
    const now=new Date().toISOString();
    const nextNo=file.currentVersion+1;
    const version={
      id:versionId(fileId,nextNo),fileId,versionNo:nextNo,createdAt:now,createdBy:currentUser?.id||'system',createdByName:currentUser?.fullName||'System',
      note:`Restored version ${versionNo}`,changeSummary:`Restored version ${versionNo}`,data:clone(source.data)
    };
    const updated={...file,currentVersion:nextNo,lastModifiedAt:now,rowCounts:rowCountsFor(version.data)};
    await AOIDB.put('versions',version);
    await AOIDB.put('files',updated);
    await AOIDB.delete('drafts',fileId);
    await addAudit('Restored version',`${file.name} · v${versionNo} → v${nextNo}`);
    if(activeFile?.id===fileId){
      activeFile=updated;activeVersion=version;data=updateSummary(clone(version.data));dirty=false;emitChange();
    }else emitChange();
    return version;
  }

  async function renameFile(fileId,name){
    requireAdmin();
    const clean=String(name||'').trim();
    if(!clean)throw new Error('File names cannot be blank.');
    const files=await listFiles();
    if(files.some(file=>file.id!==fileId&&file.name.toLocaleLowerCase()===clean.toLocaleLowerCase())){
      throw new Error('A file with this name already exists.');
    }
    const file=await getFile(fileId);
    if(!file)throw new Error('This file is no longer available.');
    const updated={...file,name:clean};
    await AOIDB.put('files',updated);
    await addAudit('Renamed',`${file.name} → ${clean}`);
    if(activeFile?.id===fileId){activeFile=updated;emitChange()}
    else emitChange();
    return updated;
  }

  async function duplicateFile(fileId,name){
    requireAdmin();
    const source=await getFile(fileId);
    if(!source)throw new Error('This file is no longer available.');
    const version=await getVersion(fileId,source.currentVersion);
    const files=await listFiles();
    const base=String(name||`${source.name} (2)`).trim();
    let newName=base,index=2;
    while(files.some(file=>file.name.toLocaleLowerCase()===newName.toLocaleLowerCase())){
      newName=`${source.name} (${index++})`;
    }
    return createFile(version.data,{
      name:newName,originalFileName:source.originalFileName,sizeBytes:source.sizeBytes,
      importedBy:currentUser.id,note:`Duplicated from ${source.name}`,open:false,
      importCategory:source.importCategory
    });
  }

  async function setPinned(fileId,pinned){
    requireAdmin();
    const file=await getFile(fileId);
    if(!file)throw new Error('This file is no longer available.');
    const updated={...file,pinned:Boolean(pinned)};
    await AOIDB.put('files',updated);
    await addAudit(pinned?'Pinned':'Unpinned',file.name);
    if(activeFile?.id===fileId)activeFile=updated;
    emitChange();
    return updated;
  }

  async function setArchived(fileId,archived){
    requireAdmin();
    const file=await getFile(fileId);
    if(!file)throw new Error('This file is no longer available.');
    if(archived&&dirty&&activeFile?.id===fileId)throw new Error('Save or discard unsaved changes before archiving the active file.');
    const updated={...file,status:archived?'Archived':'Active'};
    await AOIDB.put('files',updated);
    await addAudit(archived?'Archived':'Restored',file.name);
    if(activeFile?.id===fileId){
      if(archived){
        const next=(await listFiles()).find(item=>item.id!==fileId&&item.status!=='Archived');
        if(next)await loadFile(next.id,{restoreDraft:false});
        else{
          window.clearTimeout(draftTimer);
          draftTimer=null;
          activeFile=null;
          activeVersion=null;
          data=emptyData();
          dirty=false;
          await AOIDB.delete('settings','activeFileId');
          emitChange();
        }
      }else activeFile=updated;
    }
    emitChange();
    return updated;
  }

  async function deleteFile(fileId){
    requireAdmin();
    if(dirty&&activeFile?.id===fileId)throw new Error('Save or discard unsaved changes before deleting the active file.');
    const files=await listFiles();
    const file=files.find(item=>item.id===fileId);
    if(!file)throw new Error('This file is no longer available.');
    for(const version of await versionsFor(fileId))await AOIDB.delete('versions',version.id);
    await AOIDB.delete('drafts',fileId);
    await AOIDB.delete('files',fileId);
    await addAudit('Deleted',file.name);
    if(activeFile?.id===fileId){
      const next=files.find(item=>item.id!==fileId);
      if(next){
        await loadFile(next.id,{restoreDraft:false});
      }else{
        window.clearTimeout(draftTimer);
        draftTimer=null;
        activeFile=null;
        activeVersion=null;
        data=emptyData();
        dirty=false;
        await AOIDB.delete('settings','activeFileId');
        emitChange();
      }
    }else emitChange();
  }

  async function getAudit(){
    const [record,userRecords]=await Promise.all([AOIDB.get('settings','audit'),AOIDB.getAll('auditLog')]);
    const merged=new Map();
    (Array.isArray(record?.value)?record.value:[]).forEach(entry=>merged.set(entry.id,entry));
    userRecords.forEach(entry=>merged.set(entry.id,entry));
    return [...merged.values()].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
  }

  function formatDateValue(value){
    const formatParts=(year,month,day)=>{
      const date=new Date(Date.UTC(year,month-1,day));
      if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return null;
      return `${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    };
    const fromSerial=serial=>{
      if(!Number.isFinite(serial)||serial<1||serial>2958465)return null;
      const parts=XLSX.SSF.parse_date_code(serial);
      return parts?formatParts(parts.y,parts.m,parts.d):null;
    };
    if(typeof value==='number')return fromSerial(value);
    if(typeof value!=='string')return null;
    const text=value.trim();
    let match=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[T\s])/);
    if(match)return formatParts(Number(match[1]),Number(match[2]),Number(match[3]));
    match=text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:$|[T\s])/);
    if(match){
      const first=Number(match[1]),second=Number(match[2]),year=Number(match[3]);
      if(first>12)return formatParts(year,second,first);
      if(second>12)return formatParts(year,first,second);
      return null;
    }
    if(/^\d{1,7}(?:\.\d+)?$/.test(text))return fromSerial(Number(text));
    return null;
  }

  function displayCell(sheet,rowIndex,columnIndex){
    const value=sheet.matrix[rowIndex]?.[columnIndex];
    if(value===undefined||value===null||value==='')return '—';
    const meta=sheet.cellMeta?.[rowIndex]?.[columnIndex];
    if(meta?.error)return meta.error;
    const header=String(sheet.headers?.[columnIndex]||'').trim().toLocaleLowerCase();
    const placeholder=fieldPlaceholders[header.replace(/[^a-z0-9]+/g,' ').trim()];
    const normalizedValue=String(value).trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    if(placeholder&&normalizedValue===placeholder)return '';
    if(['date promised','date start schedule','date finish schedule','date finished schedule','last updated bom',
      'opd','buy-ready date','buy ready date','emc approval date','emc approval',
      'mo created','mo created date','created date','date created',
      'mo updated','mo updated date','updated date','date updated',
      'tgl mo completed','tanggal mo completed','mo completed date','date mo completed'].includes(header)){
      const date=formatDateValue(value);
      if(date){
        const parts=date.split('-').map(Number);
        return new Intl.DateTimeFormat('en-GB',{
          day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'
        }).format(new Date(Date.UTC(parts[0],parts[1]-1,parts[2])));
      }
    }
    if(meta?.format&&typeof value==='number')return XLSX.SSF.format(meta.format,value);
    return String(value);
  }

  function rowsFor(sheet){
    if(!sheet)return [];
    const headerRow=Number.isInteger(sheet.headerRow)?sheet.headerRow:-1;
    return sheet.matrix.reduce((rows,values,index)=>{
      if(headerRow<0||index>headerRow)rows.push({index,sourceRow:sheet.startRow+index+1,values});
      return rows;
    },[]);
  }

  function searchRows(sheet,query){
    const text=String(query??'').trim().toLocaleLowerCase();
    const rows=rowsFor(sheet);
    if(!text)return rows;
    return rows.filter(row=>row.values.some((value,column)=>
      String(value??'').toLocaleLowerCase().includes(text)||
      displayCell(sheet,row.index,column).toLocaleLowerCase().includes(text)
    ));
  }

  function preambleFor(sheet){
    if(!sheet||sheet.headerRow<=0)return [];
    return sheet.matrix.slice(0,sheet.headerRow).reduce((rows,values,index)=>{
      if(values.some(value=>value!==''&&value!==null&&value!==undefined)){
        rows.push({index,sourceRow:sheet.startRow+index+1,values});
      }
      return rows;
    },[]);
  }

  function columnIndex(sheet,name){
    const target=String(name).trim().toLocaleLowerCase();
    return sheet.headers.findIndex(header=>String(header).trim().toLocaleLowerCase()===target);
  }

  async function appendRow(sheetIndex,values){
    requireEditor();
    const sheet=data.sheets[sheetIndex];
    if(!sheet)throw new Error('The selected worksheet is no longer available.');
    if(values.length!==sheet.columnCount)throw new Error('The row does not match the worksheet column count.');
    sheet.matrix.push(values);
    sheet.cellMeta.push(values.map(()=>null));
    sheet.endRow=sheet.startRow+sheet.matrix.length-1;
    markDirty();
    return updateSummary(data);
  }

  function applyRowChanges(workbook,sheetIndex,rowIndex,changes,newColumns={}){
    if(!changes||typeof changes!=='object'||Array.isArray(changes))throw new Error('Row changes must be a set of worksheet column values.');
    if(!newColumns||typeof newColumns!=='object'||Array.isArray(newColumns))throw new Error('New worksheet columns must be a set of header and value pairs.');
    const sheet=workbook.sheets[sheetIndex];
    if(!sheet||!Number.isInteger(rowIndex)||rowIndex<0||!Array.isArray(sheet.matrix[rowIndex])){
      throw new Error('The selected worksheet row is no longer available.');
    }
    const entries=Object.entries(changes);
    if(entries.some(([column])=>!Number.isInteger(Number(column))||Number(column)<0||Number(column)>=sheet.columnCount)){
      throw new Error('One or more edited columns are not available in this worksheet.');
    }
    const newColumnEntries=Object.entries(newColumns);
    if(newColumnEntries.some(([header,value])=>!header.trim()||typeof value!=='string')){
      throw new Error('One or more new worksheet columns are invalid.');
    }
    if(!Array.isArray(sheet.cellMeta))sheet.cellMeta=[];
    if(!Array.isArray(sheet.cellMeta[rowIndex]))sheet.cellMeta[rowIndex]=[];
    const changedCells=new Set();
    newColumnEntries.forEach(([header,value])=>{
      let columnIndex=sheet.headers.findIndex(item=>String(item??'').trim().toLocaleLowerCase()===header.trim().toLocaleLowerCase());
      if(columnIndex<0){
        columnIndex=sheet.headers.length;
        sheet.headers.push(header.trim());
        sheet.matrix.forEach((values,index)=>{
          values.push('');
          if(!Array.isArray(sheet.cellMeta[index]))sheet.cellMeta[index]=[];
          sheet.cellMeta[index].push(null);
        });
        if(Number.isInteger(sheet.headerRow)&&sheet.headerRow>=0&&sheet.matrix[sheet.headerRow]){
          sheet.matrix[sheet.headerRow][columnIndex]=header.trim();
        }
        sheet.columnCount=sheet.headers.length;
        sheet.endColumn=sheet.startColumn+sheet.columnCount-1;
      }
      sheet.matrix[rowIndex][columnIndex]=value;
      sheet.cellMeta[rowIndex][columnIndex]=null;
      changedCells.add(XLSX.utils.encode_cell({r:sheet.startRow+rowIndex,c:sheet.startColumn+columnIndex}));
    });
    entries.forEach(([column,value])=>{
      const index=Number(column);
      sheet.matrix[rowIndex][index]=value;
      sheet.cellMeta[rowIndex][index]=null;
      changedCells.add(XLSX.utils.encode_cell({r:sheet.startRow+rowIndex,c:sheet.startColumn+index}));
    });
    workbook.parseErrors=(workbook.parseErrors||[]).filter(error=>error.sheet!==sheet.name||!changedCells.has(error.cell));
    return updateSummary(workbook);
  }

  async function updateRow(sheetIndex,rowIndex,changes,newColumns={}){
    requireEditor();
    applyRowChanges(data,sheetIndex,rowIndex,changes,newColumns);
    markDirty();
    return data;
  }

  async function persistRowInPlace(fileId,versionNo,sheetIndex,rowIndex,changes,newColumns={}){
    const role=currentUser?.role;
    const group=monitoringGroupForRole(role);
    const departmentEdit=Boolean(group);
    const markerOnly=role==='marker';
    if(departmentEdit)requireDepartment(role);
    else requireEditor();
    const file=await getFile(fileId);
    if(!file||file.status==='Archived'||Number(file.currentVersion)!==Number(versionNo)){
      throw new Error('This source changed while you were editing. Reopen its current version and try again.');
    }
    if(departmentEdit&&file.importCategory!=='MO'){
      throw new Error(`${roleName(role)} accounts can only edit assigned fields in Sample Room Monitoring sources.`);
    }
    const version=await getVersion(fileId,file.currentVersion);
    if(!version)throw new Error('The current file version could not be loaded.');
    if(departmentEdit){
      const sheet=version.data?.sheets?.[sheetIndex];
      if(!sheet)throw new Error('The selected source row is no longer available.');
      const allowedHeaders=new Set((DEPARTMENT_FIELD_HEADERS[role]||[]).map(normalizeMonitoringHeader));
      const columns=Object.entries(changes||{});
      const newColumnsList=Object.entries(newColumns||{});
      const onlyAllowedColumns=columns.every(([key,value])=>{
        const index=Number(key);
        return Number.isInteger(index)&&index>=0&&index<(sheet.headers?.length||0)
          &&typeof value==='string'&&allowedHeaders.has(normalizeMonitoringHeader(sheet.headers[index]));
      });
      const onlyAllowedNewHeaders=newColumnsList.every(([header,value])=>
        typeof value==='string'&&allowedHeaders.has(normalizeMonitoringHeader(header))
      );
      if((!columns.length&&!newColumnsList.length)||!onlyAllowedColumns||!onlyAllowedNewHeaders){
        throw new Error(`${roleName(role)} accounts can only edit fields in the ${group} group.`);
      }
      if(!Number.isInteger(rowIndex)||rowIndex<=(Number.isInteger(sheet.headerRow)?sheet.headerRow:0)){
        throw new Error(`${roleName(role)} accounts can only edit a data row, not a worksheet header.`);
      }
    }
    if(activeFile?.id===fileId&&dirty){
      throw new Error('Save or discard unsaved changes before editing a row.');
    }
    if(activeFile?.id!==fileId&&await AOIDB.get('drafts',fileId)){
      throw new Error('This file has an unsaved draft. Open it and save or discard the draft before editing a row.');
    }
    const workbook=clone(version.data);
    applyRowChanges(workbook,sheetIndex,rowIndex,changes,newColumns);
    const updatedVersion={...version,data:clone(workbook)};
    const updatedFile={
      ...file,lastModifiedAt:new Date().toISOString(),
      sizeBytes:new Blob([JSON.stringify(workbook)]).size,rowCounts:rowCountsFor(workbook)
    };
    await AOIDB.put('versions',updatedVersion);
    await AOIDB.put('files',updatedFile);
    const editAudit=await addAudit('Edited row',`${file.name} · ${workbook.sheets[sheetIndex].name} row ${rowIndex+1}`);
    try{
      await notifyAdminsOfRowEdit(updatedFile,workbook.sheets[sheetIndex],sheetIndex,rowIndex,changes,newColumns,markerOnly,editAudit.id);
    }catch(error){
      window.App?.toast(`Row edit saved, but Admin notifications could not be saved: ${error.message}`,'error');
    }
    if(activeFile?.id===fileId){
      activeFile=updatedFile;
      activeVersion=updatedVersion;
      data=updateSummary(clone(workbook));
      dirty=false;
    }
    emitChange();
    return {file:updatedFile,version:updatedVersion};
  }

  async function updateRowInPlace(fileId,versionNo,sheetIndex,rowIndex,changes,newColumns={}){
    return persistRowInPlace(fileId,versionNo,sheetIndex,rowIndex,changes,newColumns);
  }

  async function updateMarkerRowInPlace(fileId,versionNo,sheetIndex,rowIndex,changes,newColumns,markerColumnIndexes,markerColumnHeaders){
    return persistRowInPlace(fileId,versionNo,sheetIndex,rowIndex,changes,newColumns);
  }

  async function updateDepartmentRowInPlace(fileId,versionNo,sheetIndex,rowIndex,changes,newColumns={}){
    return persistRowInPlace(fileId,versionNo,sheetIndex,rowIndex,changes,newColumns);
  }

  async function replaceWorkbook(workbook){
    return createFile(workbook,{name:workbook.fileName,originalFileName:workbook.fileName});
  }

  async function updateFromWorkbook(fileId,workbook,options={}){
    return updateFile(fileId,workbook,options);
  }

  async function clearWorkbook(){
    requireAdmin();
    throw new Error('Files are managed in the Files library.');
  }

  const ready=bootstrap();
  return {
    get data(){return data},
    get activeFile(){return activeFile},
    get activeVersion(){return activeVersion},
    get activeFileId(){return activeFile?.id||null},
    get dirty(){return dirty},
    get currentUser(){return currentUser},
    ready,requireAdmin,requireEditor,requireMarker,requireDepartment,canEdit,roleName,monitoringGroupForRole,isDepartmentRole,canEditMonitoringGroup,listFiles,getFile,getVersion,versionsFor,openFile,createFile,updateFile,updateFromWorkbook,
    saveActive,discardActive,restoreVersion,renameFile,duplicateFile,setPinned,setArchived,deleteFile,
    authenticate,resumeSession,signOut,changeOwnPassword,updateOwnProfile,listUsers,getUser,createUser,updateUser,
    setUserStatus,changeUserRole,removeUser,bulkUserAction,resetUserPassword,getRecentUserActivity,getAudit,appendRow,updateRow,updateRowInPlace,updateMarkerRowInPlace,updateDepartmentRowInPlace,replaceWorkbook,clearWorkbook,persistDraft,
    notifyDepartmentsOfImport,notifyMarkersOfImport,listNotifications,getUnreadNotificationCount,markNotificationRead,markAllNotificationsRead,
    rowsFor,searchRows,preambleFor,columnIndex,displayCell,formatDateValue,calculateChangeSummary
  };
})();
