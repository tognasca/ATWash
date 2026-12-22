import {useEffect,useRef,useState} from 'react';
import type {Worker} from 'tesseract.js';
export const clean=(v:string)=>v.toUpperCase().replace(/[^A-Z0-9]/g,'');
export const valid=(v:string)=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(v);

export default function Scanner(props:{accept:(plate:string)=>void;correct:(plate:string)=>void}){
 const video=useRef<HTMLVideoElement>(null);
 const manual=useRef<(file?:File)=>void>(()=>{});
 const [notice,message]=useState('Enquadre apenas os caracteres da placa.');
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const callbacks=useRef(props);
 callbacks.current=props;
 useEffect(()=>{
  let closed=false,working=false,paused=false,previous='',timer=0;
  let stream:MediaStream|undefined,worker:Worker|undefined;
  const player=video.current!;
  function stop(){stream?.getTracks().forEach(track=>track.stop());clearTimeout(timer)}
  async function read(auto:boolean,file?:File){
   if(closed||working||auto&&paused)return;
   working=true;setBusy(true);
   let bitmap:ImageBitmap|undefined;
   try{
    if(file){
     if(file.size>12582912)throw Error();
     bitmap=await createImageBitmap(file);
    }
    const width=bitmap?.width??player.videoWidth,height=bitmap?.height??player.videoHeight;
    if(!width||!height)return;
    const canvas=document.createElement('canvas');
    const crop=bitmap?width:Math.min(width,height*2)*.86;
    const h=bitmap?height:crop/4;
    canvas.width=bitmap?Math.min(width,1400,height?1600*width/height:width):700;
    canvas.height=Math.round(canvas.width*h/crop);
    const ctx=canvas.getContext('2d')!;
    ctx.filter='grayscale(1) contrast(1.5)';
    ctx.drawImage(bitmap??player,(width-crop)/2,(height-h)/2,crop,h,0,0,canvas.width,canvas.height);
    const {createWorker,PSM}=await import('tesseract.js');
    if(closed)return;
    if(!worker){
     worker=await createWorker('eng',1,{workerPath:'/ocr/worker.min.js',corePath:location.origin+'/ocr/tesseract-core-lstm.wasm.js',langPath:location.origin+'/ocr',workerBlobURL:false});
     if(closed){void worker.terminate();return}
    }
    await worker.setParameters({tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',tessedit_pageseg_mode:bitmap&&height>width*.5?PSM.AUTO:PSM.SINGLE_LINE});
    const {data}=await worker.recognize(canvas);
    if(closed)return;
    const candidates=data.text.split('\n').map(clean).filter(valid);
    const plate=candidates.length===1?candidates[0]:'';
    if(plate&&data.confidence>=80&&(!auto||previous===plate)){
     paused=true;stop();setReady(false);callbacks.current.accept(plate);
    }else if(!auto||plate&&data.confidence<80){
     paused=true;callbacks.current.correct(plate||clean(data.text).slice(0,7));message('Confira a leitura ou corrija a placa abaixo.');
    }else{
     previous=plate;message(plate?'Confirmando '+plate+'…':'Centralize a placa ou toque em Capturar.');
    }
   }catch{
    paused=true;if(!closed)message('Falha na leitura. Tente outra foto de até 12 MB ou digite a placa.');
   }finally{
    bitmap?.close();working=false;
    if(!closed){setBusy(false);if(!paused)timer=window.setTimeout(()=>void read(true),900)}
   }
  }
  manual.current=file=>{clearTimeout(timer);void read(false,file)};
  async function start(){
   if(!isSecureContext||!navigator.mediaDevices?.getUserMedia){message('Câmera ao vivo requer HTTPS e navegador compatível. Use uma foto ou digite a placa.');return}
   try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
    if(closed){stop();return}
    player.srcObject=stream;await player.play();
    if(!closed){setReady(true);timer=window.setTimeout(()=>void read(true),700)}
   }catch{stop();if(!closed)message('Câmera indisponível. Verifique a permissão ou escolha uma foto.')}
  }
  void start();
  return ()=>{closed=true;stop();void worker?.terminate()};
 },[]);
 return <div className="reader">
  <div hidden={!ready}><video ref={video} muted playsInline/><i/></div>
  <p role="status">{busy?'Lendo placa…':notice}</p>
  {ready&&<button disabled={busy} onClick={()=>manual.current()}>Capturar</button>}
  <label className="upload">Usar foto<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)manual.current(f);e.target.value=''}}/></label>
 </div>
}
