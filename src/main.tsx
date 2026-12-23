import React, { useMemo, useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Plus, Trash2, RotateCcw, WandSparkles, Download, MoveLeft, MoveRight, MoveUp, MoveDown, DoorOpen, Save, Upload, Printer, FileDown, MousePointer2, Undo2, Redo2 } from 'lucide-react';
import './style.css';
import { intersectionMetricsWithRectangle, polygonArea, optimizeOrigin, type Point } from './geometry';

type Pt=Point;
type Door={id:string;wall:number;offset:number;width:number};
type Room={id:string;name:string;points:Pt[];doors:Door[];wallThicknesses?:number[]};
type Board={id:number;type:'A'|'B';pts:Pt[];cx:number;cy:number;cut:boolean;area:number;smallCut:boolean;minDimension:number};
type Project={version:string;project:string;rooms:Room[];plank:{length:number;width:number};direction:number;origin:{x:number;y:number};minimumCut:number;packArea?:number;wallThickness?:number};\ntype EditorSnapshot={rooms:Room[];selected:string;project:string;length:number;width:number;angle:number;originX:number;originY:number;minimumCut:number;packArea:number;wallThickness:number};
const initial:Room[]=[
 {id:'hall',name:'Прихожая',points:[{x:0,y:0},{x:4300,y:0},{x:4300,y:3883},{x:0,y:3883}],doors:[]},
 {id:'living',name:'Гостиная',points:[{x:4300,y:0},{x:7230,y:0},{x:7230,y:6006},{x:4300,y:6006}],doors:[]}
];
const area=(p:Pt[])=>polygonArea(p);
const inside=(p:Pt,q:Pt[])=>{let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))c=!c;}return c};
const uid=()=>Math.random().toString(36).slice(2,10);
const wallLabel=(index:number)=>String.fromCharCode(65+(index%26));
function collinearOverlap(a:Pt,b:Pt,c:Pt,d:Pt):boolean{const cross=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);const cross2=(b.x-a.x)*(d.y-a.y)-(b.y-a.y)*(d.x-a.x);if(Math.abs(cross)>1||Math.abs(cross2)>1)return false;const len=Math.hypot(b.x-a.x,b.y-a.y);if(len<1)return false;const t1=((c.x-a.x)*(b.x-a.x)+(c.y-a.y)*(b.y-a.y))/len;const t2=((d.x-a.x)*(b.x-a.x)+(d.y-a.y)*(b.y-a.y))/len;return Math.min(len,Math.max(t1,t2))-Math.max(0,Math.min(t1,t2))>1;}

// Earlier web builds accidentally persisted the 45° display transform into room
// coordinates. Detect a common rotated orthogonal plan and migrate it once.
function normalizeLegacyRooms(input:Room[]):Room[]{
 if(!Array.isArray(input)||!input.length)return initial;
 const edges:{angle:number;length:number}[]=[];
 for(const r of input)for(let i=0;i<r.points.length;i++){
  const a=r.points[i],b=r.points[(i+1)%r.points.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  if(len>1)edges.push({angle:Math.atan2(dy,dx),length:len});
 }
 if(!edges.length)return input;
 let vx=0,vy=0,total=0;
 for(const e of edges){vx+=e.length*Math.cos(4*e.angle);vy+=e.length*Math.sin(4*e.angle);total+=e.length;}
 const theta=Math.atan2(vy,vx)/4;
 const deviation=Math.abs(Math.atan2(Math.sin(4*theta),Math.cos(4*theta)))/4;
 const principal=((theta%(Math.PI/2))+(Math.PI/2))%(Math.PI/2);
 const offAxis=Math.min(principal,Math.PI/2-principal);
 const aligned=edges.reduce((n,e)=>n+(Math.abs(Math.sin(2*(e.angle-theta)))<0.08?e.length:0),0)/total;
 if(offAxis<8*Math.PI/180||aligned<0.72)return input;
 const cx=input.flatMap(r=>r.points).reduce((n,p)=>n+p.x,0)/input.reduce((n,r)=>n+r.points.length,0);
 const cy=input.flatMap(r=>r.points).reduce((n,p)=>n+p.y,0)/input.reduce((n,r)=>n+r.points.length,0);
 const c=Math.cos(-theta),sn=Math.sin(-theta);
 return input.map(r=>({...r,points:r.points.map(p=>({x:cx+(p.x-cx)*c-(p.y-cy)*sn,y:cy+(p.x-cx)*sn+(p.y-cy)*c}))}));
}
function readSavedProject():Project|null{try{const raw=localStorage.getItem('floormaster-project');if(!raw)return null;const data=JSON.parse(raw) as Project;return Array.isArray(data.rooms)&&data.rooms.length?data:null}catch{return null}}
function App(){
 const [savedProject] = useState<Project|null>(()=>readSavedProject());
 const [rooms,setRooms]=useState<Room[]>(()=>normalizeLegacyRooms(savedProject?.rooms??initial));
 const [selected,setSelected]=useState(rooms[0]?.id??'hall');
 const [L,setL]=useState(savedProject?.plank?.length??605),[W,setW]=useState(savedProject?.plank?.width??127),[angle,setAngle]=useState(savedProject?.direction??45),[ox,setOx]=useState(savedProject?.origin?.x??0),[oy,setOy]=useState(savedProject?.origin?.y??0),[minCut,setMinCut]=useState(savedProject?.minimumCut??50);
 const [tab,setTab]=useState<'plan'|'boards'|'report'>('plan'),[project,setProject]=useState(savedProject?.project??'Мой объект');
 const [editGeometry,setEditGeometry]=useState(false),[selectedWall,setSelectedWall]=useState(0),[doorWidth,setDoorWidth]=useState(800),[doorOffset,setDoorOffset]=useState(900);
 const [history,setHistory]=useState<EditorSnapshot[]>([]),[redoHistory,setRedoHistory]=useState<EditorSnapshot[]>([]),[message,setMessage]=useState('Изменения сохраняются в браузере');
 const [featureWidth,setFeatureWidth]=useState(900),[featureDepth,setFeatureDepth]=useState(220),[featureMode,setFeatureMode]=useState<'out'|'in'>('out'),[wallThickness,setWallThickness]=useState(savedProject?.wallThickness??100),[packArea,setPackArea]=useState(savedProject?.packArea??1.53);
 const svgRef=useRef<SVGSVGElement>(null);
 const room=rooms.find(r=>r.id===selected)??rooms[0]??initial[0];
 const all=rooms.flatMap(r=>r.points), minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x)),minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y));
 const center={x:(minX+maxX)/2,y:(minY+maxY)/2};
 const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
 const rot=(p:Pt):Pt=>({x:center.x+(p.x-center.x)*c+(p.y-center.y)*s,y:center.y-(p.x-center.x)*s+(p.y-center.y)*c});
 const unrot=(p:Pt):Pt=>({x:center.x+(p.x-center.x)*c-(p.y-center.y)*s,y:center.y+(p.x-center.x)*s+(p.y-center.y)*c});
 const local=rooms.map(r=>({...r,points:r.points.map(rot)}));
 const b=local.flatMap(r=>r.points),lx=Math.min(...b.map(p=>p.x)),hx=Math.max(...b.map(p=>p.x)),ly=Math.min(...b.map(p=>p.y)),hy=Math.max(...b.map(p=>p.y));
 const displayPoints=rooms.flatMap(r=>r.points);
 const dx0=Math.min(...displayPoints.map(p=>p.x)),dx1=Math.max(...displayPoints.map(p=>p.x));
 const dy0=Math.min(...displayPoints.map(p=>p.y)),dy1=Math.max(...displayPoints.map(p=>p.y));
 const span=Math.max(dx1-dx0,dy1-dy0,1000),scale=650/span,pad=45;
 const view=(p:Pt)=>({x:pad+(p.x-dx0)*scale,y:pad+(p.y-dy0)*scale});
 const poly=(pts:Pt[])=>pts.map(p=>{const v=view(p);return `${v.x},${v.y}`}).join(' ');
 const svgW=pad*2+(dx1-dx0)*scale,svgH=pad*2+(dy1-dy0)*scale;
 const boards=useMemo(()=>{
  const out:Board[]=[];let id=0;
  const i0=Math.floor((lx+ly-ox-oy-2*L-W)/(2*W))-2,i1=Math.ceil((hx+hy-ox-oy)/(2*W))+2;
  const j0=Math.floor((lx-hy-ox+oy-L)/(2*L))-2,j1=Math.ceil((hx-ly-ox+oy+L+W)/(2*L))+2;
  for(let i=Math.max(-120,i0);i<=Math.min(120,i1);i++)for(let j=Math.max(-80,j0);j<=Math.min(80,j1);j++){
   const x=ox+i*W+j*L,y=oy+i*W-j*L;
   const shapes:[ 'A'|'B',Pt[] ][]=[
    ['A',[{x,y},{x:x+L,y},{x:x+L,y:y+W},{x,y:y+W}]],
    ['B',[{x,y:y+W},{x:x+W,y:y+W},{x:x+W,y:y+W+L},{x,y:y+W+L}]]
   ];
   for(const [type,pts] of shapes){
    const boardArea=L*W;
    const metrics=local.map(r=>intersectionMetricsWithRectangle(r.points,pts)).filter(m=>m.area>1);
    const covered=metrics.reduce((sum,m)=>sum+m.area,0);
    if(covered>Math.max(1,boardArea*1e-8)){
     const cut=covered<boardArea-Math.max(1,boardArea*1e-6);
     const minX=metrics.length?Math.min(...metrics.map(m=>m.minX)):0,maxX=metrics.length?Math.max(...metrics.map(m=>m.maxX)):0;
     const minY=metrics.length?Math.min(...metrics.map(m=>m.minY)):0,maxY=metrics.length?Math.max(...metrics.map(m=>m.maxY)):0;
     const minDimension=Math.min(maxX-minX,maxY-minY);
     id++;out.push({id,type,pts,cx:pts.reduce((a,p)=>a+p.x,0)/4,cy:pts.reduce((a,p)=>a+p.y,0)/4,cut,area:covered,smallCut:cut&&minDimension<minCut,minDimension});
    }
   }
  }
  return out;
 },[local,L,W,ox,oy,lx,hx,ly,hy,minCut]);
 const stats={total:boards.length,A:boards.filter(x=>x.type==='A').length,B:boards.filter(x=>x.type==='B').length,cuts:boards.filter(x=>x.cut).length,small:boards.filter(x=>x.smallCut).length,area:rooms.reduce((sum,r)=>sum+area(r.points),0)/1e6,packs:packArea>0?Math.ceil(rooms.reduce((sum,r)=>sum+area(r.points),0)/1e6/packArea):0};
 useEffect(()=>{const data:Project={version:'1.3.0',project,rooms,plank:{length:L,width:W},direction:angle,origin:{x:ox,y:oy},minimumCut:minCut,packArea,wallThickness};localStorage.setItem('floormaster-project',JSON.stringify(data));},[project,rooms,L,W,angle,ox,oy,minCut,packArea,wallThickness]);
 function currentSnapshot():EditorSnapshot{return {rooms:rooms.map(r=>({...r,points:r.points.map(p=>({...p})),doors:r.doors.map(d=>({...d})),wallThicknesses:r.wallThicknesses?[...r.wallThicknesses]:undefined})),selected,project,length:L,width:W,angle,originX:ox,originY:oy,minimumCut:minCut,packArea,wallThickness};}
 function recordUndo(){const snap=currentSnapshot();setHistory(h=>[...h.slice(-99),snap]);setRedoHistory([])}
 function restoreSnapshot(snap:EditorSnapshot){setRooms(snap.rooms);setSelected(snap.selected);setProject(snap.project);setL(snap.length);setW(snap.width);setAngle(snap.angle);setOx(snap.originX);setOy(snap.originY);setMinCut(snap.minimumCut);setPackArea(snap.packArea);setWallThickness(snap.wallThickness)}
 function undo(){if(!history.length)return;const previous=history[history.length-1];setRedoHistory(h=>[...h,currentSnapshot()]);setHistory(h=>h.slice(0,-1));restoreSnapshot(previous);setMessage('Последнее изменение отменено')}
 function redo(){if(!redoHistory.length)return;const next=redoHistory[redoHistory.length-1];setHistory(h=>[...h,currentSnapshot()]);setRedoHistory(h=>h.slice(0,-1));restoreSnapshot(next);setMessage('Изменение восстановлено')}
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){const target=e.target as HTMLElement|null;if(target&&(['INPUT','TEXTAREA'].includes(target.tagName)||target.isContentEditable))return;e.preventDefault();if(e.shiftKey)redo();else undo();}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[history,redoHistory,rooms,selected,project,L,W,angle,ox,oy,minCut,packArea,wallThickness]);
 function changeRooms(next:Room[]){recordUndo();setRooms(next)}
 function addRoom(){const id='room-'+uid(),x=maxX+300;changeRooms([...rooms,{id,name:'Комната '+(rooms.length+1),points:[{x,y:minY},{x:x+3000,y:minY},{x:x+3000,y:minY+3000},{x,y:minY+3000}],doors:[]}]);setSelected(id)}
 function addWallFeature(){if(!room||room.points.length<3)return;const idx=selectedWall%room.points.length,p=room.points,a=p[idx],b=p[(idx+1)%p.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<featureWidth+20||featureWidth<100||featureDepth<20){setMessage('Недопустимые размеры выступа/ниши для выбранной стены');return;}const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;const insideNormal=inside({x:mx-dy/len*10,y:my+dx/len*10},p)?-1:1;const sign=featureMode==='out'?-insideNormal:insideNormal;const nx=dy/len*sign,ny=-dx/len*sign;const q1={x:mx-featureWidth/2*dx/len,y:my-featureWidth/2*dy/len},q2={x:mx+featureWidth/2*dx/len,y:my+featureWidth/2*dy/len};const pts=[...p.slice(0,idx+1),q1,{x:q1.x+nx*featureDepth,y:q1.y+ny*featureDepth},{x:q2.x+nx*featureDepth,y:q2.y+ny*featureDepth},q2,...p.slice(idx+1)];const candidate={...room,points:pts,doors:[]};if(Math.abs(area(pts))<1){setMessage('Не удалось построить контур');return;}changeRooms(rooms.map(r=>r.id===selected?candidate:r));setMessage(featureMode==='out'?'Выступ добавлен':'Ниша добавлена');}
 function applyPartitionThickness(){if(!room)return;const a=room.points[selectedWall%room.points.length],b=room.points[(selectedWall+1)%room.points.length];let matched=0;const next=rooms.map(r=>{const values=[...(r.wallThicknesses??Array(r.points.length).fill(0))];if(r.id===room.id){values[selectedWall]=wallThickness;return {...r,wallThicknesses:values};}for(let i=0;i<r.points.length;i++){const c=r.points[i],d=r.points[(i+1)%r.points.length];if(collinearOverlap(a,b,c,d)){values[i]=wallThickness;matched++;}}return {...r,wallThicknesses:values};});changeRooms(next);setMessage(matched?'Толщина общей стены применена к обоим помещениям':'Толщина стены сохранена для выбранной стены; смежная стена не найдена');}
 function addDoor(){const wall=selectedWall%room.points.length,a=room.points[wall],b=room.points[(wall+1)%room.points.length],len=Math.hypot(b.x-a.x,b.y-a.y);if(doorWidth<100||doorOffset<0||doorOffset+doorWidth>len){setMessage(`Проём выходит за пределы стены (длина ${Math.round(len)} мм)`);return;}const d:Door={id:uid(),wall,offset:doorOffset,width:doorWidth};changeRooms(rooms.map(r=>r.id===selected?{...r,doors:[...r.doors,d]}:r));setMessage('Дверной проём добавлен на выбранную стену')}
 function resizeRoomAxis(axis:'x'|'y', target:number){
  if(!room||!Number.isFinite(target)||target<100)return;
  const vals=room.points.map(p=>p[axis]),lo=Math.min(...vals),hi=Math.max(...vals),current=hi-lo;
  if(current<1)return;
  const factor=target/current;
  const next=rooms.map(r=>r.id===selected?{...r,points:r.points.map(p=>({...p,[axis]:lo+(p[axis]-lo)*factor}))}:r);
  changeRooms(next);setMessage(`Размер помещения изменён: ${Math.round(target)} мм`);
 }
 const roomWidth=Math.round(Math.max(...room.points.map(p=>p.x))-Math.min(...room.points.map(p=>p.x)));
 const roomHeight=Math.round(Math.max(...room.points.map(p=>p.y))-Math.min(...room.points.map(p=>p.y)));

 function move(dx:number,dy:number){recordUndo();setOx(v=>v+dx);setOy(v=>v+dy)}
 function optimize(){recordUndo();const best=optimizeOrigin({rooms:local.map(r=>r.points),length:L,width:W,angle:0,origin:{x:ox,y:oy},minimumCut:minCut});setOx(best.x);setOy(best.y);setMessage(`Оптимизация: оценка ${best.score.toFixed(1)}, малых подрезок ${best.smallCuts}`)}
 function exportProject(){const data:Project={version:'1.2.0',project,rooms,plank:{length:L,width:W},direction:angle,origin:{x:ox,y:oy},minimumCut:minCut,packArea,wallThickness};download('FloorMaster-project.json',JSON.stringify(data,null,2),'application/json')}
 function exportCSV(){const rows=[['№','Тип','Центр X, мм','Центр Y, мм','Площадь детали, мм²','Минимальный габарит, мм','Подрезка','Малая подрезка'],...boards.map(b=>[b.id,b.type,b.cx.toFixed(1),b.cy.toFixed(1),b.area.toFixed(0),b.minDimension.toFixed(1),b.cut?'Да':'Нет',b.smallCut?'Да':'Нет'])];download('FloorMaster-cut-list.csv',rows.map(r=>r.join(';')).join('\n'),'text/csv;charset=utf-8')}
 function exportSVG(){if(!svgRef.current)return;const blob=new Blob([new XMLSerializer().serializeToString(svgRef.current)],{type:'image/svg+xml'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FloorMaster-plan.svg';a.click();URL.revokeObjectURL(url)}
 function exportDXF(){const lines=['0','SECTION','2','ENTITIES'];for(const r of rooms){lines.push('0','LWPOLYLINE','8','ROOMS','90',String(r.points.length),'70','1');for(const p of r.points)lines.push('10',p.x.toFixed(3),'20',p.y.toFixed(3));}for(const b of boards){lines.push('0','LWPOLYLINE','8',b.type==='A'?'BOARD_A':'BOARD_B','90','4','70','1');for(const p of b.pts)lines.push('10',p.x.toFixed(3),'20',p.y.toFixed(3));}lines.push('0','ENDSEC','0','EOF');download('FloorMaster-layout.dxf',lines.join('\n'),'application/dxf');}
 function loadProject(e:React.ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const d=JSON.parse(String(reader.result)) as Project;if(!d.rooms?.length)throw new Error('Нет помещений');changeRooms(d.rooms);setProject(d.project||'Импортированный проект');setL(d.plank?.length||605);setW(d.plank?.width||127);setAngle(d.direction??45);setOx(d.origin?.x||0);setOy(d.origin?.y||0);setMinCut(d.minimumCut||50);setPackArea(d.packArea||1.53);setWallThickness(d.wallThickness||100);setSelected(d.rooms[0].id);setMessage('Проект импортирован')}catch{setMessage('Не удалось прочитать файл проекта')}};reader.readAsText(file);e.target.value=''}
 function dragVertex(e:React.PointerEvent<SVGCircleElement>,idx:number){e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);recordUndo();const move=(ev:PointerEvent)=>{const rect=svgRef.current!.getBoundingClientRect(),vb=svgRef.current!.viewBox.baseVal,x=(ev.clientX-rect.left)/rect.width*vb.width,y=(ev.clientY-rect.top)/rect.height*vb.height;const world={x:dx0+(x-pad)/scale,y:dy0+(y-pad)/scale};setRooms(rs=>rs.map(r=>r.id===selected?{...r,points:r.points.map((p,i)=>i===idx?world:p)}:r))};const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up)};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true})}
 function doorLine(r:Room,d:Door){const a=r.points[d.wall],b=r.points[(d.wall+1)%r.points.length];if(!a||!b)return null;const len=Math.hypot(b.x-a.x,b.y-a.y),t1=Math.max(0,Math.min(1,d.offset/len)),t2=Math.max(0,Math.min(1,(d.offset+d.width)/len));return [{x:a.x+(b.x-a.x)*t1,y:a.y+(b.y-a.y)*t1},{x:a.x+(b.x-a.x)*t2,y:a.y+(b.y-a.y)*t2}]}
 return <div className="shell">
  <header><div className="brand"><div className="mark">F</div><div><b>FloorMaster</b><small>WEB · ПЛАНИРОВЩИК ПОКРЫТИЙ</small></div></div><input className="project" value={project} onChange={e=>{recordUndo();setProject(e.target.value)}}/><div className="headright"><button className="outline" disabled={!history.length} onClick={undo} title="Отменить (⌘Z)"><Undo2 size={15}/> Undo</button><button className="outline" disabled={!redoHistory.length} onClick={redo} title="Повторить (⌘⇧Z)"><Redo2 size={15}/> Redo</button><span className="status">● Автосохранение</span><button className="primary" onClick={exportProject}><Download size={16}/> Экспорт проекта</button></div></header>
  <div className="tabs"><button className={tab==='plan'?'active':''} onClick={()=>setTab('plan')}>План помещения</button><button className={tab==='boards'?'active':''} onClick={()=>setTab('boards')}>Раскладка досок</button><button className={tab==='report'?'active':''} onClick={()=>setTab('report')}>Ведомость</button></div>
  <main><aside>
   <section><div className="sectiontitle">ПОМЕЩЕНИЯ <button className="iconbtn" onClick={addRoom}><Plus size={16}/></button></div>
    {rooms.map(r=><button key={r.id} className={'roomitem '+(r.id===selected?'sel':'')} onClick={()=>setSelected(r.id)}><span className="roomdot"/><span>{r.name}</span><small>{(area(r.points)/1e6).toFixed(2)} м²</small>{rooms.length>1&&<span className="delete" onClick={e=>{e.stopPropagation();changeRooms(rooms.filter(x=>x.id!==r.id));if(selected===r.id)setSelected(rooms.find(x=>x.id!==r.id)!.id)}}><Trash2 size={14}/></span>}</button>)}
   </section>
   <section><div className="sectiontitle">ГЕОМЕТРИЯ ПОМЕЩЕНИЯ</div><label>Ширина помещения, мм<input type="number" min="100" step="10" key={selected+'-width-'+roomWidth} defaultValue={roomWidth} onBlur={e=>resizeRoomAxis('x',+e.target.value)}/></label><label>Длина помещения, мм<input type="number" min="100" step="10" key={selected+'-height-'+roomHeight} defaultValue={roomHeight} onBlur={e=>resizeRoomAxis('y',+e.target.value)}/></label><p className="hint">Изменение размера масштабирует контур выбранного помещения по соответствующей оси.</p><label>Выбранная стена<select value={selectedWall} onChange={e=>setSelectedWall(+e.target.value)}>{room.points.map((_,i)=><option value={i} key={i}>Стена {wallLabel(i)} ({Math.round(Math.hypot(room.points[(i+1)%room.points.length].x-room.points[i].x,room.points[(i+1)%room.points.length].y-room.points[i].y))} мм)</option>)}</select></label><label>Тип элемента<select value={featureMode} onChange={e=>setFeatureMode(e.target.value as 'out'|'in')}><option value="out">Выступ</option><option value="in">Ниша / углубление</option></select></label><label>Ширина элемента, мм<input type="number" min="100" value={featureWidth} onChange={e=>setFeatureWidth(Math.max(100,+e.target.value))}/></label><label>Глубина элемента, мм<input type="number" min="20" value={featureDepth} onChange={e=>setFeatureDepth(Math.max(20,+e.target.value))}/></label><button className="outline full" onClick={addWallFeature}>Добавить элемент на стену</button><label className="check"><input type="checkbox" checked={editGeometry} onChange={e=>setEditGeometry(e.target.checked)}/> Редактировать вершины мышью</label>{editGeometry&&<p className="hint">Перетаскивай круглые маркеры на плане. Размеры указаны в мм.</p>}
    <div className="subhead"><DoorOpen size={14}/> ДВЕРНОЙ ПРОЁМ</div><label>Ширина, мм<input type="number" value={doorWidth} onChange={e=>setDoorWidth(Math.max(100,+e.target.value))}/></label><label>Отступ от начала стены, мм<input type="number" value={doorOffset} onChange={e=>setDoorOffset(Math.max(0,+e.target.value))}/></label><button className="outline full" onClick={addDoor}>Добавить проём</button>{room.doors.map(d=><div className="dooritem" key={d.id}>Стена {d.wall+1}: {d.width} мм <button onClick={()=>changeRooms(rooms.map(r=>r.id===selected?{...r,doors:r.doors.filter(x=>x.id!==d.id)}:r))}>×</button></div>)}
   </section>
   <section><div className="sectiontitle">ПАРАМЕТРЫ ДОСКИ</div><label>Длина, мм<input type="number" value={L} onChange={e=>{recordUndo();setL(Math.max(50,+e.target.value))}}/></label><label>Ширина, мм<input type="number" value={W} onChange={e=>{recordUndo();setW(Math.max(20,+e.target.value))}}/></label><label>Угол укладки<input type="number" value={angle} onChange={e=>{recordUndo();setAngle(+e.target.value)}}/></label><label>Минимальный габарит детали, мм <b>{minCut}</b><input type="range" min="10" max="200" step="5" value={minCut} onChange={e=>{recordUndo();setMinCut(+e.target.value)}}/></label><label>Площадь упаковки, м²<input type="number" min="0.1" step="0.01" value={packArea} onChange={e=>{recordUndo();setPackArea(Math.max(0.1,+e.target.value))}}/></label><label>Толщина общей стены, мм<input type="number" min="1" step="10" value={wallThickness} onChange={e=>{recordUndo();setWallThickness(Math.max(1,+e.target.value))}}/></label><button className="outline full" onClick={applyPartitionThickness}>Применить толщину к стене {wallLabel(selectedWall)}</button><p className="hint">Если выбранная стена соприкасается с другой комнатой, одинаковая толщина назначается обеим сторонам.</p></section>
   <section><div className="sectiontitle">СДВИГ РИСУНКА</div><div className="movegrid"><button onClick={()=>move(0,-W/4)}><MoveUp/></button><button onClick={()=>move(-L/4,0)}><MoveLeft/></button><button onClick={()=>move(0,W/4)}><MoveDown/></button><button onClick={()=>move(L/4,0)}><MoveRight/></button></div><button className="outline full" onClick={()=>{recordUndo();setOx(0);setOy(0)}}><RotateCcw size={14}/> Сбросить сдвиг</button><button className="primary full" onClick={optimize}><WandSparkles size={15}/> Оптимизировать начало</button><button className="outline full" disabled={!history.length} onClick={undo}><Undo2 size={14}/> Отменить</button><button className="outline full" disabled={!redoHistory.length} onClick={redo}><Redo2 size={14}/> Повторить</button></section>
  </aside>
  <article><div className="canvasbar"><div><b>{tab==='plan'?'План помещений':tab==='boards'?'Раскладка паркетной доски':'Ведомость материалов'}</b><small>Размеры в миллиметрах · план без поворота · рисунок укладки {angle}°</small></div><span className="legend"><i className="a"/> Доска A <i className="b"/> Доска B</span></div>
   {tab!=='report'?<div className="canvas"><svg ref={svgRef} viewBox={`0 0 ${Math.max(500,svgW)} ${Math.max(400,svgH)}`}><defs>{rooms.map(r=><clipPath id={'clip-'+r.id} key={r.id} clipPathUnits="userSpaceOnUse"><polygon points={poly(r.points)}/></clipPath>)}</defs>
    {rooms.map(r=><g key={r.id}><polygon points={poly(r.points)} fill="#e9e2d4" stroke={r.id===selected?'#2c7a69':'#9a9488'} strokeWidth={r.id===selected?3:2}/>{r.points.map((p,i)=>{const q=r.points[(i+1)%r.points.length],v=view(p),w=view(q),th=r.wallThicknesses?.[i]??0,mid=view({x:(p.x+q.x)/2,y:(p.y+q.y)/2});return <g key={'wall-'+r.id+'-'+i}><line x1={v.x} y1={v.y} x2={w.x} y2={w.y} stroke={th>0?'#51483e':'transparent'} strokeWidth={Math.max(1,th*scale)} strokeLinecap="butt"/><text x={mid.x} y={mid.y-7} textAnchor="middle" fontSize="12" fontWeight="700" fill="#51483e">{wallLabel(i)}</text></g>})}</g>)}
    {tab==='boards'&&rooms.map(r=><g key={'boards'+r.id} clipPath={`url(#clip-${r.id})`}>{boards.map(board=><polygon key={board.id} points={poly(board.pts.map(unrot))} fill={board.type==='A'?'#bd986d':'#d5b78e'} stroke="#735d45" strokeWidth="1.1"/>)}</g>)}
    {rooms.flatMap(r=>r.doors.map(d=>{const line=doorLine(r,d);return line?<line key={d.id} x1={view(line[0]).x} y1={view(line[0]).y} x2={view(line[1]).x} y2={view(line[1]).y} stroke="#fbfcfc" strokeWidth="7"/>:null}))}
    {rooms.map(r=><g key={'label'+r.id}><text x={view({x:r.points.reduce((a,p)=>a+p.x,0)/r.points.length,y:r.points.reduce((a,p)=>a+p.y,0)/r.points.length}).x} y={view({x:r.points.reduce((a,p)=>a+p.x,0)/r.points.length,y:r.points.reduce((a,p)=>a+p.y,0)/r.points.length}).y} textAnchor="middle" fill="#53483c" fontSize="18">{r.name}</text></g>)}
    {editGeometry&&room.points.map((p,i)=>{const v=view(p);return <circle key={i} cx={v.x} cy={v.y} r="7" fill="#167c68" stroke="white" strokeWidth="2" style={{cursor:'grab',touchAction:'none'}} onPointerDown={e=>dragVertex(e,i)}/>})}
   </svg></div>:<div className="report"><div className="metricgrid"><div><small>Площадь помещений</small><b>{stats.area.toFixed(2)} м²</b></div><div><small>Досок в раскладке</small><b>{stats.total}</b></div><div><small>Доски A / B</small><b>{stats.A} / {stats.B}</b></div><div><small>Подрезанные</small><b>{stats.cuts}</b></div><div><small>Подрезки уже минимального габарита</small><b>{stats.small}</b></div><div><small>Упаковок по площади</small><b>{stats.packs}</b></div></div><div className="actions"><button className="primary" onClick={exportCSV}><FileDown size={15}/> Скачать ведомость CSV</button><button className="outline" onClick={exportSVG}><Download size={15}/> Экспорт чертежа SVG</button><button className="outline" onClick={exportDXF}><FileDown size={15}/> Экспорт DXF</button><button className="outline" onClick={()=>window.print()}><Printer size={15}/> Печать / PDF</button></div><h3>Состав раскладки</h3><div className="tablewrap"><table><thead><tr><th>№</th><th>Тип</th><th>Центр X</th><th>Центр Y</th><th>Площадь, м²</th><th>Мин. габарит, мм</th><th>Подрезка</th></tr></thead><tbody>{boards.slice(0,300).map(b=><tr key={b.id}><td>{b.id}</td><td>{b.type}</td><td>{b.cx.toFixed(0)}</td><td>{b.cy.toFixed(0)}</td><td>{(b.area/1e6).toFixed(3)}</td><td>{b.minDimension.toFixed(1)}</td><td>{b.cut?(b.smallCut?'Малая':'Да'):'Нет'}</td></tr>)}</tbody></table></div><p>Показаны первые 300 элементов. Расчёт площади пересечения учитывает контур помещения; окончательная карта деталей для производства и стыковка обрезков требуют отдельной проверки.</p></div>}
  </article>
  <aside className="right"><section><div className="sectiontitle">СВОДКА ПРОЕКТА</div><div className="stat"><span>Площадь</span><b>{stats.area.toFixed(2)} м²</b></div><div className="stat"><span>Доски A</span><b>{stats.A}</b></div><div className="stat"><span>Доски B</span><b>{stats.B}</b></div><div className="stat"><span>Всего элементов</span><b>{stats.total}</b></div><div className="stat"><span>Подрезанные</span><b>{stats.cuts}</b></div><div className="stat"><span>Подрезки уже минимума</span><b>{stats.small}</b></div><div className="stat"><span>Упаковок по площади</span><b>{stats.packs}</b></div></section><section><div className="sectiontitle">ПРОЕКТ</div><button className="outline full" onClick={()=>{const input=document.getElementById('project-import') as HTMLInputElement|null;input?.click()}}><Upload size={14}/> Импорт проекта</button><input id="project-import" type="file" accept=".json,application/json" hidden onChange={loadProject}/><button className="outline full" onClick={()=>{recordUndo();localStorage.removeItem('floormaster-project');setRooms(initial);setSelected('hall');setProject('Мой объект');setL(605);setW(127);setAngle(45);setOx(0);setOy(0);setMinCut(50);setPackArea(1.53);setWallThickness(100);setMessage('Создан новый проект')}}><Plus size={14}/> Новый проект</button><p className="note">{message}. Проёмы показываются на стенах и проверяются по длине стены. Толщина стен сохраняется по буквенным обозначениям A, B, C, D. На общей стене толщина отображается с обеих сторон.</p></section></aside>
  </main><footer>FloorMaster Web · геометрия помещений в мм · Версия 1.3.0</footer>
 </div>
}
function download(name:string,data:string,type:string){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
createRoot(document.getElementById('root')!).render(<App/>);
