(()=>{
'use strict';
const API='https://flidpxocadhazwcsbxck.supabase.co/rest/v1/rpc/passenger_tracking';
const KEY='sb_publishable_vCjfqHBGZ99-2dD5FtV40g__SoWYckt';
const token=location.hash.slice(1),$=id=>document.getElementById(id);
window.addEventListener('hashchange',()=>location.reload());
let map,car,pickup,line,pollTimer,clockTimer,lastData,lastReceipt=0,routeAt=0,routeBusy=false,closed=false,sequence=0,routeController;
const validPoint=(lat,lng)=>Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;
function destroyMap(message){if(map){map.remove();map=null;car=pickup=line=null;}const box=$('map');box.textContent=message||'';box.classList.toggle('no-location',!!message);}
function noETA(caption){$('minutes').textContent='—';$('etaCaption').textContent=caption;}
function end(title,text){closed=true;sequence++;clearTimeout(pollTimer);clearInterval(clockTimer);routeController?.abort();destroyMap('');$('pickupAddress').textContent='';$('driverName').textContent='';$('tracking').classList.add('hidden');$('unavailable').classList.remove('hidden');$('unavailableTitle').textContent=title;$('unavailableText').textContent=text;lastData=null;}
function stale(text){sequence++;routeController?.abort();routeBusy=false;destroyMap('Esperando una ubicación reciente del conductor');noETA('Sin estimación hasta recuperar la señal');$('fresh').classList.add('stale');$('fresh').textContent=text;$('mapLabel').textContent='Señal desactualizada · Sin ubicación en vivo';}
function age(){if(!lastData?.last_update||!lastData.server_time)return Infinity;return Math.max(0,(Date.parse(lastData.server_time)-Date.parse(lastData.last_update))/1000+(Date.now()-lastReceipt)/1000);}
async function route(data,version){
 if(routeBusy||Date.now()-routeAt<45000)return;
 routeBusy=true;routeAt=Date.now();const controller=new AbortController();routeController=controller;const timeout=setTimeout(()=>controller.abort(),9000);
 try{
  const coordinates=`${data.longitude},${data.latitude};${data.pickup_lng},${data.pickup_lat}`;
  const res=await fetch('https://router.project-osrm.org/route/v1/driving/'+coordinates+'?overview=full&geometries=geojson',{signal:controller.signal,referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('route');const body=await res.json(),result=body.routes?.[0];
  if(closed||version!==sequence||age()>90||!map)return;
  if(!result||!Number.isFinite(result.duration)||result.duration<0||!Array.isArray(result.geometry?.coordinates))throw Error('route');
  const points=result.geometry.coordinates.filter(p=>Array.isArray(p)&&validPoint(p[1],p[0])).map(p=>[p[1],p[0]]);
  if(points.length<2)throw Error('route');
  if(line)map.removeLayer(line);line=L.polyline(points,{color:'#138758',weight:6,opacity:.9}).addTo(map);
  $('minutes').textContent=String(Math.max(1,Math.ceil(result.duration/60)));$('etaCaption').textContent='Llegada aproximada · Sin tráfico en tiempo real';
 }catch{if(!closed&&version===sequence){if(line&&map)map.removeLayer(line);line=null;noETA('Ruta no disponible · Puedes ver la ubicación en el mapa');}}
 finally{clearTimeout(timeout);routeBusy=false;}
}
function paint(data){
 if(closed)return;
 $('tracking').classList.remove('hidden');$('unavailable').classList.add('hidden');
 $('driverName').textContent=data.driver_name||'Tu conductor';$('pickupAddress').textContent=data.pickup_address||'Punto de recogida';
 if(data.state==='stale'||age()>90){stale(data.last_update?'Se perdió la señal · Última actualización '+new Date(data.last_update).toLocaleTimeString('es-CL',{timeZone:'America/Santiago',hour:'2-digit',minute:'2-digit'}):'Esperando la señal del conductor');return;}
 if(!validPoint(data.latitude,data.longitude)||!validPoint(data.pickup_lat,data.pickup_lng)){stale('La ubicación recibida no es válida. Esperando señal.');return;}
 $('fresh').classList.remove('stale');$('fresh').textContent='Ubicación actualizada hace '+Math.round(age())+' s';$('mapLabel').textContent='Tu conductor está en camino';
 const position=[data.latitude,data.longitude],target=[data.pickup_lat,data.pickup_lng];
 if(!map){
  $('map').textContent='';$('map').classList.remove('no-location');map=L.map('map',{zoomControl:false});L.control.zoom({position:'bottomright'}).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Ruta: OSRM',maxZoom:19}).addTo(map);
  car=L.marker(position,{icon:L.divIcon({className:'',html:'<div class="car" aria-label="Conductor">🚘</div>',iconSize:[42,42],iconAnchor:[21,21]})}).addTo(map);
  pickup=L.marker(target,{icon:L.divIcon({className:'',html:'<div class="pin"></div>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(map).bindTooltip('Tu punto de recogida');
  map.fitBounds(L.latLngBounds([position,target]),{padding:[45,55],maxZoom:16});routeAt=0;
 }else{car.setLatLng(position);pickup.setLatLng(target);}
 void route(data,sequence);
}
async function poll(){
 if(closed)return;
 if(document.hidden){pollTimer=setTimeout(poll,10000);return;}
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch(API,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({link_token:token}),signal:controller.signal,cache:'no-store',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('service');const data=await response.json();
  if(closed)return;
  if(data.state==='closed'){end(data.reason==='picked_up'?'Tu conductor ya te recogió':'El seguimiento ha finalizado','La ubicación dejó de compartirse. Para otro tramo recibirás un enlace diferente.');return;}
  if(data.state==='unavailable'){end('Este enlace no está disponible','Revisa el enlace recibido o consulta a coordinación.');return;}
  if(!['live','stale'].includes(data.state))throw Error('state');
  lastData=data;lastReceipt=Date.now();paint(data);
 }catch{if(!closed){if(lastData){stale('Sin conexión · Esperando una nueva ubicación');}else{$('unavailableTitle').textContent='No pudimos cargar el seguimiento';$('unavailableText').textContent='Comprobaremos la conexión automáticamente. Mantén esta página abierta o consulta a coordinación.';}}}
 finally{clearTimeout(timeout);if(!closed)pollTimer=setTimeout(poll,10000);}
}
if(!/^[a-f0-9]{64}$/.test(token))return;
$('unavailableTitle').textContent='Conectando con tu conductor…';$('unavailableText').textContent='Preparando el mapa de tu recogida.';
clockTimer=setInterval(()=>{if(lastData&&!closed){if(age()>90)stale('La ubicación está desactualizada · Esperando señal');else if(lastData.state==='live')$('fresh').textContent='Ubicación actualizada hace '+Math.round(age())+' s';}},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!closed){clearTimeout(pollTimer);void poll();}});
void poll();
})();
