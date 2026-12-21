// The actor and camera share the same logical workspace coordinates.
const strokes=[.84,.94,1.09,1.23,1.32,1.51,1.62,1.73,1.82,1.96,2.05]
const suffix=[6.51,6.62,6.70,6.81,6.90,6.97,7.04,7.12,7.23,7.30,7.37,7.47,7.55,7.63,7.70,7.82]
const moves=[
[0,604,335],[.65,366,276,1],[1.25,462,297],[2.45,822,331,1],[3.09,394,389,1],[3.81,672,499],[4.54,755,565],[5.51,439,829,1],
[6.42,712,699,1],[6.85,796,746],[8.18,1282,793,1],[9.25,1195,465],[10.06,1100,410],[11.01,730,357,1],[11.81,1079,419],[12.99,756,432,1],
[13.97,1103,589,1],[14.94,1198,809],[15.73,136,624,1],[16.82,630,429,1],[17.56,906,564],[18.43,112,656,1],
[19.31,1056,623],[19.89,1178,685],[20.61,89,690,1],[21.4,452,744],[22.38,840,617],[22.96,322,30,1],[23.86,506,451,1],
[24.65,742,377],[25.30,1079,387],[25.99,158,391,1],[26.77,116,456,1],[27.78,429,459,1],[28.66,812,597],[29.61,491,811,1],
[30.47,526,686],[31.38,1151,693],[32.21,379,465,1],[33.06,761,682],[33.8,856,756],[34.47,160,589,1],
[35.38,473,459,1],[36.01,712,635],[36.86,156,723,1],[37.78,598,386],[38.27,571,551],[38.94,115,460,1],
[39.91,523,498],[40.45,603,756],[41.14,428,589,1],[42.04,760,465]]
if(typeof module!=='undefined')module.exports={keys:[...strokes,...suffix],clicks:moves.filter(p=>p[3]).map(p=>p[0])}
else {
const $=s=>document.querySelector(s),frame=$('#ui'),doc=frame.contentDocument
const {states,css,classes,body,rms}=window.product
doc.open()
doc.write('<!doctype html><html class="'+classes+'"><head><style>'+css+'\n*{transition:none!important;animation:none!important;scroll-behavior:auto!important;caret-color:transparent!important} .film-hot{background-color:var(--bg-tertiary)!important;color:var(--accent-text)!important} .primary.film-hot{background:#224141!important;color:white!important} .film-field{outline:1.5px solid var(--accent)!important} .ax-chat-turn p{margin:0} </style></head><body class="'+body+'"></body></html>')
doc.close()
const one=s=>doc.querySelector(s),all=s=>[...doc.querySelectorAll(s)]
// Preload logos before a worker seeks into the end of the investigation.
const preload=[...new Set([...states.integrations.matchAll(/<img[^>]*src="([^"]+)"/g)].map(m=>m[1]))].map(src=>{const i=new Image();i.src=src;return i})
const cut=[[0,'query'],[2.58,'results'],[5.65,'ask'],[8.74,'answer'],[11.12,'cite'],[13.11,'docs'],[14.07,'preview'],[15.84,'graph'],[16.93,'node'],[18.56,'maintenance'],[20.75,'telemetry'],[23.07,'launcher'],[24.01,'compliance'],[26.11,'expand'],[26.90,'list'],[27.90,'catalog'],[29.73,'lineage'],[32.34,'quality'],[34.59,'governance'],[36.98,'admin'],[39.06,'integrations'],[41.26,'sync']]
// beat-locked: 8.74, 13.11, 18.56. Reading time leads the edit between these cues.
const labels=[[0,'What triggered the GT-04 alert?'],[5.65,'What changed after service?'],[13.11,'Verify the shift log'],[18.56,'Review work order 284'],[26.9,'Data Intelligence with OpenMetadata'],[36.98,'Who can access the data?'],[39.06,'Sync the GT-04 shift log']]
const view=[
[0,1.23,720,359],[.63,1.36,713,327],[1.34,1.97,708,294],[2.34,1.97,708,294],
[3.02,1.52,831,421],[3.48,1.52,831,421],[4.21,1.66,819,575],[4.72,1.66,819,575],[5.45,1.55,779,610],
[5.65,1.55,779,610],[6.42,2.09,987,684],[8.25,2.09,987,684],[8.97,2.10,983,348],[10.73,2.15,981,348],[11.67,2.13,988,358],[12.72,2.13,988,358],
[13.39,1.50,825,385],[13.72,1.50,825,385],[14.55,2.17,1035,674],[15.04,2.17,1035,674],[15.70,1.24,720,457],
[16.01,1.24,720,457],[16.70,1.62,841,476],[17.7,1.62,841,476],[18.39,1.24,720,467],
[18.68,1.24,720,437],[19.44,2.15,1027,617],[20.00,2.15,1027,617],[20.58,1.24,720,467],
[20.9,1.24,720,433],[21.66,2.05,676,642],[22.37,2.05,676,642],[22.95,1.23,720,360],
[23.54,1.38,720,433],[24.08,1.38,720,433],[24.64,1.58,838,364],[25.37,1.58,838,364],[25.98,1.35,650,394],
[26.95,1.35,650,394],[27.68,1.59,798,387],[28.69,1.55,841,502],[29.47,1.56,841,616],
[30.18,1.59,836,615],[31.92,1.65,842,624],[32.54,1.61,838,601],[33.90,1.64,842,619],[34.46,1.27,696,513],
[34.66,1.27,696,471],[35.35,1.55,830,382],[36.15,1.59,837,548],[36.84,1.25,710,528],
[37.06,1.25,710,405],[37.78,1.79,731,356],[38.32,1.79,731,356],[38.91,1.29,697,400],
[39.23,1.29,697,409],[39.92,1.72,705,508],[40.54,1.64,798,539],[41.27,1.84,756,476],[42.47,1.84,756,476]]
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),sat=(x,a,b)=>clamp((x-a)/(b-a)),ease=u=>u*u*u*(10+u*(-15+6*u)),mix=(a,b,t)=>a+(b-a)*t
function interval(arr,t){let i=arr.findLastIndex(p=>p[0]<=t);return [arr[i],arr[i+1]||arr[i]]}
function camera(t){
 const [a,b]=interval(view,t),p=ease(sat(t,a[0],b[0]||.1)||0)
 const s=mix(a[1],b[1],p),x=mix(a[2],b[2],p),y=mix(a[3],b[3],p)
 return [s,clamp(884-s*x,1768-1440*s,0),clamp(446-s*y,892-900*s,0)]
}
function screen(m){const [s,x,y]=camera(m[0]);return [m[1]*s+x,m[2]*s+y]}
function actor(t){
 const [a,b]=interval(moves,t),[x,y]=screen(a),[xx,yy]=screen(b)
 const dist=Math.hypot(xx-x,yy-y),start=Math.max(a[0]+.05,b[0]-clamp(.26+dist*.00029,.32,.74))
 const u=b===a?0:sat(t,start,b[0]),r=u*u*(3-2*u),p=mix(r,ease(u),.55),arc=Math.sin(Math.PI*p)*Math.min(dist*.10,76)*(Math.round(b[0]*10)%2?1:-1)
 return [mix(x,xx,p)+arc*(yy-y)/(dist||1),mix(y,yy,p)-arc*(xx-x)/(dist||1)]
}
let current='',answer='',lastHot
function appear(el,u,dy=7){if(!el)return;el.style.opacity=clamp(u);el.style.transform='translateY('+((1-clamp(u))**3*dy)+'px)'}
function write(el,base,chars,keys,t){
 const value=base+chars.slice(0,keys.filter(k=>t>=k).length)
 el.value=value
 const active=t>=keys[0]-.24
 el.closest('label').classList.toggle('film-field',active)
 let caret=one('#caret')
 if(!caret){caret=doc.createElement('div');caret.id='caret';doc.body.appendChild(caret)}
 const c=doc.createElement('canvas').getContext('2d'),st=doc.defaultView.getComputedStyle(el),b=el.getBoundingClientRect()
 c.font=st.fontWeight+' '+st.fontSize+' '+st.fontFamily
 const x=b.x/1.15+c.measureText(value).width+parseFloat(st.paddingLeft)+1
 caret.style.cssText='position:fixed;background:#264b4b;width:1px;z-index:500;left:'+x+'px;top:'+(b.y/1.15+parseFloat(st.paddingTop)+1)+'px;height:16px;opacity:'+(active?1:0)
}
function draw(t){
 const [point,next]=interval(cut,t),[at,k]=point,dt=t-at,remaining=next[0]-t
 if(current!==k){
   current=k;doc.body.innerHTML=states[k]
   const dlg=one('dialog');if(dlg){dlg.removeAttribute('open');dlg.showModal();doc.activeElement?.blur()}
   if(k==='answer')answer=one('.ax-chat-turn:not(.ax-chat-user) p').textContent
 }
 const [s,tx,ty]=camera(t)
 $('#camera').style.transform='translate('+tx+'px,'+ty+'px) scale('+s+')'
 const main=one('#console-content'),max=main.scrollHeight-main.clientHeight
 let scroll=0
 if(k==='results')scroll=ease(sat(dt,.54,1.33))
 if(['ask','answer','cite','quality'].includes(k))scroll=1
 if(k==='catalog')scroll=ease(sat(dt,.08,1.18))
 if(k==='lineage')scroll=.524+.476*ease(sat(dt,0,.59))
 if(k==='telemetry')scroll=ease(sat(dt,.21,.78))*(1-ease(sat(dt,1.65,2.19)))
 if(k==='integrations')scroll=.063*ease(sat(dt,.76,1.36))*(1-ease(sat(dt,1.51,2.08)))
 main.scrollTop=max*scroll
 const pages=['ask','docs','graph','maintenance','telemetry','compliance','list','governance','admin','integrations']
 const enter=pages.includes(k)?sat(dt,0,.24):1,leave=pages.includes(next[1])&&next!==point?sat(remaining,0,.125):1
 main.style.opacity=.34+.66*Math.min(enter,leave)
 one('.ax-page').style.transform='translateY('+((1-enter)**3*14-(1-leave)**2*8)+'px)'
 if(k==='query'){
   write(one('[aria-label="Search query"]'),'','GT-04 alert',strokes,t)
   one('main .primary').disabled=t<strokes[0]
 }
 if(k==='results'){one('main .ax-pill').setAttribute('aria-pressed',String(t<3.09));all('main .ax-pill')[1].setAttribute('aria-pressed',String(t>=3.09));all('.ax-result-record').forEach((el,i)=>appear(el,(dt-.045*i)/.21));appear(one('.ax-split .ax-panel'),dt/.26)}
 if(k==='ask'){
   write(one('main textarea'),'GT-04 alert',' — what changed?',suffix,t)
   if(t>=8.24){one('.ax-chat-composer .primary').textContent='Sending…';one('.ax-chat-composer .primary').disabled=true}else{one(".ax-chat-composer .primary").innerHTML=states.ask.slice(states.ask.lastIndexOf("<svg"),states.ask.lastIndexOf("</button>"));one(".ax-chat-composer .primary").disabled=false}
 }
 if(k==='answer'){
   const turn=one('.ax-chat-turn:not(.ax-chat-user)')
   appear(turn,dt/.18)
   turn.querySelector('p').textContent=answer.slice(0,Math.floor(answer.length*sat(dt,.10,1.44)))
   turn.querySelectorAll('details,.ax-toolbar').forEach((el,i)=>appear(el,(dt-1.42-i*.09)/.18))
 }
 if(k==='cite'){appear(one('details[open] blockquote'),dt/.22);appear(one('details[open] a'),dt/.24)}
 if(k==='preview')all('.ax-inspector tr').forEach((el,i)=>appear(el,(dt-.06*i)/.22))
 if(k==='graph'){
   all('.ax-graph-panes svg g').forEach((el,i)=>el.style.opacity=clamp((dt-.024*i)/.23))
   all('.ax-graph-panes svg line').forEach((el,i)=>{el.style.strokeDasharray='540';el.style.strokeDashoffset=540*(1-ease(sat(dt,.02*i,.53+.02*i)))})
 }
 if(k==='telemetry'){const line=one('polyline[points]')||one('.ax-operations-chart polyline');const l=line.getTotalLength();line.style.strokeDasharray=l;line.style.strokeDashoffset=l*(1-ease(sat(dt,.38,1.63)))}
 if(k==='launcher')appear(one('dialog'),dt/.15)
 if(k==='expand'){const m=one('.ax-metadata-nav');m.style.overflow='hidden';m.style.height=(28+169*ease(sat(dt,0,.26)))+'px'}
 if(k==='catalog')appear(one('.ax-metadata .ax-panel:last-child'),dt/.27)
 if(k==='lineage')all('.ax-metadata-graph>*').forEach((e,i)=>appear(e,(dt-.20-i*.073)/.24))
 if(k==='quality')all('.ax-panel tbody tr').forEach((e,i)=>appear(e,(dt-.045*i)/.22))
 if(k==='governance')appear(one('.ax-metadata .ax-panel:last-child'),(dt-.85)/.24)
 if(k==='sync')appear(one('[role="status"]'),dt/.25)
 const [x,y]=actor(t),[a,b]=interval(moves,t)
 const click=moves.findLast(m=>m[3]&&m[0]<=t),age=click?t-click[0]:2
 const tap=age<.26?Math.sin(Math.PI*age/.26):0
 $('#pointer').style.transform='translate('+(x-3)+'px,'+(y-3)+'px) scale('+(1-.16*tap)+')'
 $('#pulse').style.opacity=.91*(1-sat(age,0,.4))
 if(click){let [cx,cy]=screen(click);$('#pulse').style.transform='translate('+(cx-24)+'px,'+(cy-24)+'px) scale('+(.22+1.29*(1-(1-sat(age,0,.4))**3))+')'}
 if(lastHot)lastHot.classList.remove('film-hot')
 const hover=doc.elementFromPoint((x-tx)/s,(y-ty)/s)?.closest('.ax-links a,.ax-btn,.ax-launch,.ax-pill,summary,.ax-text-link')
 if(hover&&((b[3]&&b[0]-t<.24)||age<.10)){hover.classList.add('film-hot');lastHot=hover}
 const [label,nl]=interval(labels,t)
 const amount=label===nl?1:clamp((nl[0]-t)/.18)
 $('#heading').textContent=label[1];appear($('#heading'),Math.min(amount,label[0]?sat(t,label[0],label[0]+.24):1),9)
 $('#silk').style.opacity=.18+.052*rms[Math.min(1350,Math.round(t*30))]
 $('#silk').style.transform='translate3d('+(t*2-60)+'px,'+(26*Math.sin(t*.18))+'px,0) scale(1.08)'
 const outro=ease(sat(t,42.32,42.91))
 $('#story').style.opacity=1-outro;$('#story').style.transform='scale('+(1-.048*outro)+')'
 $('#close').style.opacity=ease(sat(t,42.66,43.03));$('#lockup').style.transform='translateY('+((1-ease(sat(t,42.62,43.07)))*20)+'px)'
}
let clock=0
window.playhead={get seconds(){return clock},set seconds(v){clock=v;draw(v)}}
draw(0)
}

