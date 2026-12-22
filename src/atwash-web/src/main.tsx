import {Central,Navigation,type View} from './Central';
import {useEffect,useState,type FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {api,ApiError,currency,type Customer,type Vehicle,type Service,type Product,type Order,type Branch,type FlexSettings,defaultFlexSettings} from './api';
import Atendimento from './Atendimento';
import Admin from './Admin';
import Dashboard from './Dashboard';
import PlatformAdmin from './PlatformAdmin';
import PublicSignup from './PublicSignup';
import LandingPage from './LandingPage';
import {saveSnapshot,loadSnapshot,syncPending,tenantFromToken,pendingCount,listPending,discardPending,quotePendingOrder,acceptPendingOrderQuote} from './offline';
import {DialogProvider,useDialog} from './Dialog';
import {createOperationId} from './operationId';
import './style.css';
import './login.css';
import {ArrowLeft,Eye,EyeOff} from 'lucide-react';

// Keep the installed PWA updated without clearing IndexedDB or offline queues.
// Reload automatically only on public pages; authenticated operators may have
// unsynchronised work, so their active screen is never forcibly reloaded.
if ('serviceWorker' in navigator) {
 let reloading=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(reloading)return;
  if(window.location.pathname==='/' || window.location.pathname==='/cadastro'){
   reloading=true;
   window.location.reload();
  }
 });
 const checkForUpdates=()=>{
  if(!navigator.onLine)return;
  void navigator.serviceWorker.getRegistrations().then(registrations=>
   Promise.all(registrations.map(registration=>registration.update().catch(()=>undefined)))
  ).catch(()=>undefined);
 };
 window.addEventListener('load',checkForUpdates);
 window.addEventListener('pageshow',checkForUpdates);
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible')checkForUpdates();
 });
 window.setInterval(checkForUpdates,15*60*1000);
}


function cachedSession():{token:string;role:string}|null{
 try{const raw=sessionStorage.getItem('atwash-session');if(!raw)return null;
  const session=JSON.parse(raw) as {token:string;role:string};
  const payload=JSON.parse(atob(session.token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  if(typeof payload.exp!=='number'||payload.exp*1000<=Date.now()+30000)return null;
  return session;
 }catch{return null}
}
function App(){
 const [credentials,openLogin]=useState(()=>localStorage.getItem('atwash:visited')==='yes');
 const [animateWelcome,setAnimateWelcome]=useState(true);
 const dialog=useDialog();
 const notifyError=(message:string)=>{if(message.trim())dialog.show(message,'error')};
 const [token,setToken]=useState(()=>cachedSession()?.token??'');
 const [deviceId,setDeviceId]=useState(()=>{const key='atwash-device-id';let id=localStorage.getItem(key);if(!id){id=createOperationId();localStorage.setItem(key,id)}return id});
 const [role,setRole]=useState(()=>cachedSession()?.role??'');
 const [screen,setScreen]=useState<View>('home');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [showPassword,setShowPassword]=useState(false);
 const [showDeviceHelp,setShowDeviceHelp]=useState(false);
 const [busy,setBusy]=useState(false);
 const [online,setOnline]=useState(navigator.onLine);
 const [queued,setQueued]=useState(0);
 const [syncing,setSyncing]=useState(false);
 const [showPending,setShowPending]=useState(false);
 const [pendingItems,setPendingItems]=useState<{id:string;kind:string;description:string;createdAt:number}[]>([]);
 const [sessionNotice,setSessionNotice]=useState('');
 useEffect(()=>{
  if(!token)return;
  const handleUnauthorized=(event:Event)=>{
   const rejected=(event as CustomEvent<{token:string}>).detail?.token;
   if(rejected!==token)return;
   sessionStorage.removeItem('atwash-session');
   setToken('');setRole('');setScreen('home');
   setSessionNotice('Sua sessão não foi autorizada. Ela pode ter expirado ou o dispositivo, usuário ou assinatura pode ter sido bloqueado. Entre novamente. Se persistir, solicite a verificação do dispositivo ao administrador.');
  };
  window.addEventListener('atwash:session-expired',handleUnauthorized);
  return ()=>window.removeEventListener('atwash:session-expired',handleUnauthorized);
 },[token]);
 async function reviewPending(){try{setPendingItems(await listPending(tenantFromToken(token)));setShowPending(true)}catch(e){notifyError(String(e))}}
 async function reviewPendingOrderPrice(id:string){
  setSyncing(true);
  try{
   const quote=await quotePendingOrder(token,id);
   if(quote.total===quote.previous){dialog.show('O preço desta comanda está atualizado.','info');return}
   const previous=quote.previous===undefined?'Preço anterior indisponível.':'Preço anterior: '+currency(quote.previous)+'.';
   if(!await dialog.confirm(previous+' Total atualizado: '+currency(quote.total)+'. Aplicar e sincronizar?'))return;
   const tenant=tenantFromToken(token);
   await acceptPendingOrderQuote(tenant,id,quote);
   await reload(token);
   setPendingItems(await listPending(tenant));
  }catch(error){notifyError(String(error))}
  finally{setSyncing(false)}
 }
 async function discardStatus(id:string){if(!window.confirm('Descartar esta atualização local? O estado do servidor será mantido.'))return;try{const t=tenantFromToken(token);await discardPending(t,id);setPendingItems(await listPending(t));setQueued(await pendingCount(t));await reload(token)}catch(e){notifyError(String(e))}}

 useEffect(()=>{if(token)void reload(token).catch(e=>notifyError(String(e)))},[]);
 useEffect(()=>{
  const onOnline=()=>{if(token)void reload(token).catch(e=>notifyError('Sincronização pendente: '+String(e)));else setOnline(true)};
  const onOffline=()=>setOnline(false);
  // Retry pending operations after connectivity is restored and when the app
  // returns to the foreground. A periodic retry covers missed browser events.
  const retry=async()=>{
   if(!token||!navigator.onLine||document.visibilityState!=='visible')return;
   try{
    await reload(token);
   }catch{/* Keep pending operations intact for manual conflict review. */}
  };
  const onVisible=()=>{if(document.visibilityState==='visible')void retry()};
  const interval=window.setInterval(()=>{void retry()},60000);
  window.addEventListener('online',onOnline);window.addEventListener('offline',onOffline);
  document.addEventListener('visibilitychange',onVisible);
  return ()=>{window.clearInterval(interval);document.removeEventListener('visibilitychange',onVisible);window.removeEventListener('online',onOnline);window.removeEventListener('offline',onOffline)};
 },[token]);
 const [customers,setCustomers]=useState<Customer[]>([]);
 const [vehicles,setVehicles]=useState<Vehicle[]>([]);
 const [services,setServices]=useState<Service[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [flex,setFlex]=useState(defaultFlexSettings);
 const [branches,setBranches]=useState<Branch[]>([]);
 const [orders,setOrders]=useState<Order[]>([]);
 async function reload(t=token){
  const tenant=tenantFromToken(t);
  async function restoreCached(){
   const cached=await loadSnapshot(tenant);
   if(!cached)throw new Error('Sem dados offline. Conecte-se e entre ao menos uma vez.');
   setCustomers(cached.customers);setVehicles(cached.vehicles);setServices(cached.services);
   setProducts(cached.products);setOrders(cached.orders);setBranches(cached.branches??[]);setFlex(cached.flex??defaultFlexSettings);
   setQueued(await pendingCount(tenant));
  }
  try{
   if(navigator.onLine&&await pendingCount(tenant)>0){
    try{await syncPending(t)}
    catch(error){
     if(error instanceof ApiError&&[400,404,409].includes(error.status)){
      await restoreCached();
      setOnline(true);
      return;
     }
     throw error;
    }
   }
   const [c,v,s,p,o,b,f]=await Promise.all([
    api<Customer[]>('/customers',t),api<Vehicle[]>('/vehicles',t),
    api<Service[]>('/services',t),api<Product[]>('/products',t),api<Order[]>('/orders',t),api<Branch[]>('/branches',t),api<FlexSettings>('/flex/settings',t)
   ]);
   setOnline(true);
   setCustomers(c);setVehicles(v);setServices(s);setProducts(p);setOrders(o);setBranches(b);setFlex(f);
   await saveSnapshot(tenant,{customers:c,vehicles:v,services:s,products:p,orders:o,branches:b,flex:f});
  }catch(e){
   // HTTP failures (including expired/revoked sessions) are not connectivity failures.
   // Only fall back to the local snapshot when the network request itself failed.
   if(e instanceof ApiError)throw e;
   setOnline(false);
   await restoreCached();
   return;
  }
  setQueued(await pendingCount(tenant));
 }
 async function login(e:FormEvent){
  e.preventDefault();setBusy(true);setSessionNotice('');
  let authenticated=false;
  try{
   const result=await api<{accessToken:string}>('/auth/login','','POST',{email,password,deviceId,deviceName:navigator.userAgent.slice(0,100)});
   authenticated=true;
   const me=await api<{role:string}>('/auth/me',result.accessToken);
   await reload(result.accessToken);
   sessionStorage.setItem('atwash-session',JSON.stringify({token:result.accessToken,role:me.role}));
   localStorage.setItem("atwash:visited","yes");setRole(me.role);setScreen('home');setToken(result.accessToken);setPassword('');
  }catch(e){
   if(e instanceof ApiError&&e.status===401)dialog.show(authenticated?'Senha aceita, mas a sessão não foi autorizada. Entre novamente.':'E-mail ou senha incorretos. Confira os dados.','error');
   else if(e instanceof ApiError&&e.status===429)dialog.show('Muitas tentativas. Aguarde um minuto e tente novamente.','error');
   else if(e instanceof ApiError&&e.status===403)dialog.show('Empresa ou assinatura inativa. Contate o administrador.','error');
   else if(e instanceof ApiError&&e.status===409)dialog.show('Dispositivo não autorizado ou limite atingido. Solicite liberação ao administrador.','error');
   else dialog.show(authenticated?'Senha aceita, mas houve falha ao carregar os dados. Verifique a conexão.':'Não foi possível conectar. Verifique a conexão e tente novamente.','error');
  }finally{setBusy(false)}
 }
 if(!token&&!credentials&&!sessionNotice)return <main className="washAccess">
  <section className={'washWelcome'+(animateWelcome?' reveal':'')}>
   <div className="washPhoto"><img alt="" src="/images/lavagem-simples.jpg"/></div>
   <div className="washIntro">
    <div className="washLogo">
     <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#702095"/>
      <path pathLength="1" d="M32 11C27 19 17 29 17 38a15 15 0 0 0 30 0C47 29 37 19 32 11ZM24 38q0 6 6 7" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round"/>
     </svg>
     <h1>ATWash<span>Control</span></h1>
    </div>
    <div className="washActions">
     <button onClick={()=>openLogin(true)}>Entrar</button>
     <a className="washOutline" href="/cadastro">Cadastrar minha empresa</a>
     <a href="/">Conhecer o ATWash</a>
    </div>
   </div>
  </section>
 </main>;
 if(!token)return <main className="washAccess"><section className="washForm">
 <button className="washBack" aria-label="Voltar" disabled={busy} onClick={()=>{setPassword('');setShowPassword(false);setSessionNotice('');setAnimateWelcome(false);openLogin(false)}}><ArrowLeft size={21}/></button>
 <h1>Que bom ter você<br/>de volta!</h1>{sessionNotice&&<p role="alert" className="aw-session-notice">{sessionNotice}</p>}<form onSubmit={login}><label>E-mail<input type="email" autoComplete="username" placeholder="seu@email.com" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Senha<div className="aw-password-field"><input type={showPassword?'text':'password'} placeholder="Digite sua senha" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="aw-password-toggle" aria-label={showPassword?'Ocultar senha':'Mostrar senha'} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></label><button disabled={busy}>{busy?'Entrando…':'Entrar'}</button></form><div className="aw-login-device-help"><button className="aw-login-help-toggle" type="button" aria-expanded={showDeviceHelp} onClick={()=>setShowDeviceHelp(v=>!v)}>{showDeviceHelp?'Ocultar ajuda com dispositivo':'Problemas para acessar neste dispositivo?'}</button>{showDeviceHelp&&<div className="aw-login-device-panel"><strong>Quando usar esta opção?</strong><p>Normalmente, basta entrar com seu e-mail e senha. O sistema identifica este aparelho automaticamente.</p><p>Se aparecer uma mensagem de dispositivo revogado, já cadastrado para outra pessoa ou limite atingido, peça ao administrador da empresa para liberar o acesso.</p><p><strong>Somente se você estiver configurando um novo aparelho ou navegador:</strong> crie uma nova identificação abaixo. Isso não remove bloqueios nem aumenta o limite do seu plano.</p><button className="secondary aw-login-new-device" type="button" onClick={()=>{if(!window.confirm('Criar uma nova identificação para este navegador? Use apenas em um aparelho novo. Pendências offline antigas podem ficar inacessíveis e um dispositivo revogado continuará bloqueado até liberação do administrador.'))return;const next=createOperationId();localStorage.setItem('atwash-device-id',next);setDeviceId(next);setShowDeviceHelp(false);setSessionNotice('Nova identificação criada neste navegador. Entre com seu e-mail e senha. Se o limite de dispositivos estiver atingido, solicite liberação ao administrador.')}}>Configurar como novo dispositivo</button></div>}</div><p className="aw-signup-entry">Ainda não é cliente? <a href="/cadastro">Conheça os planos e cadastre sua empresa</a></p></section></main>;
 const isAdmin=role==='Owner'||role==='Manager';
 const nav={view:screen,admin:isAdmin,write:role!=='Washer',go:(next:View)=>{setScreen(next);window.scrollTo(0,0)}};
 return <main className="centralShell"><header className="centralHeader"><button className="centralBrand" onClick={()=>nav.go('home')}>ATWash<span>Control</span></button><div className="aw-topbar-actions"><span className={online?'aw-topbar-online':'aw-topbar-offline'}>{online?'● Online':'● Offline'}</span><span className="aw-topbar-role">{role==='Owner'?'Proprietário':role==='Manager'?'Gerente':role==='Attendant'?'Atendente':'Lavador'}</span><button className="secondary" onClick={()=>{sessionStorage.removeItem('atwash-session');setToken('');setRole('');setScreen('home')}}>Sair</button></div></header>
 <Navigation {...nav}/>
 {screen==='home'||screen==='more'?<Central {...nav}/>:screen!=='dashboard'&&screen!=='admin'?<Atendimento key={screen} view={screen} token={token} customers={customers} vehicles={vehicles} services={services} products={products} orders={orders} branches={branches} flex={flex} reload={reload} onError={notifyError} canConfirmPix={isAdmin} canWrite={role!=='Washer'} online={online} onQueued={()=>setQueued(x=>x+1)}/>:isAdmin&&screen==='dashboard'?<Dashboard token={token} onError={notifyError}/>:isAdmin?<Admin token={token} role={role} services={services} products={products} reload={reload} onError={notifyError}/>:null}
 {showPending&&<section className="panel"><h2>Pendências offline</h2><p>Revise operações antes de descartá-las. Apenas mudanças de etapa podem ser descartadas aqui; cadastros dependentes são preservados.</p>{pendingItems.map(x=><div className="actions" key={x.id}><span>{x.description}</span>{x.kind==='status'&&<button className="secondary" onClick={()=>void discardStatus(x.id)}>Descartar etapa</button>}{x.kind==='order'&&<button className="secondary" disabled={!online||syncing} onClick={()=>void reviewPendingOrderPrice(x.id)}>Conferir preço</button>}</div>)}<button className="secondary" onClick={()=>setShowPending(false)}>Fechar</button></section>}
 {queued>0&& <footer><button className="secondary" onClick={()=>void reviewPending()}>Revisar pendências</button><button className="secondary" disabled={!online||syncing||queued===0} onClick={()=>{setSyncing(true);void syncPending(token).then(()=>reload(token)).catch(e=>notifyError('Conflito de sincronização: '+String(e))).finally(()=>setSyncing(false))}}>Sincronizar pendências ({queued})</button></footer>}</main>;
}
createRoot(document.getElementById('root')!).render(<DialogProvider>{window.location.pathname==='/platform'?<PlatformAdmin/>:window.location.pathname==='/cadastro'?<PublicSignup/>:window.location.pathname==='/'?<LandingPage/>:<App/>}</DialogProvider>);
