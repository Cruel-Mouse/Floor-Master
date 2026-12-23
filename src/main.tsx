import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Plus, Trash2, RotateCcw, WandSparkles, Download, MoveLeft, MoveRight, MoveUp, MoveDown } from 'lucide-react';
import './style.css';
import { intersectionAreaWithRectangle, polygonArea } from './geometry';

type Pt={x:number;y:number};
type Room={id:string;name:string;points:Pt[]};
const initial:Room[]=[
 {id:'hall',name:'Прихожая',points:[{x:0,y:0},{x:4300,y:0},{x:4300,y:3883},{x:0,y:3883}]},
 {id:'living',name:'Гостиная',points:[{x:4300,y:0},{x:7230,y:0},{x:7230,y:6006},{x:4300,y:6006}]}
];
const area=(p:Pt[])=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y},0)/2);
const inside=(p:Pt,q:Pt[])=>{let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))c=!c;}return c};
function App(){
 const [rooms,setRooms]=useState(initial),[selected,setSelected]=useState('hall');
 const [L,setL]=useState(605),[W,setW]=useState(127),[angle,setAngle]=useState(45),[ox,setOx]=useState(0),[oy,setOy]=useState(0),[minCut,setMinCut]=useState(50);
 const [tab,setTab]=useState<'plan'|'boards'|'report'>('plan');
 const [project,setProject]=useState('Мой объект');
 const room=rooms.find(r=>r.id===selected)??rooms[0];
 const all=rooms.flatMap(r=>r.points), minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x)),minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y));
 const center={x:(minX+maxX)/2,y:(minY+maxY)/2};
 const rad=angle*Math.PI/180, c=Math.cos(rad),s=Math.sin(rad);
 const rot=(p:Pt)=>({x:center.x+(p.x-center.x)*c+(p.y-center.y)*s,y:center.y-(p.x-center.x)*s+(p.y-center.y)*c});
 const unrot=(p:Pt)=>({x:center.x+(p.x-center.x)*c-(p.y-center.y)*s,y:center.y+(p.x-center.x)*s+(p.y-center.y)*c});
 const local=rooms.map(r=>({...r,points:r.points.map(rot)}));
 const b=local.flatMap(r=>r.points), lx=Math.min(...b.map(p=>p.x)),hx=Math.max(...b.map(p=>p.x)),ly=Math.min(...b.map(p=>p.y)),hy=Math.max(...b.map(p=>p.y));
 const span=Math.max(hx-lx,hy-ly,1000), scale=650/span, pad=45;
 const oxv=ox,oyv=oy;
 const boards=useMemo(()=>{
   const out:{id:number;type:'A'|'B';pts:Pt[];cx:number;cy:number;cut:boolean;visible:boolean}[]=[];
   const i0=Math.floor((lx+ly-oxv-oyv-2*L-W)/(2*W))-2,i1=Math.ceil((hx+hy-oxv-oyv)/(2*W))+2;
   const j0=Math.floor((lx-hy-oxv+oyv-L)/(2*L))-2,j1=Math.ceil((hx-ly-oxv+oyv+L+W)/(2*L))+2;
   let id=0;
   for(let i=Math.max(-120,i0);i<=Math.min(120,i1);i++)for(let j=Math.max(-80,j0);j<=Math.min(80,j1);j++){
     const x=oxv+i*W+j*L,y=oyv+i*W-j*L;
     for(const q of [{type:'A' as const,pts:[{x,y},{x:x+L,y},{x:x+L,y:y+W},{x,y:y+W}]},{type:'B' as const,pts:[{x,y:y+W},{x:x+W,y:y+W},{x:x+W,y:y+W+L},{x,y:y+W+L}]}]){
       const cx=q.pts.reduce((a,p)=>a+p.x,0)/4,cy=q.pts.reduce((a,p)=>a+p.y,0)/4;
       const boardArea = polygonArea(q.pts);
       const coveredArea = local.reduce((sum,r)=>sum+intersectionAreaWithRectangle(r.points,q.pts),0);
       const visible = coveredArea > Math.max(1, boardArea * 1e-8);
       if(visible){id++;out.push({id,type:q.type,pts:q.pts,cx,cy,cut:coveredArea < boardArea - Math.max(1, boardArea * 1e-6),visible:true});}
     }
   }
   return out;
 },[local,L,W,oxv,oyv,lx,hx,ly,hy]);
 const stats={total:boards.length,A:boards.filter(x=>x.type==='A').length,B:boards.filter(x=>x.type==='B').length,cuts:boards.filter(x=>x.cut).length,area:rooms.reduce((s,r)=>s+area(r.points),0)/1e6};
 const view=(p:Pt)=>({x:pad+(p.x-lx)*scale,y:pad+(p.y-ly)*scale});
 const poly=(pts:Pt[])=>pts.map(p=>{const v=view(p);return `${v.x},${v.y}`}).join(' ');
 const svgW=pad*2+(hx-lx)*scale,svgH=pad*2+(hy-ly)*scale;
 function addRoom(){const id='room'+Date.now(),x=maxX+250;setRooms([...rooms,{id,name:'Комната '+(rooms.length+1),points:[{x,y:minY},{x:x+3000,y:minY},{x:x+3000,y:minY+3000},{x,y:minY+3000}]}]);setSelected(id)}
 function addProtrusion(){const idx=0;const p=room.points; if(p.length!==4){alert('Для текущего прототипа выступ добавляется к прямоугольной комнате.');return} const a=p[idx],b=p[(idx+1)%4],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};const depth=220,width=900;let pts=[...p.slice(0,idx+1),{x:mid.x-width/2,y:mid.y},{x:mid.x-width/2,y:mid.y+depth},{x:mid.x+width/2,y:mid.y+depth},{x:mid.x+width/2,y:mid.y},...p.slice(idx+1)];setRooms(rooms.map(r=>r.id===selected?{...r,points:pts}:r))}
 function move(dx:number,dy:number){setOx(ox+dx);setOy(oy+dy)}
 function optimize(){const candidates=[] as {x:number;y:number;score:number}[];for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){const x=ox+i*L/4,y=oy+j*W/4;const penalty=Math.abs((x%L))+Math.abs(y%W);candidates.push({x,y,score:penalty})}candidates.sort((a,b)=>a.score-b.score);setOx(candidates[0].x);setOy(candidates[0].y)}
 function exportJSON(){const data={version:'1.0-web-alpha',project,rooms,plank:{length:L,width:W},direction:angle,origin:{x:ox,y:oy},minimumCut:mm(minCut)};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='FloorMaster-project.json';a.click();URL.revokeObjectURL(a.href)}
 return <div className="shell">
  <header><div className="brand"><div className="mark">F</div><div><b>FloorMaster</b><small>WEB · ПЛАНИРОВЩИК ПОКРЫТИЙ</small></div></div><input className="project" value={project} onChange={e=>setProject(e.target.value)}/><div className="headright"><span className="status">● Локальный проект</span><button className="primary" onClick={exportJSON}><Download size={16}/> Экспорт проекта</button></div></header>
  <div className="tabs"><button className={tab==='plan'?'active':''} onClick={()=>setTab('plan')}>План помещения</button><button className={tab==='boards'?'active':''} onClick={()=>setTab('boards')}>Раскладка досок</button><button className={tab==='report'?'active':''} onClick={()=>setTab('report')}>Ведомость</button></div>
  <main><aside>
   <section><div className="sectiontitle">ПОМЕЩЕНИЯ <button className="iconbtn" onClick={addRoom}><Plus size={16}/></button></div>
    {rooms.map(r=><button key={r.id} className={'roomitem '+(r.id===selected?'sel':'')} onClick={()=>setSelected(r.id)}><span className="roomdot"/><span>{r.name}</span><small>{(area(r.points)/1e6).toFixed(2)} м²</small>{rooms.length>1&&<span className="delete" onClick={e=>{e.stopPropagation();setRooms(rooms.filter(x=>x.id!==r.id));if(selected===r.id)setSelected(rooms.find(x=>x.id!==r.id)!.id)}}><Trash2 size={14}/></span>}</button>)}
    <button className="outline full" onClick={addProtrusion}>＋ Добавить выступ к стене</button>
   </section>
   <section><div className="sectiontitle">ПАРАМЕТРЫ ДОСКИ</div><label>Длина, мм<input type="number" value={L} onChange={e=>setL(Math.max(50,+e.target.value))}/></label><label>Ширина, мм<input type="number" value={W} onChange={e=>setW(Math.max(20,+e.target.value))}/></label><label>Угол укладки<input type="number" value={angle} onChange={e=>setAngle(+e.target.value)}/></label><label>Минимальный рез, мм <b>{minCut}</b><input type="range" min="10" max="200" step="5" value={minCut} onChange={e=>setMinCut(+e.target.value)}/></label></section>
   <section><div className="sectiontitle">СДВИГ РИСУНКА</div><div className="movegrid"><button onClick={()=>move(0,-W/4)}><MoveUp/></button><button onClick={()=>move(-L/4,0)}><MoveLeft/></button><button onClick={()=>move(0,W/4)}><MoveDown/></button><button onClick={()=>move(L/4,0)}><MoveRight/></button></div><button className="outline full" onClick={()=>{setOx(0);setOy(0)}}><RotateCcw size={14}/> Сбросить сдвиг</button><button className="primary full" onClick={optimize}><WandSparkles size={15}/> Оптимизировать начало</button></section>
  </aside>
  <article><div className="canvasbar"><div><b>{tab==='plan'?'План помещений':tab==='boards'?'Раскладка паркетной доски':'Ведомость материалов'}</b><small>Размеры в миллиметрах · масштаб автоматически</small></div><span className="legend"><i className="a"/> Доска A <i className="b"/> Доска B</span></div>
   {tab!=='report'?<div className="canvas"><svg viewBox={`0 0 ${Math.max(500,svgW)} ${Math.max(400,svgH)}`}><defs>{rooms.map(r=><clipPath id={'clip-'+r.id} key={r.id}><polygon points={poly(r.points.map(rot))}/></clipPath>)}</defs>
    {rooms.map(r=><g key={r.id}><polygon points={poly(r.points.map(rot))} fill="#e9e2d4" stroke={r.id===selected?'#2c7a69':'#9a9488'} strokeWidth={r.id===selected?3:2}/></g>)}
    {tab==='boards'&&rooms.map(r=><g key={'boards'+r.id} clipPath={`url(#clip-${r.id})`}>{boards.map(board=><polygon key={board.id} points={poly(board.pts)} fill={board.type==='A'?'#bd986d':'#d5b78e'} stroke="#735d45" strokeWidth="1.2"/>)}</g>)}
    {rooms.map(r=><g key={'label'+r.id}><text x={view({x:r.points.reduce((a,p)=>a+p.x,0)/r.points.length,y:r.points.reduce((a,p)=>a+p.y,0)/r.points.length}).x} y={view({x:r.points.reduce((a,p)=>a+p.x,0)/r.points.length,y:r.points.reduce((a,p)=>a+p.y,0)/r.points.length}).y} textAnchor="middle" fill="#53483c" fontSize="18">{r.name}</text></g>)}
   </svg></div>:<div className="report"><div className="metricgrid"><div><small>Площадь помещений</small><b>{stats.area.toFixed(2)} м²</b></div><div><small>Досок в раскладке</small><b>{stats.total}</b></div><div><small>Доски A / B</small><b>{stats.A} / {stats.B}</b></div><div><small>Подрезанные</small><b>{stats.cuts}</b></div></div><p>Предварительная ведомость раскладки. Точный производственный раскрой и сопряжение обрезков будут перенесены следующим этапом.</p></div>}
  </article>
  <aside className="right"><section><div className="sectiontitle">СВОДКА ПРОЕКТА</div><div className="stat"><span>Площадь</span><b>{stats.area.toFixed(2)} м²</b></div><div className="stat"><span>Доски A</span><b>{stats.A}</b></div><div className="stat"><span>Доски B</span><b>{stats.B}</b></div><div className="stat"><span>Всего элементов</span><b>{stats.total}</b></div><div className="stat"><span>Подрезанные</span><b>{stats.cuts}</b></div></section><section><div className="sectiontitle">СОСТОЯНИЕ ПЕРЕНОСА</div><p className="note">Это первая веб-версия на основе проекта Swift v1.0.2. Геометрия помещений и визуальная сетка A/B перенесены в прототип. Точный polygon clipping, алгоритм оценки минимального реза, 3D и PDF ещё предстоит портировать и проверить.</p></section></aside>
  </main><footer>FloorMaster Web Alpha · геометрия помещений в мм · Версия миграции 0.1.0</footer>
 </div>
}
const mm=(v:number)=>v;
createRoot(document.getElementById('root')!).render(<App/>);
