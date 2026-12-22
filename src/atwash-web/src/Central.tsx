import {Camera,Search,CarFront,ClipboardList,Wallet,Users,ChartColumn,House,Ellipsis,ScanLine,Settings} from 'lucide-react';

export type View='home'|'scan'|'lookup'|'new'|'orders'|'cash'|'clients'|'work'|'more'|'admin'|'dashboard';
type Props={view:View;go:(v:View)=>void;admin:boolean;write:boolean};
const actions=[
 ['lookup','Consultar veículo','Buscar pela placa',Search],
 ['new','Novo veículo','Cadastrar pela placa',CarFront],
 ['orders','Comandas','Acompanhar serviços',ClipboardList],
 ['cash','Receber pagamento','Finalizar atendimento',Wallet],
 ['clients','Clientes','Consultar e cadastrar',Users],
 ['dashboard','Dashboard','Resultados do dia',ChartColumn],
 ['admin','Administração','Equipe, estoque e ajustes',Settings]
] as const;
export function Navigation({view,go,admin,write}:Props){
 const buttons=[['home','Início',House],['orders','Comandas',ClipboardList],['scan','Placa',ScanLine],['cash','Caixa',Wallet],['more','Mais',Ellipsis]] as const;
 return <nav className="deskNav">{buttons.filter(([id])=>write||id!=="cash").map(([id,label,Icon])=><button key={id} aria-current={view===id?'page':undefined} onClick={()=>go(id)}><Icon size={21}/>{label}</button>)}
 {admin&&<button className="deskOnly" onClick={()=>go('admin')}><Settings size={21}/>Administração</button>}</nav>
}
export function Central({view,go,admin,write}:Props){
 return <section className="central">
 <h2>{view==='home'?'Central de atendimento':'Mais opções'}</h2>
 {view==='home'&&<><p>O que deseja fazer?</p>
 <button className="heroScan" onClick={()=>go('scan')}><Camera size={32}/><span>Escanear placa<small>Fotografe para iniciar o atendimento</small></span></button></>}
 <div>{actions.filter(([id])=>(id!=='admin'||view==='more')&&(admin||!['admin','dashboard'].includes(id))&&(write||!['new','cash'].includes(id))).map(([id,title,info,Icon])=>
 <button key={id} onClick={()=>go(id)}><Icon size={25}/>{title}<small>{info}</small></button>)}</div>
 </section>
}
