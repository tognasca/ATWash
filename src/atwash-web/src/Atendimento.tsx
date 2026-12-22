import Scanner from './Scanner';
import type {View} from './Central';
import {useEffect,useState} from 'react';
import {useDialog} from './Dialog';
import PaymentPanel from './PaymentPanel';
import {queueStatus,tenantFromToken,createOfflineCustomer,createOfflineVehicle,createOfflineOrder} from './offline';
import {api,currency,servicePrice,vehicleCategories,type Customer,type Vehicle,type Service,type Product,type Order,type Branch,type FlexSettings} from './api';
// Curated photographs of real detailing processes; each catalog category gets its own image.
// No generic car shots, repeated image fallback, or emoji placeholders.
const servicePhotos:{match:RegExp;url:string;position?:string}[]=[
 {match:/aspira[cç][aã]o|aspirar/,url:'/images/aspiracao.jpg',position:'center top'},
 {match:/higieniza[cç][aã]o interna|limpeza interna|bancos|estofad/,url:'/images/higienizacao-interna.jpg',position:'center bottom'},
 {match:/lavagem de motor|limpeza de motor|motor/,url:'/images/motor.jpg',position:'left bottom'},
 {match:/higieniza[cç][aã]o de ar|ar condicionado|ventila[cç][aã]o/,url:'/images/ar-condicionado.jpg',position:'left center'},
 {match:/poliment|cristaliza[cç][aã]o/,url:'/images/polimento.jpg',position:'center center'},
 {match:/enceramento|cera/,url:'/images/enceramento.jpg',position:'right bottom'},
 {match:/vitrifica[cç][aã]o|cer[aâ]mic/,url:'/images/vitrificacao.jpg'},
 {match:/revitaliza[cç][aã]o|pl[aá]stic/,url:'/images/plasticos.jpg',position:'right top'},
 {match:/lavagem completa|lavagem premium/,url:'/images/lavagem-completa.jpg',position:'left top'},
 {match:/lavagem simples|lavagem externa|lavar carro/,url:'/images/lavagem-simples.jpg'}
];
function servicePhoto(name:string){return servicePhotos.find(p=>p.match.test(name.trim().toLowerCase()))}
type Props={view:View;token:string;customers:Customer[];vehicles:Vehicle[];services:Service[];products:Product[];orders:Order[];branches:Branch[];flex:FlexSettings;reload:()=>Promise<void>;onError:(error:string)=>void;canConfirmPix:boolean;canWrite:boolean;online:boolean;onQueued:()=>void};
export default function Atendimento({view,token,customers,vehicles,services,products,orders:allOrders,branches,flex,reload,onError,canConfirmPix,canWrite,online,onQueued}:Props){
 const dialog=useDialog();
 const [lookupVehicle,setLookupVehicle]=useState<Vehicle|null>(null);
 const currentVehicles=lookupVehicle&&!vehicles.some(v=>v.id===lookupVehicle.id)?[lookupVehicle,...vehicles]:vehicles;
 const [vehicleCategory,setVehicleCategory]=useState<number|undefined>();
 const [branchId,setBranchId]=useState('');
 const [branchFilter,setBranchFilter]=useState('');
 const statusNames=[...flex.stageNames,'Entregue','Cancelado'];
 const cash=view==='cash'; const orders=allOrders.filter(o=>cash?o.status<4&&o.paymentStatus!==2:!branchFilter||o.branchId===branchFilter);
 const [employees,setEmployees]=useState<{id:string;name:string;isActive:boolean}[]>([]);
 useEffect(()=>{if(!online||view!=='orders')return;void api<typeof employees>('/employees',token).then(setEmployees).catch(()=>{})},[token,online]);
 const [query,setQuery]=useState('');
 const [detectedPlate,setDetectedPlate]=useState('');
 const [plateNotice,setPlateNotice]=useState('');
 async function searchPlate(){
  const normalized=detectedPlate.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalized)){onError('Confira a placa: informe 7 caracteres no padrão brasileiro.');return}
  setDetectedPlate(normalized);setQuery('');
  if(online){
   setBusy(true);
   try{
    const result=await api<{found:false}|{found:true;customer:Customer;vehicle:Vehicle}>('/vehicles/plate/'+normalized,token);
    if(result.found){
     setCustomer(result.customer);setVehicleId(result.vehicle.id);setLookupVehicle(result.vehicle);
     setChoosingVehicle(false);setCreatingCustomer(false);setPlate('');return;
    }
   }catch(error){onError(String(error));return}
   finally{setBusy(false)}
  }
  setPlate(normalized);
  const found=currentVehicles.find(v=>v.plate.replace(/[^A-Z0-9]/gi,'').toUpperCase()===normalized);
  const owner=found&&customers.find(x=>x.id===found.customerId);
  if(found&&owner){setPlate('');setCustomer(owner);setVehicleId(found.id);setChoosingVehicle(false);setCreatingCustomer(false);setPlateNotice('Veículo encontrado! Confira o cliente e escolha os serviços.')}
  else{setCustomer(null);setVehicleId('');setCreatingCustomer(false);setPlateNotice(online?'Placa não cadastrada. Escolha o cliente.':'Veículo ausente nos dados offline.')}
 }
 const [customer,setCustomer]=useState<Customer|null>(null);const [vehicleId,setVehicleId]=useState('');
 const [name,setName]=useState('');const [phone,setPhone]=useState('');const [plate,setPlate]=useState('');const [model,setModel]=useState('');
 const [selected,setSelected]=useState<string[]>([]);const [extra,setExtra]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);
 const [selectedProduct,setSelectedProduct]=useState<Record<string,string>>({});const [productQty,setProductQty]=useState<Record<string,string>>({});const [consume,setConsume]=useState<Record<string,boolean>>({});
 const [paymentOrderId,setPaymentOrderId]=useState<string|null>(null);
 // Each device remembers its preferred operational view without changing other tenants.
 const tenantKey=tenantFromToken(token);
 const filterKey='atwash:workboard:'+tenantKey;
 const readView=():{status:string;employee:string}=>{
  try{
   const value=JSON.parse(localStorage.getItem(filterKey)||'{}') as {status?:string;employee?:string};
   return {status:['active','all','0','1','2','3'].includes(value.status||'')?value.status!:'active',employee:value.employee||'all'};
  }catch{return {status:'active',employee:'all'}}
 };
 const [orderFilter,setOrderFilter]=useState(()=>readView().status);
 const [employeeFilter,setEmployeeFilter]=useState(()=>readView().employee);
 useEffect(()=>{try{localStorage.setItem(filterKey,JSON.stringify({status:orderFilter,employee:employeeFilter}))}catch{/* Storage may be unavailable on locked-down tablets. */}},[filterKey,orderFilter,employeeFilter]);
 const [orderQuery,setOrderQuery]=useState('');
 const [expandedOrder,setExpandedOrder]=useState<string|null>(null);
 const [catalogTab,setCatalogTab]=useState<'services'|'products'>('services');
 const [draftQty,setDraftQty]=useState<Record<string,string>>({});
 const [catalogSearch,setCatalogSearch]=useState('');
 const [creatingCustomer,setCreatingCustomer]=useState(false);
 const [choosingVehicle,setChoosingVehicle]=useState(false);
 const [cartOpen,setCartOpen]=useState(false);
 const [activeOrderId,setActiveOrderId]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 useEffect(()=>{if(notice){const timer=setTimeout(()=>setNotice(''),2400);return ()=>clearTimeout(timer)}},[notice]);
 async function run(fn:()=>Promise<unknown>){setBusy(true);setNotice('');onError('');try{await fn();await reload();setNotice('Salvo com sucesso.')}catch(e){onError(String(e))}finally{setBusy(false)}}
 async function advance(order:Order){
  if(online){await run(()=>api('/orders/'+order.id+'/status',token,'PATCH',{status:order.status+1}));return}
  await run(async()=>{await queueStatus(tenantFromToken(token),order.id,order.status,order.status+1);onQueued();dialog.show('Etapa registrada offline. Será enviada quando a conexão voltar.','info')});
 }
 const clientVehicles=currentVehicles.filter(v=>v.customerId===customer?.id);
 const paymentOrder=allOrders.find(o=>o.id===paymentOrderId);
 const draftServices=services.filter(s=>selected.includes(s.id));
 const draftTotal=draftServices.reduce((sum,s)=>sum+servicePrice(s,vehicleCategory),0);
 const activeOrder=allOrders.find(o=>o.id===activeOrderId);
 const visibleServices=services.filter(s=>s.name.toLowerCase().includes(catalogSearch.toLowerCase()));
 const visibleProducts=products.filter(p=>p.name.toLowerCase().includes(catalogSearch.toLowerCase()));
 const ready=!!customer&&!!vehicleId&&!choosingVehicle;
 const picking=view==='clients'||!!plate;
 const board=view==='orders'||cash;
 const visible=orders.filter(o=>matches(o)&&(cash||(
  (orderFilter==='all'||(orderFilter==='active'?o.status<4:o.status===Number(orderFilter)))&&
  (employeeFilter==='all'||(employeeFilter==='unassigned'?!o.employeeId:o.employeeId===employeeFilter)))));
 function matches(o:Order){
  const v=currentVehicles.find(v=>v.id===o.vehicleId);
  const c=customers.find(c=>c.id===v?.customerId);
  return [o.number,v?.plate,v?.model,c?.name].some(x=>String(x??'').toLowerCase().includes(orderQuery.trim().toLowerCase()));
 }
 return <>{notice&&<div className="flowNotice" role="status">{notice}</div>}{paymentOrder&&<div className="aw-payment-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setPaymentOrderId(null)}}><div className="aw-payment-dialog" role="dialog" aria-modal="true" aria-label={'Pagamento da comanda '+paymentOrder.number}><PaymentPanel key={paymentOrder.id} order={paymentOrder} token={token} onClose={()=>setPaymentOrderId(null)} onChanged={reload} onError={onError} canConfirmPix={canConfirmPix}/></div></div>}{!board&&<section className="aw-attendance">
 <h2>{activeOrder?'Comanda aberta':ready?'Atendimento':customer?'Veículo do cliente':picking?'Clientes':view==='scan'?'Escanear placa':view==='new'?'Novo veículo':'Consultar veículo'}</h2>
 {!online&&<p role="status" className="aw-notice">Modo offline: clientes, veículos, comandas e etapas de lavagem são salvos localmente. Produtos, serviços extras e pagamentos exigem conexão.</p>}
 <div className={ready?"aw-workspace":"flowStart"}>
 <div className="aw-left">
 <section className="aw-customer panel">
 <div className="aw-section-title"><h3>{customer?customer.name:picking?'Escolha o cliente':view==='new'?'Informe a placa para começar':'Buscar pela placa'}</h3>{customer&&<button type="button" className="secondary" onClick={()=>{setCustomer(null);setVehicleId('');setPlate('');setVehicleCategory(undefined);setChoosingVehicle(false);setDetectedPlate('');setPlateNotice('');setSelected([]);setActiveOrderId(null);setCatalogSearch('');setCatalogTab('services');setQuery('');setCreatingCustomer(false)}}>Trocar</button>}</div>
 {!customer?<>{!picking?<form className="flowPlate" onSubmit={e=>{e.preventDefault();searchPlate()}}>
 {view==='scan'&&!detectedPlate&&<Scanner accept={setDetectedPlate} correct={setDetectedPlate}/>}
 <label>Placa<input autoComplete="off" autoCapitalize="characters" maxLength={8} placeholder="ABC1D23" value={detectedPlate} onChange={e=>setDetectedPlate(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7))}/></label>
 <button disabled={busy||detectedPlate.length!==7}>{view==='new'?'Continuar':'Pesquisar placa'}</button>
 </form>:<>
 {plate&&<div className="flowResult"><strong>{plate}</strong> {plateNotice} <button className="secondary" onClick={()=>{setPlate('');setCreatingCustomer(false)}}>Corrigir</button></div>}
 {!creatingCustomer&&<label>Nome ou telefone<input type="search" aria-label="Encontrar cliente" placeholder="Buscar cliente" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
 {!creatingCustomer&&(view==="clients"||query.trim().length>=2)&&<div className="aw-customer-matches">{customers.filter(c=>c.name.toLowerCase().includes(query.toLowerCase())||c.phone?.includes(query)||currentVehicles.some(v=>v.customerId===c.id&&v.plate.replace(/[^a-z0-9]/gi,'').toLowerCase().includes(query.replace(/[^a-z0-9]/gi,'').toLowerCase()))).slice(0,12).map(c=><button key={c.id} type="button" className="aw-person-choice" onClick={()=>{setCustomer(c);const list=currentVehicles.filter(v=>v.customerId===c.id);setVehicleId(!plate&&list.length===1?list[0].id:'');setChoosingVehicle(!!plate||list.length!==1);setQuery('');setCreatingCustomer(false);setActiveOrderId(null)}}><span className="aw-person-avatar">👤</span><span><strong>{c.name}</strong><small>{currentVehicles.filter(v=>v.customerId===c.id).map(v=>v.plate).join(' · ')||c.phone||'Sem veículo'}</small></span><b>›</b></button>)}</div>}
 {canWrite&&<><button type="button" className="aw-new-person" onClick={()=>setCreatingCustomer(v=>!v)}>{creatingCustomer?'Fechar cadastro':'+ Cliente novo'}</button>
 {creatingCustomer&&<form className="aw-easy-form" onSubmit={e=>{e.preventDefault();void run(async()=>{const created=online?await api<{id:string}>('/customers',token,'POST',{name,phone}):await createOfflineCustomer(tenantFromToken(token),name,phone);setCustomer({id:created.id,name,phone});setChoosingVehicle(true);if(!online)onQueued();setName('');setPhone('');setCreatingCustomer(false)})}}><label>Nome do cliente<input required autoFocus placeholder="Nome" value={name} onChange={e=>setName(e.target.value)}/></label><label>Celular (opcional)<input inputMode="tel" placeholder="(11) 99999-9999" value={phone} onChange={e=>setPhone(e.target.value)}/></label><button disabled={busy||!name.trim()}>Salvar e continuar →</button></form>}</>}
 </>}
 </>:<>
 {vehicleId&&!choosingVehicle&&<div className="aw-vehicle-compact"><span>🚘 <strong>{currentVehicles.find(v=>v.id===vehicleId)?.plate}</strong> · {currentVehicles.find(v=>v.id===vehicleId)?.model}</span><button type="button" className="secondary" onClick={()=>{setChoosingVehicle(true);setSelected([]);setActiveOrderId(null);setCatalogSearch('');setCatalogTab('services');setVehicleCategory(undefined)}}>Trocar veículo</button></div>}
 {!plate&&(!vehicleId||choosingVehicle)&&<div className="aw-vehicle-choices">{clientVehicles.map(v=><button type="button" key={v.id} className={'aw-vehicle-choice '+(vehicleId===v.id?'aw-vehicle-active':'')} onClick={()=>{setVehicleId(v.id);setChoosingVehicle(false);setActiveOrderId(null)}}><span>🚘</span><strong>{v.plate}</strong><small>{v.model}</small><b>{vehicleId===v.id?'✓':'Selecionar'}</b></button>)}</div>}
 {canWrite&&!ready&&<details open={!!plate||!clientVehicles.length} className="aw-add-vehicle"><summary>Cadastrar veículo</summary><form className="aw-easy-form" onSubmit={e=>{e.preventDefault();void run(async()=>{const created=online?await api<{id:string}>('/vehicles',token,'POST',{customerId:customer.id,plate,model}):await createOfflineVehicle(tenantFromToken(token),customer.id,plate,model);setVehicleId(created.id);setChoosingVehicle(false);if(!online)onQueued();setPlate('');setModel('')})}}><label>Placa<input required autoCapitalize="characters" placeholder="ABC1D23" value={plate} onChange={e=>setPlate(e.target.value.toUpperCase())}/></label><label>Modelo<input required placeholder="Ex.: Gol branco" value={model} onChange={e=>setModel(e.target.value)}/></label><button disabled={busy}>Salvar veículo →</button></form></details>}
 </>}
 </section>
 {ready&&canWrite&&(!activeOrder||online&&products.length>0)&&<section className="panel aw-catalog">
 <div className="aw-section-title"><h3>{activeOrder?"Adicionar produtos":"Escolha os serviços"}</h3>{!activeOrder&&<span>{selected.length} selecionados</span>}</div>
{!activeOrder&& <label>Categoria do veículo<select value={vehicleCategory??''} onChange={e=>setVehicleCategory(e.target.value?Number(e.target.value):undefined)}><option value="">Preço padrão</option>{vehicleCategories.map(category=><option key={category.id} value={category.id}>{category.label}</option>)}</select></label>}

 <input className="aw-catalog-search" aria-label="Filtrar itens" placeholder="Pesquisar no catálogo..." value={catalogSearch} onChange={e=>setCatalogSearch(e.target.value)}/>
 {catalogTab==='services'&&flex.packages.some(item=>item.serviceIds.every(id=>services.some(service=>service.id===id)))&&<label>Adicionar pacote<select disabled={!canWrite} value="" onChange={e=>{
  const item=flex.packages.find(item=>item.name===e.target.value);
  if(item)setSelected(previous=>[...new Set([...previous,...item.serviceIds])]);
 }}><option value="">Selecione um pacote</option>{flex.packages.filter(item=>item.serviceIds.every(id=>services.some(service=>service.id===id))).map(item=><option key={item.name} value={item.name}>{item.name} — {currency(services.filter(service=>item.serviceIds.includes(service.id)).reduce((sum,service)=>sum+servicePrice(service,vehicleCategory),0))}</option>)}</select></label>}
 <div className="aw-service-grid">
 {catalogTab==='services'?visibleServices.map((s,i)=><button type="button" key={s.id} disabled={!canWrite} aria-pressed={selected.includes(s.id)} className={'aw-service-card '+(selected.includes(s.id)?'aw-selected':'')} onClick={()=>setSelected(old=>old.includes(s.id)?old.filter(id=>id!==s.id):[...old,s.id])}><span className={'aw-service-illustration aw-service-photo aw-ill-'+i%6} aria-hidden="true">{servicePhoto(s.name)&&<img loading="lazy" src={servicePhoto(s.name)!.url} style={{objectPosition:servicePhoto(s.name)!.position||'center'}} alt="" onError={e=>{e.currentTarget.style.display='none'}}/>}</span><span className="aw-service-body"><strong>{s.name}</strong><span className="aw-service-bottom"><b>{currency(servicePrice(s,vehicleCategory))}</b><span className="aw-add-icon">{selected.includes(s.id)?'✓':'+'}</span></span></span></button>):visibleProducts.map((p,i)=><article className="aw-service-card" key={p.id}><span className={'aw-service-illustration aw-ill-'+i%6} aria-hidden="true">{p.isSupply?'🧴':'📦'}</span><div className="aw-service-body"><strong>{p.name}</strong><small>Estoque: {p.stock} {p.unit}</small><span className="aw-service-bottom"><b>{currency(p.price)}</b></span><div className="aw-quantity"><input aria-label={'Quantidade '+p.name} inputMode="decimal" value={draftQty[p.id]??'1'} onChange={e=>setDraftQty(v=>({...v,[p.id]:e.target.value}))}/><button type="button" disabled={!canWrite||!online||!activeOrder||activeOrder.status>=4||activeOrder.paymentStatus!==0||busy} onClick={()=>void run(async()=>{if(!activeOrder)throw new Error('Selecione uma comanda em andamento.');const quantity=Number((draftQty[p.id]??'1').replace(',','.'));if(!Number.isFinite(quantity)||quantity<=0)throw new Error('Quantidade inválida');await api('/orders/'+activeOrder.id+'/products',token,'POST',{productId:p.id,quantity,isConsumption:false})})}>+ Adicionar</button></div></div></article>)}
 </div>
 {activeOrder&&!visibleProducts.length&&<p>Nenhum produto encontrado.</p>}
 </section>}
 </div>
{ready&&canWrite&&(!!selected.length||!!activeOrder)&&<> <aside className={'aw-cart panel '+(cartOpen?'aw-cart-open':'')} id="aw-cart">
 <div className="aw-section-title"><h3>{activeOrder?'Comanda #'+activeOrder.number:'Nova comanda'}</h3><button type="button" className="secondary aw-cart-close" onClick={()=>setCartOpen(false)}>Fechar</button></div>
 {customer&&<div className="aw-cart-customer"><strong>{customer.name}</strong><span>{currentVehicles.find(v=>v.id===vehicleId)?.plate||'Selecione o veículo'}</span></div>}
 {activeOrder?<><div className="aw-cart-line"><strong>Comanda em andamento</strong><span>{statusNames[activeOrder.status]||'—'}</span></div><div className="aw-cart-total"><span>Total atual</span><strong>{currency(activeOrder.total)}</strong></div><button type="button" className="aw-checkout" disabled={!online||!canWrite||activeOrder.status>=4} onClick={()=>{setPaymentOrderId(activeOrder.id);setCartOpen(false)}}>Receber / fechar</button><button type="button" className="secondary" onClick={()=>{setActiveOrderId(null);setCatalogSearch('');setCatalogTab('services');setCartOpen(false);setSelected([]);}}>Nova comanda</button></>:<>{branches.length>0&&<label>Unidade<select value={branchId} onChange={e=>setBranchId(e.target.value)}><option value="">Sem unidade</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}<div className="aw-cart-items">{draftServices.length?draftServices.map(s=><div className="aw-cart-line" key={s.id}><span>{s.name}</span><strong>{currency(servicePrice(s,vehicleCategory))}</strong><button type="button" className="aw-remove" aria-label={'Remover '+s.name} onClick={()=>setSelected(v=>v.filter(id=>id!==s.id))}>×</button></div>):<div className="aw-empty">Nenhum serviço selecionado</div>}</div><div className="aw-cart-total"><span>Total</span><strong>{currency(draftTotal)}</strong></div><button type="button" className="aw-checkout" disabled={busy||!canWrite||!vehicleId||selected.length===0} onClick={()=>void run(async()=>{if(!vehicleId||selected.length===0)throw new Error('Selecione veículo e serviços');const result=online?await api<{id:string}>('/orders',token,'POST',{vehicleId,serviceIds:selected,branchId:branchId||undefined,vehicleCategory,expectedTotal:Math.round(draftTotal*100)/100}):await createOfflineOrder(tenantFromToken(token),vehicleId,selected,branchId||undefined,vehicleCategory);setSelected([]);setActiveOrderId(result.id);setCatalogSearch('');setCatalogTab('products');setCartOpen(true);if(!online)onQueued()})}>Abrir comanda · {currency(draftTotal)}</button></>}
 <div className="aw-cart-footer">O número da comanda é gerado automaticamente.</div>
 </aside></>}
 </div>
{ready&&canWrite&&(!!selected.length||!!activeOrder)&& <button type="button" className="aw-mobile-cart" onClick={()=>setCartOpen(v=>!v)}>{cartOpen?'Voltar aos itens':'Revisar comanda'} <strong>{currency(activeOrder?.total??draftTotal)}</strong></button>}
 </section>}
{board&&<> <section className="panel aw-orders-section">
 <div className="aw-section-title"><h2>{cash?'Receber pagamento':'Comandas'}</h2><strong>{visible.length} {cash?'a receber':'na lista'}</strong></div>
 <input aria-label="Pesquisar comandas" placeholder="Buscar placa, cliente ou número..." value={orderQuery} onChange={e=>setOrderQuery(e.target.value)}/>
{!cash&&<> <div className="aw-order-filters">{[{id:'active',name:'Em aberto'},...flex.stageNames.map((name,index)=>({id:String(index),name})),{id:'all',name:'Todas'}].map(f=><button key={f.id} type="button" className={orderFilter===f.id?'':'secondary'} aria-pressed={orderFilter===f.id} onClick={()=>setOrderFilter(f.id)}>{f.name}</button>)}</div>
<details className="flowFold"><summary>Unidade e responsável</summary> <label className="aw-search-label">Unidade<select value={branchFilter} onChange={e=>setBranchFilter(e.target.value)}><option value="">Todas as unidades</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
 <label className="aw-search-label">Responsável pela lavagem<select aria-label="Filtrar comandas por funcionário" value={employeeFilter} onChange={e=>setEmployeeFilter(e.target.value)}><option value="all">Todos os funcionários</option><option value="unassigned">Sem responsável</option>{employees.filter(e=>e.isActive).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label></details></>}
 <div className="aw-order-grid">
 {visible.map(o=>{
  const v=currentVehicles.find(v=>v.id===o.vehicleId);const cl=customers.find(c=>c.id===v?.customerId);
  const employee=employees.find(e=>e.id===o.employeeId);
  const expanded=expandedOrder===o.id;
  const statusLabel=statusNames[o.status]||'Desconhecido';
  return <article className="aw-order-card" key={o.id}>
   <div className="aw-order-top"><strong>Comanda #{o.number}</strong><span className={'aw-status aw-status-'+o.status}>{statusLabel}</span></div>
   <div className="aw-order-summary"><div className="aw-order-car" aria-hidden="true">🚘</div><div className="aw-order-ident"><strong>{v?.plate||'Veículo não encontrado'}</strong><span>{v?.model||'Modelo não informado'}</span><small>{cl?.name||'Cliente não encontrado'}</small></div><strong className="aw-order-price">{currency(o.total)}</strong></div>
{!cash&&   <div className="aw-order-employee"><span>👤 {employee?.name||'Sem responsável'}</span><button type="button" className="secondary" aria-expanded={expanded} onClick={()=>setExpandedOrder(expanded?null:o.id)}>{expanded?'Ocultar detalhes':'Ver detalhes'}</button></div>}
   {expanded&&<div className="aw-order-details">
    <label>Funcionário responsável<select aria-label={'Responsável '+o.number} disabled={!canWrite||!online||o.status>=4||busy} value={o.employeeId||''} onChange={e=>void run(()=>api('/orders/'+o.id+'/employee',token,'PUT',{employeeId:e.target.value||null}))}><option value="">Sem responsável</option>{employees.filter(e=>e.isActive||e.id===o.employeeId).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
    {canWrite&&o.status<4&&o.paymentStatus===0&&<><label>Adicionar serviço extra<div className="aw-detail-action"><select aria-label={'Serviço extra '+o.number} value={extra[o.id]||''} onChange={e=>setExtra(old=>({...old,[o.id]:e.target.value}))}><option value="">Selecione um serviço</option>{services.map(s=><option key={s.id} value={s.id}>{s.name} — {currency(servicePrice(s,o.vehicleCategory))}</option>)}</select><button type="button" disabled={busy||!online||!extra[o.id]} onClick={()=>void run(async()=>{await api('/orders/'+o.id+'/services',token,'POST',{serviceId:extra[o.id]});setExtra(old=>({...old,[o.id]:''}))})}>Adicionar</button></div></label>
    <label>Adicionar produto ou insumo<select aria-label={'Produto '+o.number} value={selectedProduct[o.id]||''} onChange={e=>setSelectedProduct(x=>({...x,[o.id]:e.target.value}))}><option value="">Selecione um produto</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} — {currency(p.price)} · saldo {p.stock}</option>)}</select></label>
    <div className="aw-detail-action"><input aria-label={'Quantidade '+o.number} inputMode="decimal" placeholder="Quantidade" value={productQty[o.id]??'1'} onChange={e=>setProductQty(x=>({...x,[o.id]:e.target.value}))}/><button type="button" disabled={busy||!online||!selectedProduct[o.id]} onClick={()=>void run(async()=>{const quantity=Number((productQty[o.id]??'1').replace(',','.'));if(!Number.isFinite(quantity)||quantity<=0)throw new Error('Quantidade inválida');await api('/orders/'+o.id+'/products',token,'POST',{productId:selectedProduct[o.id],quantity,isConsumption:!!consume[o.id]});setSelectedProduct(x=>({...x,[o.id]:''}))})}>Adicionar</button></div>
    {canConfirmPix&&<label className="aw-check-label"><input type="checkbox" checked={!!consume[o.id]} onChange={e=>setConsume(x=>({...x,[o.id]:e.target.checked}))}/>Utilizado como insumo</label>}
    </>}
    {o.paymentStatus===2&&<p>Pagamento confirmado.</p>}
   </div>}
   {canWrite&&o.status<4&&<div className="aw-order-actions">
    {!cash&&o.status<3&&<button type="button" className="aw-order-primary" disabled={busy} onClick={()=>void advance(o)}>Avançar para {statusNames[o.status+1]}</button>}
    <button type="button" className={o.status===3?'aw-order-primary':'secondary aw-order-pay'} disabled={!online||busy} onClick={()=>setPaymentOrderId(o.id)}>{o.paymentStatus===2?'Ver pagamento':'Receber pagamento'}</button>
   </div>}
  </article>;
 })}
 </div>
 {!visible.length&&<p className="aw-empty">{cash?'Nenhuma cobrança encontrada.':'Nenhuma comanda encontrada.'}</p>}
 </section></>}</>;
}
