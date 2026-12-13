import { useEffect, useRef, useState } from 'react';
import AudioRecorder from './components/shared/AudioRecorder';
import AudioUploader from './components/shared/AudioUploader';
import './App.css';

const sample = {
  transcription: {text:'En la reunión de hoy acordamos abrir la prueba el martes. Julia va a preparar tres grabaciones y Marco revisará los resultados el viernes. Antes de invitar al equipo, pidamos permiso para usar los audios.'},
  summary: {titulo:'Prueba con el equipo', resumen:'El martes empieza la prueba. El equipo revisará los resultados el viernes.', puntos_clave:['Julia preparará tres grabaciones.','Marco revisará los resultados el viernes.','Pedir permiso antes de usar los audios.']},
  sample:true
};
const base = import.meta.env.VITE_API_URL || (import.meta.env.DEV?'http://localhost:5000':'');
const live = Boolean(import.meta.env.DEV || (import.meta.env.VITE_ENABLE_LIVE==='true' && base.startsWith('https://')));
function SaveAudio({file}){
  const [url,setUrl]=useState('');
  useEffect(()=>{
    if(!file)return;
    const local=URL.createObjectURL(file);
    setUrl(local);
    return ()=>URL.revokeObjectURL(local);
  },[file]);
  return url?<div className="local-audio"><audio controls src={url}/><a download={file.name} href={url}>Guardar audio</a></div>:null;
}
function Notebook({file,onFinish}){
  function finish(e){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const title=form.get('title').trim()||'Notas de trabajo';
    const intro=form.get('notes').trim();
    if(!intro)return;
    const points=form.get('actions').split('\n').map(line=>line.trim()).filter(Boolean);
    onFinish({manual:true,summary:{titulo:title,resumen:intro,puntos_clave:points},transcription:{text:intro}});
  }
  return <form className="notebook" onSubmit={finish}>
    {file && <SaveAudio file={file}/>}
    <label>Título<input name="title" maxLength={140} placeholder="Reunión de equipo"/></label>
    <label>Notas<textarea name="notes" required maxLength={8000} rows={5} placeholder="Escribe las ideas principales" onChange={e=>e.target.setCustomValidity(e.target.value.trim()?'':'Escribe una nota')}/></label>
    <label>Acuerdos opcionales<textarea name="actions" rows={3} maxLength={4000} placeholder="Un acuerdo por línea"/></label>
    <button>Preparar correo</button>
  </form>;
}
export default function App(){
  const [file,setFile]=useState(null);
  const [mode,setMode]=useState('home');
  const [result,setResult]=useState(null);
  const [email,setEmail]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [tab,setTab]=useState('Resumen');
  const active=useRef(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  function open(next){
    active.current?.abort();
    active.current=null;
    setFile(null);setMode(next);setError('');setBusy(false);setResult(null);setEmail('');setTab('Resumen');
  }
  function show(data){
    const s=data.summary;
    const title=s.titulo || s.title || 'Nota de voz';
    const intro=s.resumen || s.summary || '';
    const points=s.puntos_clave || s.key_points || [];
    if(typeof title!=='string'||typeof intro!=='string'||!Array.isArray(points)||points.some(x=>typeof x!=='string')||typeof data.transcription?.text!=='string')throw new Error();
    setResult({title,intro,points,text:data.transcription.text,sample:data.sample,manual:data.manual});
    setEmail('Asunto: '+title+'\n\n'+intro+'\n\n'+points.map(x=>'• '+x).join('\n'));
    setTab(data.manual||mode==='email'?'Correo':'Resumen');
    setMode('result');setError('');
  }
  async function process(file){
    if(active.current)return;
    if(!file.size||file.size>49*1024*1024){setError('Elige un archivo con audio de menos de 49 MB.');return}
    if(!live){setFile(file);setMode('write');setError('');return}
    const controller=new AbortController();
    active.current=controller;
    const timeout=setTimeout(()=>controller.abort(),90000);
    setBusy(true);setError('');
    try{
      if(!base || (!import.meta.env.DEV && !base.startsWith('https://')))throw new Error();
      const body=new FormData();
      body.append('audio',file);
      const response=await fetch(base+'/analyze',{method:'POST',signal:controller.signal,body,redirect:'error'});
      if(!response.ok)throw new Error();
      const data=await response.json();
      if(!data.success) throw new Error();
      if(active.current===controller)show(data);
    }catch{
      if(active.current===controller)setError('No se pudo procesar el audio. Conserva el original y vuelve a intentar o abre el ejemplo.');
    }finally{
      clearTimeout(timeout);
      if(active.current===controller){active.current=null;setBusy(false)}
    }
  }
  const home=()=>open('home');
  return <main className="notes">
    <header><button onClick={home} className="brand">VoiceNotes<span>.AI</span></button>
    {mode!=='home' && <button onClick={home}>Volver al inicio</button>}</header>
    {mode==='home' ? <section className="studio">
      <div><h1>De la voz a los acuerdos</h1><p>{live?'Graba una idea y revisa la transcripción, los acuerdos y el correo.':'Escucha tu audio, toma notas y prepara un correo en este dispositivo. La transcripción automática está en pausa.'}</p>
      <div className="actions"><button onClick={()=>open('record')}>Grabar nota</button><button className="alt" onClick={()=>open('upload')}>Subir audio</button></div>
      <button className="quiet" onClick={()=>open(live?'email':'write')}>{live?'Dictar un correo':'Escribir sin audio'}</button></div>
      <aside><strong>Nota de ejemplo</strong>
        <div className="wave" aria-hidden="true">{Array.from({length:64},(_,i)=><i key={i} style={{height:12+Math.abs(Math.sin(i*.42)*Math.cos(i*.13))*86+'%'}}/>)}</div>
        <p>“En la reunión de hoy acordamos abrir la prueba el martes…”</p>
        <button onClick={()=>show(sample)}>Abrir ejemplo</button>
      </aside></section>
    :mode==='write'?<article>
      <h1>Mis notas</h1>
      <p>El audio y las notas se quedan en esta pestaña. Guarda una copia antes de salir.</p>
      <Notebook file={file} onFinish={show}/>
    </article>:mode==='result' && result ? <article>
      {result.sample && <small>Ejemplo ficticio · Sin grabación</small>}
      {result.manual && <small>Notas escritas en este dispositivo</small>}
      {result.manual && file && <SaveAudio file={file}/>}
      <h1>{result.title}</h1>
      <nav>{(result.manual?['Resumen','Correo']:['Resumen','Transcripción','Correo']).map(x=><button key={x} aria-pressed={tab===x} onClick={()=>setTab(x)}>{x}</button>)}</nav>
      {tab==='Resumen'? <><p>{result.intro}</p>{result.points.length>0 && <h2>Puntos clave</h2>}<ul>{result.points.map((point,i)=><li key={i}>{point}</li>)}</ul></>:
      tab==='Transcripción'? <p>{result.text}</p>:<><textarea aria-label="Borrador de correo" rows="10" value={email} onChange={e=>setEmail(e.target.value)}/><div className="print">{email}</div>
      <button className="alt" onClick={async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(email);b.textContent='Copiado'}catch{setError('Selecciona el texto del borrador para copiarlo.')}}}>Copiar correo</button></>}
      <button onClick={()=>window.print()}>Imprimir o guardar PDF</button>
    </article>:<article>
      <h1>{mode==='record'?'Grabar nota':mode==='email'?'Dictar un correo':'Subir audio'}</h1>
      <p>{live?'El audio se envía al servicio de transcripción al confirmar. Usa solo grabaciones con permiso.':'El audio se reproduce aquí. Puedes escucharlo mientras escribes tus notas.'}</p>
      {busy?<p role="status">Procesando el audio…</p>:mode==='upload'?<AudioUploader onFileSelect={process} live={live}/>:<AudioRecorder onRecordingComplete={process} live={live}/>}
    </article>}
    {error && <section role="alert"><p>{error}</p>{mode!=='result' && <button onClick={()=>show(sample)}>Abrir ejemplo</button>}</section>}
  </main>;
}
