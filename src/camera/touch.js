export function createTouchControls(onLook){
 const state={x:0,y:0};const pad=document.querySelector('#touch-pad'),knob=document.querySelector('#touch-knob'),look=document.querySelector('#touch-look');let id=null,lookId=null,lastX=0,lastY=0;
 function move(e){const r=pad.getBoundingClientRect(), dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);const radius=r.width*.35,scale=Math.max(1,Math.hypot(dx,dy)/radius);state.x=dx/scale/radius;state.y=-dy/scale/radius;knob.style.transform='translate('+state.x*radius+'px,'+(-state.y*radius)+'px)';}
 pad.addEventListener('pointerdown',e=>{id=e.pointerId;pad.setPointerCapture(id);move(e);});pad.addEventListener('pointermove',e=>{if(e.pointerId===id)move(e);});
 function stop(e){if(e.pointerId===id){id=null;state.x=state.y=0;knob.style.transform='';}}
 pad.addEventListener('pointerup',stop);pad.addEventListener('pointercancel',stop);pad.addEventListener('lostpointercapture',stop);
 look.addEventListener('pointerdown',e=>{lookId=e.pointerId;lastX=e.clientX;lastY=e.clientY;look.setPointerCapture(lookId);});look.addEventListener('pointermove',e=>{if(e.pointerId===lookId){onLook(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY;}});for(const name of ['pointerup','pointercancel','lostpointercapture'])look.addEventListener(name,e=>{if(e.pointerId===lookId)lookId=null;});
 return state;
}
