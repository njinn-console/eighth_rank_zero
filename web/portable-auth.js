(() => {
  const $=id=>document.getElementById(id);
  async function submit(form,action){
    const button=form.querySelector('button[type=submit]');button.disabled=true;const note=$('authNotice');
    try{
      const data=new FormData(form);const result=await fetch('/api/local/'+action,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({handle:data.get('handle'),password:data.get('password')})});
      const json=await result.json();if(!result.ok)throw new Error(json.error||'Authentication failed.');
      location.replace('/#network');location.reload();
    }catch(e){note.hidden=false;note.className='notice error';note.textContent=e.message}
    finally{button.disabled=false}
  }
  for(const [id,action] of [['localLoginForm','login'],['localRegisterForm','register']])$(id).addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,action)});
  $('accountToggle').onclick=()=>{const showRegister=$('localRegisterForm').hidden;$('localRegisterForm').hidden=!showRegister;$('localLoginForm').hidden=showRegister;$('accountToggle').textContent=showRegister?'Already registered? Sign in':'New player? Create account';$('portableAuthTitle').textContent=showRegister?'Register your handle':'Login';$('authNotice').hidden=true};
  document.querySelectorAll('[data-local-logout]').forEach(b=>b.onclick=async()=>{try{await fetch('/api/local/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});location.replace('/#login');location.reload()}catch{}});
})();
