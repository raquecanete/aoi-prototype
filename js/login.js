window.DemoLogin=(()=>{
  const SESSION_KEY='aoi-admin-demo-session';
  const loginView=document.getElementById('loginView');
  const mustChangeView=document.getElementById('mustChangeView');
  const appShell=document.getElementById('appShell');
  const form=document.getElementById('loginForm');
  const error=document.getElementById('loginError');
  const passwordInput=document.getElementById('loginPassword');
  const passwordToggle=document.getElementById('togglePassword');
  let pendingUser=null;
  let lockoutTimer=null;

  function showPassword(input,toggle){
    const show=input.type==='password';
    input.type=show?'text':'password';
    toggle.setAttribute('aria-pressed',String(show));
    toggle.setAttribute('aria-label',show?'Hide password':'Show password');
  }
  passwordToggle.addEventListener('click',()=>showPassword(passwordInput,passwordToggle));

  function resetPassword(){
    passwordInput.value='';
    passwordInput.type='password';
    passwordToggle.setAttribute('aria-pressed','false');
    passwordToggle.setAttribute('aria-label','Show password');
  }

  function hideAll(){
    loginView.hidden=true;
    mustChangeView.hidden=true;
    appShell.hidden=true;
  }
  function showLogin(){
    hideAll();
    loginView.hidden=false;
    error.hidden=true;
    resetPassword();
    document.getElementById('loginUsername').focus();
  }
  function showApp(){
    hideAll();
    appShell.hidden=false;
    if(AppState.isDepartmentRole(AppState.currentUser?.role))App.navigate('monitoring');
    else if(window.location.hash==='#users')App.navigate('users');
  }
  function showPasswordChange(user){
    hideAll();
    mustChangeView.hidden=false;
    pendingUser=user;
    document.getElementById('mustChangeUser').textContent=`Hello, ${user.fullName}. Choose a new password to continue.`;
    document.getElementById('newPassword').focus();
  }
  function readSession(){
    try{return sessionStorage.getItem(SESSION_KEY)}catch(error){
      App.toast('This browser blocked session storage. Sign in again after closing this tab.','error');
      return '';
    }
  }
  function writeSession(userId){
    try{sessionStorage.setItem(SESSION_KEY,userId)}catch(error){
      App.toast('This browser blocked session storage. You can continue, but sign-in will not persist for this tab.','error');
    }
  }
  function clearSession(){
    try{sessionStorage.removeItem(SESSION_KEY)}catch(error){
      App.toast('This browser blocked session storage. Close this tab to end the mock session.','error');
    }
  }
  function passwordRules(password){
    return [
      ['At least 8 characters',password.length>=8],
      ['One uppercase letter',/[A-Z]/.test(password)],
      ['One lowercase letter',/[a-z]/.test(password)],
      ['One number',/\d/.test(password)],
      ['One symbol',/[^A-Za-z0-9]/.test(password)]
    ];
  }
  function validPassword(password){return passwordRules(password).every(([,valid])=>valid)}
  function renderPasswordRules(){
    const input=document.getElementById('newPassword');
    const rules=passwordRules(input.value);
    document.getElementById('newPasswordRules').innerHTML=`<div class="password-strength" aria-label="Password strength"><span style="width:${rules.filter(([,valid])=>valid).length*20}%"></span></div><ul>${rules.map(([label,valid])=>`<li class="${valid?'is-valid':''}">${valid?'✓':'○'} ${label}</li>`).join('')}</ul>`;
    document.getElementById('saveNewPassword').disabled=!validPassword(input.value)||input.value!==document.getElementById('confirmNewPassword').value;
  }
  document.getElementById('newPassword').addEventListener('input',renderPasswordRules);
  document.getElementById('confirmNewPassword').addEventListener('input',renderPasswordRules);
  document.getElementById('mustChangeForm').addEventListener('submit',async event=>{
    event.preventDefault();
    const password=document.getElementById('newPassword').value;
    const confirmation=document.getElementById('confirmNewPassword').value;
    const message=document.getElementById('mustChangeError');
    if(!pendingUser||!validPassword(password)||password!==confirmation){
      message.textContent=password!==confirmation?'Passwords do not match.':'Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.';
      message.hidden=false;
      return;
    }
    const button=document.getElementById('saveNewPassword');
    button.disabled=true;
    try{
      await AppState.changeOwnPassword(pendingUser.id,password);
      writeSession(pendingUser.id);
      pendingUser=null;
      App.toast('Password changed successfully.');
      showApp();
    }catch(error){
      message.textContent=`Could not change password: ${error.message}`;
      message.hidden=false;
      button.disabled=false;
    }
  });

  document.getElementById('dismissCredentials').addEventListener('click',()=>{
    document.getElementById('mockCredentials').hidden=true;
  });

  async function restoreSession(){
    const savedUserId=readSession();
    if(!savedUserId){showLogin();return}
    try{
      await AppState.ready;
      const user=await AppState.resumeSession(savedUserId);
      if(!user){clearSession();showLogin();return}
      if(user.mustChangePassword)showPasswordChange(user);
      else showApp();
    }catch(error){
      clearSession();
      App.toast(`Could not restore the mock session: ${error.message}`,'error');
      showLogin();
    }
  }
  restoreSession();

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    window.clearInterval(lockoutTimer);
    const identifier=document.getElementById('loginUsername').value.trim().toLocaleLowerCase();
    const password=passwordInput.value;
    const button=form.querySelector('[type="submit"]');
    button.disabled=true;
    try{
      await AppState.ready;
      const user=await AppState.authenticate(identifier,password);
      writeSession(user.id);
      error.hidden=true;
      if(user.mustChangePassword)showPasswordChange(user);
      else showApp();
    }catch(loginError){
      error.textContent=loginError.message;
      error.hidden=false;
      const match=loginError.message.match(/Try again in (\d+) seconds?/i);
      if(match){
        let seconds=Number(match[1]);
        lockoutTimer=window.setInterval(()=>{
          seconds=Math.max(0,seconds-1);
          error.textContent=seconds?`Account locked. Try again in ${seconds} seconds.`:'You can try signing in again now.';
          if(!seconds)window.clearInterval(lockoutTimer);
        },1000);
      }else if(loginError.message.includes('5 minutes after')){
        let seconds=300;
        lockoutTimer=window.setInterval(()=>{
          seconds=Math.max(0,seconds-1);
          error.textContent=seconds?`Account locked. Try again in ${seconds} seconds.`:'You can try signing in again now.';
          if(!seconds)window.clearInterval(lockoutTimer);
        },1000);
      }
    }finally{
      button.disabled=false;
    }
  });
  form.addEventListener('input',()=>{
    error.hidden=true;
    passwordInput.removeAttribute('aria-invalid');
    document.getElementById('loginUsername').removeAttribute('aria-invalid');
    window.clearInterval(lockoutTimer);
  });
  document.getElementById('signOut').addEventListener('click',()=>{
    clearSession();
    AppState.signOut();
    pendingUser=null;
    showLogin();
  });
  const profileButton=document.getElementById('profileButton');
  const profileMenu=document.getElementById('profileMenu');
  function closeProfileMenu(){
    profileMenu.hidden=true;
    profileButton.setAttribute('aria-expanded','false');
  }
  profileButton.addEventListener('click',()=>{
    profileMenu.hidden=!profileMenu.hidden;
    profileButton.setAttribute('aria-expanded',String(!profileMenu.hidden));
    if(!profileMenu.hidden)profileMenu.querySelector('button')?.focus();
  });
  document.getElementById('openMyProfile').addEventListener('click',()=>{
    closeProfileMenu();
    window.UserManagement.openProfile();
  });
  document.getElementById('menuSignOut').addEventListener('click',()=>{
    closeProfileMenu();
    document.getElementById('signOut').click();
  });
  document.addEventListener('click',event=>{
    if(!event.target.closest('.profile-menu-wrap'))closeProfileMenu();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!profileMenu.hidden){closeProfileMenu();profileButton.focus()}
  });
  return {};
})();
