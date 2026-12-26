import {day,total,net,available,statuses} from './model.js'
const $=s=>document.querySelector(s),root=$('#root'),modal=$('dialog')
const icon=(name,size=18)=>`<i data-lucide="${name}" width="${size}" height="${size}"></i>`
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const logo='<div class="brand">'+icon('layers-3',29)+'<span>Workshop<b>Flow</b></span></div>'
const icons=()=>lucide.createIcons()
let data,rev,email,page='Dashboard',timer
function toast(s){$('#toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',4000)}
async function api(path,body){
 const r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 const result=await r.json()
 if(!r.ok)throw Error(result)
 data=result?.data;rev=result?.rev;email=result?.email
}
function auth(register=false){
 root.innerHTML=`<div class="login"><section>${logo}<h1>${register?'Create your workshop':'Welcome back'}</h1><p>${register?'Start with an empty workspace.':'Sign in to manage your workshop.'}</p>
 <form>${register?'<label>Business name<input name="name" required maxlength="70"></label>':''}<label>Email<input type="email" name="email" required></label><label>Password<input name="password" type="password" minlength="8" required></label>
 <button class="primary">${register?'Create workspace':'Sign in'}</button></form><button id="toggle">${register?'Back to sign in':'Create a workshop'}</button><button id="sample">${icon('play',15)} Explore demo</button></section></div>`
 icons()
 $('#toggle').onclick=()=>auth(!register)
 async function enter(path,body){
 try{await api(path,body);page='Dashboard';render()}catch(e){toast(e.message)}
 }
 $('form').onsubmit=e=>{e.preventDefault();enter(register?'register':'login',Object.fromEntries(new FormData(e.target)))}
 $('#sample').onclick=()=>enter('demo',{})
}
async function logout(){await api('logout',{});auth()}
function render(){root.innerHTML=logo+'<h1>'+esc(data.name)+'</h1><button>Sign out</button>'; $('button').onclick=logout;icons()}
api('session').then(()=>data?render():auth()).catch(e=>toast(e.message))
