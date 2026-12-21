/* ---------- Reanimation-Training ----------
   Eigener Einsatzmodus: Drücken im Takt, 2-Minuten-Zyklen, Rhythmusanalyse, Defi, Medikamente, Post-ROSC.
   Medizinische Angaben nur aus:
   - SH: Handlungsempfehlungen RD Schleswig-Holstein V10.0 (15.07.2025): S. 6 (Rea nach ERC), Alg. 27 S. 41 (Fremdkörper),
         Alg. 29 S. 44 (i.o.), Alg. 31 S. 46 (Postreanimation), Infotabelle Adrenalin S. 69–70
   - SAA und BPR 2025: SAA Amiodaron S. 44, SAA Epinephrin S. 49
   - ERC/GRC Leitlinien 2025 kompakt (Stand 22.10.2025): BLS S. 55–58, ALS S. 66–75
   Spielzeit: 1 Zyklus = 2 Minuten Rea-Zeit, im Spiel ca. 20 Sekunden. */

const REA_SRC={
  sh:'Handlungsempfehlungen RD Schleswig-Holstein V10.0 (15.07.2025): Rea nach ERC S. 6 · Fremdkörper Alg. 27 S. 41 · i.o. Alg. 29 S. 44 · Postreanimation Alg. 31 S. 46 · Adrenalin S. 69–70 · ERC/GRC Leitlinien 2025 kompakt S. 55–75',
  saa:'SAA und BPR 2025 (ÄLRD BW, BB, MV, NRW, SN, ST): SAA Amiodaron S. 44, SAA Epinephrin S. 49 · ERC/GRC Leitlinien 2025 kompakt S. 55–75 · Post-ROSC-Ziele nach SH-Handlungsempfehlungen Alg. 31 S. 46'
};
const REA_SC=[
  {id:'rea-kammerflimmern',stw:'RD 3 · Person leblos',pat:'Mann, ca. 60 J., beim Bäcker zusammengebrochen. Ein Passant drückt bereits.',
   start:'vf',cause:'Kardial (vermutlich Herzinfarkt)',hint:'Beobachteter Kollaps, Passant hat sofort mit der Herzdruckmassage begonnen.',
   title:'Kammerflimmern'},
  {id:'rea-bolus',stw:'RD 3 · Person bewusstlos',pat:'Frau, ca. 70 J., im Restaurant beim Essen blau angelaufen, jetzt bewusstlos.',
   start:'asys',cause:'Hypoxie durch Fremdkörper (Bolus)',hint:'Beim Essen plötzlich keine Luft mehr bekommen, dann zusammengesackt.',
   title:'Hypoxischer Kreislaufstillstand (Bolus)'}
];
const REA_RHY={vf:'Kammerflimmern',asys:'Asystolie',pea:'Organisierter Rhythmus ohne Puls (PEA)',rosc:'Organisierter Rhythmus',flat:'—'};
const REA_CYCLE=20; // Sekunden Spielzeit je 2-Minuten-Zyklus
let R=null;

function reaRole(){return ROLE;}
function reaFmt(sec){return fmtT(Math.round(sec));}
function reaMin(){return R.cyc*2+R.tc/REA_CYCLE*2;} // Rea-Zeit in Minuten
function reaLog(t,kind){R.log.push({m:reaMin(),t,kind:kind||''});}
function reaErr(t,schwer){R.err.push({t,schwer:!!schwer});if(schwer)R.gross++;reaFb(t,'no');buzz([60,40,60]);}
function reaFb(t,k){const el=$('#rea-fb');if(!el)return;el.innerHTML=`<div class="fb ${k==='no'?'no':k==='warn'?'warn':'ok'} slim"><div>${esc(t)}</div></div>`;clearTimeout(R&&R.fbT);if(R)R.fbT=setTimeout(()=>{if(el)el.innerHTML='';},3200);}

function reaStart(id){
  const sc=REA_SC.find(s=>s.id===id)||REA_SC[Math.floor(Math.random()*REA_SC.length)];
  R={sc,step:'check',cyc:0,tc:0,rhythm:sc.start,shocks:0,adr:[],amio:[],access:null,pads:false,sga:false,fk:false,na:false,naCyc:null,
     taps:[],good:0,total:0,combo:0,best:0,auto:false,vent:0,need2:false,cnt:0,handsOff:[],pauseStart:null,firstShockMin:null,
     log:[],err:[],gross:0,shockWrong:0,shockMissed:0,rosc:false,post:0,postOk:0,ended:false,t0:performance.now()};
  $('#rea').hidden=false;$('#rea').scrollTop=0;
  $('#rea-stw').textContent=sc.stw;$('#rea-pat').textContent=sc.pat;
  reaRender();reaMonitor();
}

/* ---------- Ablauf ---------- */
const REA_CHECK=[
  {q:'Du kommst an. Was zuerst?',o:[['Ansprechen, Atemweg frei machen, Atmung prüfen (max. 10 s)',1],['Sofort i.v.-Zugang legen',0,'Ohne Befund keine Maßnahme. Erst Bewusstsein und Atmung prüfen.'],['Blutzucker messen',0,'Bei einer leblosen Person zuerst Bewusstsein und Atmung prüfen.']]},
  {q:'Keine Reaktion, nur vereinzelte Schnappatmung. Jetzt?',o:[['Reanimation: Herzdruckmassage, Defi holen, NA nachfordern',1],['Stabile Seitenlage',0,'Schnappatmung ist keine normale Atmung. Das ist ein Kreislaufstillstand.',1],['Puls 60 Sekunden suchen',0,'Zu lange Pause. Max. 10 Sekunden prüfen, dann drücken.']]}
];
function reaRender(){
  const box=$('#rea-main');if(!box||!R)return;
  const ns=reaRole()==='ns';
  if(R.step==='check'){const Q=REA_CHECK[R.ci||0];
    box.innerHTML=`<div class="qcard"><span class="label">Ersteinschätzung</span><h3>${esc(Q.q)}</h3><div class="opts">${Q.o.map((o,i)=>`<button type="button" class="opt" data-rc="${i}">${esc(o[0])}</button>`).join('')}</div></div>`;return;}
  if(R.step==='cpr'){
    const lock=t=>`<span class="badge b-ns">${t}</span>`;
    const nsBtn=(id,label,dis,extra)=>`<button type="button" class="ract${dis?' done':''}" data-ra="${id}" ${dis?'disabled':''}>${label}${extra||''}</button>`;
    const shAmioNA=REGION==='sh';
    box.innerHTML=`
     <div class="cprpad">
       <div class="cprhead"><span class="label" id="rea-mode">${R.sga?'Durchgehend drücken · Beatmung 10/min':'30 : 2'}</span><span class="label" id="rea-combo"></span></div>
       <button type="button" class="press" id="rea-press" aria-label="Drücken"><span class="beat" id="rea-beat"></span><b id="rea-presslbl">DRÜCKEN</b><small id="rea-rate">Takt 100–120/min</small></button>
       <div class="cprbar"><i id="rea-cbar"></i></div>
       <label class="autochk"><input type="checkbox" id="rea-auto" ${R.auto?'checked':''}> Kollege drückt (weniger XP)</label>
     </div>
     <div id="rea-fb"></div>
     <div class="agroup"><span class="sub">Maßnahmen · laufen parallel zur Herzdruckmassage</span><div class="racts">
       ${nsBtn('pads','Defi-Pads kleben',R.pads)}
       ${nsBtn('na','NA nachfordern',R.na)}
       ${nsBtn('fk','Atemweg prüfen: Fremdkörper?',R.fk||R.sc.id!=='rea-bolus'&&R.fkChecked)}
       ${ns?nsBtn('iv','i.v.-Zugang',!!R.access):''}
       ${ns?nsBtn('io','i.o.-Zugang',!!R.access):''}
       ${ns?nsBtn('sga','Supraglottischer Atemweg',R.sga):''}
       ${ns?nsBtn('adr','Adrenalin 1 mg',false,lock('NotSan')):''}
       ${ns?nsBtn('amio',`Amiodaron ${R.amio.length?'150':'300'} mg`,R.amio.length>=2,shAmioNA?lock('über NA'):lock('NotSan')):''}
       ${nsBtn('ursache','Ursachen: 4 H / HITS',false)}
     </div>${ns?'':'<p class="hint">Zugang, Medikamente und Atemwegssicherung übernimmt dein NotSan oder der NA.</p>'}</div>`;
    return;}
  if(R.step==='analyse'){
    const opts=ns?[['shock','Schockbar: Schock abgeben, alle weg vom Patienten'],['noshock','Nicht schockbar: sofort weiterdrücken'],['pulse','Organisierter Rhythmus: Puls tasten']]
      :[['shock',R.rhythm==='vf'?'Defi: „Schock empfohlen“ → Alle weg, Schock auslösen':'Schock auslösen'],['noshock',R.rhythm==='vf'?'Sofort weiterdrücken':'Defi: „Kein Schock empfohlen“ → sofort weiterdrücken'],['pulse','Lebenszeichen und Puls prüfen']];
    box.innerHTML=`<div class="qcard"><span class="label">Rhythmusanalyse · Hände weg · Pause läuft</span><h3>${ns?'Was zeigt der Monitor?':'Der Defi analysiert …'}</h3>${!ns&&R.rhythm==='rosc'?'<p class="hint">Der Patient bewegt sich und hustet.</p>':''}<div class="opts">${opts.map(o=>`<button type="button" class="opt" data-an="${o[0]}">${esc(o[1])}</button>`).join('')}</div><div id="rea-fb"></div></div>`;return;}
  if(R.step==='aftershock'){
    box.innerHTML=`<div class="qcard"><span class="label">Schock abgegeben</span><h3>Und jetzt?</h3><div class="opts"><button type="button" class="opt" data-as="cpr">Sofort weiterdrücken, 2 Minuten</button><button type="button" class="opt" data-as="pulse">Erst Puls tasten</button></div><div id="rea-fb"></div></div>`;return;}
  if(R.step==='cause'){
    const list=[['hypox','Hypoxie'],['hypovol','Hypovolämie'],['kalium','Hypo-/Hyperkaliämie, metabolisch'],['hypoth','Hypothermie'],['tamp','Herzbeuteltamponade'],['intox','Intoxikation'],['thromb','Thromboembolie (LAE, Herzinfarkt)'],['pneu','Spannungspneumothorax']];
    box.innerHTML=`<div class="qcard"><span class="label">4 H / HITS · Kollege drückt weiter</span><h3>Welche Ursache passt?</h3><p class="hint">${esc(R.sc.hint)}${R.ventFail?' Bei der Beatmung hebt sich der Brustkorb nicht.':''}</p><div class="opts two">${list.map(o=>`<button type="button" class="opt" data-cz="${o[0]}">${o[1]}</button>`).join('')}</div><button type="button" class="btn ghost" data-cz="back">Zurück</button></div>`;return;}
  if(R.step==='post'){
    const Q=REA_POST[R.post];
    box.innerHTML=`<div class="qcard"><span class="label">ROSC · Postreanimation ${R.post+1}/${REA_POST.length} · ${Q.ph}</span><h3>${esc(Q.q)}</h3><div class="opts">${Q.o.map((o,i)=>`<button type="button" class="opt" data-po="${i}">${esc(o[0])}</button>`).join('')}</div><div id="rea-fb"></div></div>`;return;}
}
const REA_POST=[
  {ph:'B',q:'Spontanatmung suffizient. Welches SpO₂-Ziel?',o:[['> 94 %',1],['100 % um jeden Preis',0],['88–92 %',0]]},
  {ph:'B',q:'Patient wird weiter beatmet. etCO₂-Ziel?',o:[['40 mmHg',1],['20 mmHg',0],['60 mmHg',0]]},
  {ph:'C',q:'Was als Nächstes im C?',o:[['12-Kanal-EKG umgehend, Zielblutdruck sys. > 100 mmHg',1],['Erst nach Ankunft in der Klinik ein EKG',0],['Blutdruck senken auf unter 100 mmHg sys.',0]]},
  {ph:'D',q:'Und im D?',o:[['GCS, Pupillen, Blutzucker',1],['Nichts, der Patient ist ja bewusstlos',0],['Nur Pupillen',0]]}
];

/* ---------- Drücken im Takt ---------- */
function reaPress(){
  if(!R||R.step!=='cpr')return;
  if(R.need2){reaVent();return;}
  const now=performance.now();R.taps.push(now);if(R.taps.length>6)R.taps.shift();
  R.total++;R.cnt++;
  let rate=null;if(R.taps.length>=3){const d=(R.taps[R.taps.length-1]-R.taps[0])/(R.taps.length-1);rate=Math.round(60000/d);}
  const ok=rate&&rate>=100&&rate<=120;
  if(ok){R.good++;R.combo++;R.best=Math.max(R.best,R.combo);}else if(rate){R.combo=0;}
  const r=$('#rea-rate');if(r)r.textContent=rate?`${rate}/min ${ok?'✓':rate<100?'· schneller':'· langsamer'}`:'Takt 100–120/min';
  const pr=$('#rea-press');if(pr){pr.classList.toggle('ok',!!ok);pr.classList.remove('hit');void pr.offsetWidth;pr.classList.add('hit');}
  const c=$('#rea-combo');if(c)c.textContent=R.combo>=10?`🔥 ${R.combo} im Takt`:'';
  if(!R.sga&&R.cnt>=30){R.need2=true;R.vent=0;reaVentUI();}
}
function reaVentUI(){const l=$('#rea-presslbl'),r=$('#rea-rate'),p=$('#rea-press');if(!l)return;
  if(R.need2){l.textContent=`BEATMEN ${R.vent+1}/2`;r.textContent='Brustkorb soll sich heben';p.classList.add('vent');}
  else{l.textContent='DRÜCKEN';r.textContent='Takt 100–120/min';p.classList.remove('vent');}}
function reaVent(){
  R.vent++;
  if(R.sc.id==='rea-bolus'&&!R.fk){R.ventFail=(R.ventFail||0)+1;if(R.ventFail===2)reaFb('Brustkorb hebt sich nicht. Nach 2 erfolglosen Beatmungen an eine Verlegung der Atemwege denken.','warn');}
  if(R.vent>=2){R.need2=false;R.cnt=0;R.taps=[];}
  reaVentUI();
}

/* ---------- Maßnahmen ---------- */
function reaAction(a){
  const ns=reaRole()==='ns';const m=reaMin();
  if(a==='pads'){R.pads=true;reaLog('Defi-Pads geklebt');reaFb('Pads kleben. Analyse am Ende des Zyklus.','ok');}
  if(a==='na'){R.na=true;R.naCyc=R.cyc+1;reaLog('NA nachgefordert');reaFb('NA ist alarmiert.','ok');}
  if(a==='fk'){R.fkChecked=true;
    if(R.sc.id==='rea-bolus'){R.fk=true;reaLog(ns?'Laryngoskopie + Magill: Bolus entfernt':'NotSan: Laryngoskopie + Magill, Bolus entfernt','ok');reaFb(ns?'Direkte Laryngoskopie: Fleischstück mit der Magill-Zange entfernt.':'Dein NotSan entfernt per Laryngoskop und Magill-Zange ein Fleischstück.','ok');}
    else reaFb('Atemweg frei, kein Fremdkörper.','ok');}
  if(a==='iv'||a==='io'){R.access=a;reaLog(a==='iv'?'i.v.-Zugang':'i.o.-Zugang');reaFb(a==='iv'?'i.v.-Zugang liegt.':'i.o.-Zugang liegt.','ok');}
  if(a==='sga'){R.sga=true;R.need2=false;R.cnt=0;reaLog('Supraglottischer Atemweg');reaFb('Atemweg gesichert: jetzt durchgehend drücken, Beatmung 10/min.','ok');const md=$('#rea-mode');if(md)md.textContent='Durchgehend drücken · Beatmung 10/min';reaVentUI();}
  if(a==='adr')reaAdr(true);
  if(a==='amio')reaAmio(true);
  if(a==='ursache'){R.step='cause';reaRender();return;}
  reaRender();
}
function reaAdr(byPlayer){
  const m=reaMin();const last=R.adr[R.adr.length-1];
  if(!R.access){reaFb('Erst einen Zugang legen (i.v., sonst i.o.).','warn');return false;}
  if(byPlayer&&R.rhythm==='vf'&&R.shocks<3){reaErr('Adrenalin zu früh: bei Kammerflimmern erst nach dem 3. Schock.');return false;}
  if(last!=null&&m-last<3){if(byPlayer)reaErr(`Adrenalin zu früh: letzte Gabe vor ${Math.round(m-last)} min. Wiederholung alle 3–5 Minuten.`);return false;}
  R.adr.push(m);reaLog(`${byPlayer?'':'NotSan: '}Adrenalin 1 mg ${R.access==='io'?'i.o.':'i.v.'}`);if(byPlayer)reaFb('Adrenalin 1 mg gegeben.','ok');return true;
}
function reaAmio(byPlayer){
  if(REGION==='sh'&&!(R.naCyc!=null&&R.cyc>=R.naCyc)){reaFb('In SH gehört Amiodaron bei der Reanimation nicht zu den NotSan-Medikamenten. Erst wenn der NA da ist.','warn');return false;}
  if(!R.access){reaFb('Erst einen Zugang legen.','warn');return false;}
  const need=R.amio.length?5:3;
  if(R.shocks<need){if(byPlayer)reaErr(`Amiodaron zu früh: ${R.amio.length?'150 mg nach dem 5.':'300 mg nach dem 3.'} Schock.`);return false;}
  const d=R.amio.length?150:300;R.amio.push(reaMin());reaLog(`${REGION==='sh'?'NA: ':byPlayer?'':'NotSan: '}Amiodaron ${d} mg`);if(byPlayer)reaFb(`Amiodaron ${d} mg gegeben.`,'ok');return true;
}
function reaCause(c){
  if(c==='back'){R.step='cpr';reaRender();return;}
  const right=R.sc.id==='rea-bolus'?'hypox':'thromb';
  if(c===right){reaLog('Ursache erkannt: '+R.sc.cause,'ok');R.causeOk=true;R.step='cpr';reaRender();reaFb(c==='hypox'?'Richtig: Hypoxie. Atemweg prüfen, Fremdkörper entfernen.':'Richtig: vermutlich Herzinfarkt. Nach ROSC an die PCI-Klinik denken.','ok');}
  else{R.causeWrong=(R.causeWrong||0)+1;R.step='cpr';reaRender();reaFb('Passt nicht zu den Hinweisen. Weiter drücken und nochmal überlegen.','warn');}
}

/* ---------- Zyklus und Analyse ---------- */
function reaTick(dt){
  if(!R||R.ended)return;
  if(R.step==='cpr'||R.step==='cause'){
    R.tc+=dt;
    if(R.auto&&R.step==='cpr'){R.autoAcc=(R.autoAcc||0)+dt;while(R.autoAcc>.545){R.autoAcc-=.545;R.total++;R.good++;}}
    const b=$('#rea-cbar');if(b)b.style.width=Math.min(100,R.tc/REA_CYCLE*100)+'%';
    if(R.tc>=REA_CYCLE)reaEndCycle();
  }
  const ck=$('#rea-clock');if(ck)ck.textContent=reaFmt(reaMin()*60);
}
function reaEndCycle(){
  if(!R||R.ended)return;
  R.cyc++;R.tc=0;R.need2=false;R.cnt=0;R.taps=[];
  reaTeam();
  if(!R.pads){reaErr('Defi-Pads waren nicht geklebt. Ohne Pads keine Analyse, wertvolle Zeit verloren.');R.pads=true;R.tc=REA_CYCLE*.5;reaRender();return;}
  if(R.cyc===1&&!R.na){reaErr('NA nicht nachgefordert. Bei Reanimation immer sofort den NA nachfordern.');R.na=true;R.naCyc=R.cyc+1;}
  R.step='analyse';R.pauseStart=performance.now();reaRender();reaMonitor();chime([440],.08,'square');
}
/* Was das Team im RS-Modus übernimmt (Zugang, Medikamente, Atemweg) */
function reaTeam(){
  if(reaRole()==='ns')return;
  if(!R.access&&R.cyc>=1){R.access='iv';reaLog('NotSan: i.v.-Zugang');}
  if(R.cyc>=2&&!R.sga&&R.sc.id!=='rea-bolus'){R.sga=true;reaLog('NotSan: Supraglottischer Atemweg');}
  if(R.rhythm!=='vf'||R.shocks>=3)reaAdr(false);
  if(R.rhythm==='vf')reaAmio(false);
  if(R.sc.id==='rea-bolus'&&!R.fk&&R.cyc>=3){R.fk=true;R.fkLate=true;reaLog('NotSan: Laryngoskopie + Magill, Bolus entfernt');}
}
/* Rhythmus-Verlauf je Szenario */
function reaNextRhythm(){
  const sc=R.sc.id;
  if(sc==='rea-kammerflimmern'){
    const drugs=R.adr.length>=1&&(R.amio.length>=1);
    if((R.shocks>=4&&drugs)||R.shocks>=7)R.rhythm='rosc';
  }else{
    if(R.fk&&R.adr.length&&R.rhythm==='asys')R.rhythm='pea';
    else if(R.fk&&R.adr.length&&R.rhythm==='pea'&&R.cyc-(R.peaCyc||R.cyc)>=0){R.rhythm='rosc';}
    if(R.rhythm==='pea'&&R.peaCyc==null)R.peaCyc=R.cyc;
    if(R.cyc>=8)R.rhythm='rosc';
  }
}
function reaAnalyse(c){
  const ns=reaRole()==='ns';const rh=R.rhythm;const pause=(performance.now()-R.pauseStart)/1000;
  const resume=()=>{R.handsOff.push(Math.min(30,(performance.now()-R.pauseStart)/1000));R.step='cpr';reaNextRhythm();reaRender();reaMonitor();};
  if(c==='shock'){
    if(rh!=='vf'){reaErr(rh==='rosc'?'Schock bei einem organisierten Rhythmus mit Puls: gefährlich!':'Asystolie und PEA sind nicht schockbar. Schock ist hier falsch.',true);R.shockWrong++;resume();return;}
    R.shocks++;if(R.firstShockMin==null)R.firstShockMin=reaMin();reaLog(`Schock ${R.shocks}`);chime([880,1320],.1,'square');buzz([120]);
    R.step='aftershock';reaRender();return;}
  if(c==='noshock'){
    if(rh==='vf'){reaErr('Kammerflimmern ist schockbar. Schock verpasst.');R.shockMissed++;resume();return;}
    if(rh==='rosc'){reaFb(ns?'Organisierter Rhythmus: erst Puls tasten.':'Der Patient bewegt sich: Lebenszeichen prüfen.','warn');return;}
    reaLog('Nicht schockbar, weiter');resume();return;}
  if(c==='pulse'){
    if(rh==='vf'){reaErr('Kammerflimmern hat keinen Puls. Pulssuche kostet Zeit. Schock!');R.shockMissed++;resume();return;}
    if(rh==='asys'){reaFb('Kein Puls. Bei Asystolie nicht lange suchen, sofort weiterdrücken.','warn');resume();return;}
    if(rh==='pea'){reaLog('Puls getastet: kein Puls (PEA), weiter');reaFb('Kein Puls: PEA. Weiterdrücken.','warn');resume();return;}
    R.handsOff.push(Math.min(30,pause));reaRosc();return;}
}
function reaAfterShock(c){
  if(c==='pulse'){reaErr('Nach dem Schock sofort weiterdrücken, Puls erst bei der nächsten Analyse.');}
  R.handsOff.push(Math.min(30,(performance.now()-R.pauseStart)/1000));R.step='cpr';reaNextRhythm();reaRender();reaMonitor();
}
function reaRosc(){
  R.rosc=true;R.rhythm='rosc';reaLog('ROSC – Puls tastbar','ok');chime([523,659,784,1047],.11);buzz([30,30,30,30,80]);pop('ROSC!');
  R.step='post';R.post=0;reaRender();reaMonitor();
}
function reaPost(i){
  const Q=REA_POST[R.post];const o=Q.o[i];
  if(o[1]){R.postOk++;}else reaErr(`Postreanimation ${Q.ph}: richtig wäre „${Q.o.find(x=>x[1])[0]}“.`);
  R.post++;if(R.post>=REA_POST.length){reaFinish();return;}reaRender();
}

/* ---------- Monitor ---------- */
let reaRaf=null,reaLast=0;
function reaWave(ph,rh,t){
  if(rh==='vf')return .35*Math.sin(t*37)+.22*Math.sin(t*23+1)+.12*Math.sin(t*61);
  if(rh==='asys')return .02*Math.sin(t*3);
  const g=(x,m,s,a)=>a*Math.exp(-((x-m)**2)/(2*s*s));
  if(rh==='pea')return g(ph,.2,.03,.08)+g(ph,.3,.012,.7)+g(ph,.5,.05,.15);
  return g(ph,.15,.025,.12)+g(ph,.25,.01,1)+g(ph,.27,.009,-.25)+g(ph,.45,.04,.22);
}
function reaMonitor(){
  const c=$('#rea-ecg');if(!c||!R)return;const dpr=Math.min(2,window.devicePixelRatio||1);
  c.width=c.clientWidth*dpr;c.height=c.clientHeight*dpr;const ctx=c.getContext('2d');
  const css=getComputedStyle(document.documentElement);const col=css.getPropertyValue('--mon-hf').trim()||'#3BE38A',bg=css.getPropertyValue('--mon-bg').trim()||'#061017';
  const lbl=$('#rea-rhy');
  const showRhy=R.step==='analyse'||R.step==='post'||R.step==='check'?true:false;
  if(lbl)lbl.textContent=R.step==='check'?'Monitor noch nicht angeschlossen':R.step==='cpr'||R.step==='cause'||R.step==='aftershock'?'Artefakte durch Herzdruckmassage':(reaRole()==='ns'||R.rhythm==='rosc'?REA_RHY[R.rhythm]:'AED-Modus');
  const hr=R.rhythm==='pea'?40:R.rhythm==='rosc'?96:60;
  const draw=t=>{ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height);ctx.strokeStyle=col;ctx.lineWidth=2*dpr;ctx.beginPath();
    const W=c.width,H=c.height;
    for(let x=0;x<W;x++){const tt=t+x/(110*dpr);let v;
      if(R.step==='check')v=0;
      else if(R.step==='cpr'||R.step==='cause'||R.step==='aftershock')v=.45*Math.sin(tt*Math.PI*2*1.83)+.05*Math.sin(tt*31);
      else v=reaWave((tt*hr/60)%1,R.rhythm,tt);
      const y=H*.55-v*H*.4;x?ctx.lineTo(x,y):ctx.moveTo(x,y);}
    ctx.stroke();};
  if(REDUCED){draw(0);return;}
  if(reaRaf)cancelAnimationFrame(reaRaf);
  const tick=now=>{if(!R||$('#rea').hidden){reaRaf=null;return;}const dt=reaLast?Math.min(.1,(now-reaLast)/1000):0;reaLast=now;reaTick(dt);draw(now/1000);
    const beat=$('#rea-beat');if(beat){const ph=(now/1000*110/60)%1;beat.style.opacity=ph<.18?1:.25;}
    reaRaf=requestAnimationFrame(tick);};
  reaLast=0;reaRaf=requestAnimationFrame(tick);
}
/* Bei reduzierter Bewegung läuft die Uhr über ein Intervall statt über die Animation */
setInterval(()=>{if(REDUCED&&R&&!R.ended&&!$('#rea').hidden)reaTick(.25);},250);

/* ---------- Abschluss ---------- */
function reaFinish(){
  R.ended=true;R.step='end';if(reaRaf)cancelAnimationFrame(reaRaf);reaRaf=null;
  const ns=reaRole()==='ns';const sc=R.sc;
  const ho=R.handsOff.length?R.handsOff.reduce((a,b)=>a+b,0)/R.handsOff.length:0;
  const qual=R.total?Math.round(R.good/R.total*100):0;
  const checks=[];
  const add=(ok,t,warn)=>checks.push({ok,t,warn});
  add(R.handsOff.length&&ho<=10,`Pause je Analyse: Ø ${ho.toFixed(1)} s ${ho<=5?'(top, unter 5 s)':ho<=10?'(gut, Ziel unter 5 s)':'(zu lang, Ziel unter 5 s)'}`,ho>5&&ho<=10);
  add(qual>=70,`Drücken im Takt 100–120/min: ${qual} %${R.auto?' (Kollege hat gedrückt)':''}`);
  if(sc.start==='vf')add(R.firstShockMin!=null&&R.firstShockMin<=2.1,`Erster Schock nach ${R.firstShockMin!=null?Math.round(R.firstShockMin*60)+' s':'—'} Rea-Zeit`);
  add(!R.shockWrong&&!R.shockMissed,`Schockentscheidungen: ${R.shockWrong+R.shockMissed?R.shockWrong+' falsch, '+R.shockMissed+' verpasst':'alle richtig'}`);
  if(sc.start==='vf')add(R.adr.length>0,`Adrenalin: ${R.adr.length?R.adr.map(m=>Math.round(m)+'. min').join(', '):'nicht gegeben'} (nach dem 3. Schock, dann alle 3–5 min)`);
  else add(R.adr.length>0&&R.adr[0]<=4.1,`Adrenalin: ${R.adr.length?R.adr.map(m=>Math.round(m)+'. min').join(', '):'nicht gegeben'} (bei Asystolie/PEA so früh wie möglich)`);
  if(sc.start==='vf')add(R.amio.length>0,`Amiodaron: ${R.amio.length?R.amio.length+'× gegeben':'nicht gegeben'} (300 mg nach dem 3., 150 mg nach dem 5. Schock${REGION==='sh'?', in SH durch den NA':''})`);
  if(sc.id==='rea-bolus')add(R.fk&&!R.fkLate,R.fk&&!R.fkLate?'Fremdkörper erkannt und entfernt':'Fremdkörper zu spät erkannt: Brustkorb hob sich nicht bei der Beatmung');
  add(R.postOk===REA_POST.length,`Postreanimation: ${R.postOk}/${REA_POST.length} richtig`);
  const nOk=checks.filter(c=>c.ok).length;const errors=R.err.length;
  let stars=errors===0&&nOk===checks.length?3:errors<=2?2:1;if(R.gross)stars=1;
  const base=Math.round((40+stars*15+(R.auto?0:Math.min(30,Math.round(qual/4)))+R.best/5));
  let xp=base+(has('schulung')?Math.round(base*.1):0),coins=20+stars*10+(has('defi')?5:0);
  const G=applyShift(xp,coins);
  S.rea=S.rea||{};const st=S.rea[sc.id]=S.rea[sc.id]||{plays:0,best:0};st.plays++;st.best=Math.max(st.best,stars);
  save();
  const star=on=>`<svg viewBox="0 0 24 24" class="${on?'on':''}"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z"/></svg>`;
  $('#debriefinner').innerHTML=`
   <div class="result">
     <span class="label">Reanimation · ${esc(sc.stw)} · ${esc(sc.title)}</span>
     <div class="stars">${star(stars>=1)}${star(stars>=2)}${star(stars>=3)}</div>
     <h1>${stars===3?'Lehrbuch-Rea!':stars===2?'ROSC erreicht':'Patient übergeben'}</h1>
     <div class="sumrow"><div><span class="label">Rea-Zeit</span><strong>${reaFmt(reaMin()*60)}</strong></div><div><span class="label">Schocks</span><strong>${R.shocks}</strong></div><div><span class="label">Bester Takt</span><strong>${R.best}×</strong></div></div>
     <div class="gains"><span class="gain xp">+${G.xp} XP</span><span class="gain co">+${G.coins} Münzen</span><span class="gain" style="color:var(--accent)">Serie ${S.streak}</span></div>
     ${G.streakMsg?`<span style="font-size:14px;color:var(--muted)">${G.streakMsg}</span>`:''}
     ${G.after>G.before?`<div class="lvlup">LEVEL ${G.after} · ${RANKS[Math.min(G.after-1,RANKS.length-1)].toUpperCase()}<small>+1 Schicht-Freeze</small></div>`:''}
     ${G.loot?`<div class="loot">${ic('gift')}<div><strong>Seltener Fund: ${G.loot.n}</strong><div style="font-size:14px;color:var(--muted)">${G.loot.d}</div></div></div>`:''}
   </div>
   <section class="reacheck"><h2>Deine Rea</h2><ul>${checks.map(c=>`<li class="${c.ok?'ok':c.warn?'warn':'no'}">${ic(c.ok?'check':'x')}<span>${esc(c.t)}</span></li>`).join('')}</ul></section>
   ${R.err.length?`<section class="reacheck"><h2>Was schiefging</h2><ul>${R.err.map(e=>`<li class="${e.schwer?'no':'warn'}">${ic('x')}<span>${esc(e.t)}</span></li>`).join('')}</ul></section>`:''}
   <section class="reacheck"><h2>Ablauf</h2><ol class="realog">${R.log.map(l=>`<li><b>${Math.floor(l.m)}:${String(Math.round((l.m%1)*60)).padStart(2,'0')}</b> ${esc(l.t)}</li>`).join('')}</ol></section>
   <section class="reacheck"><h2>Merke</h2><ul class="merkeL">
     <li>Drücken 100–120/min, 5–6 cm tief, 30 : 2. Nach Atemwegssicherung durchgehend drücken, Beatmung 10/min.</li>
     <li>Alle 2 Minuten Rhythmusanalyse, Pausen so kurz wie möglich. Nach dem Schock sofort weiterdrücken.</li>
     <li>Adrenalin 1 mg: bei Asystolie/PEA so früh wie möglich, bei Kammerflimmern nach dem 3. Schock, dann alle 3–5 min.</li>
     <li>${REGION==='sh'?'Amiodaron gehört in SH nicht zu den NotSan-Medikamenten der Reanimation (NA). Rea läuft nach ERC.':'Amiodaron 300 mg nach dem 3., 150 mg nach dem 5. Schock (SAA).'}</li>
     <li>Reversible Ursachen aktiv suchen: 4 H und HITS.</li></ul>
     <p class="foot">Quelle: ${esc(REA_SRC[REGION])}</p></section>
   <button class="btn acc next" id="tohome">ZUR WACHE</button>
   <button class="btn ghost" id="again">Nächste Rea</button>`;
  $('#rea').hidden=true;$('#debrief').hidden=false;$('#debrief').scrollTop=0;
  renderAll();
  $('#tohome').onclick=()=>{$('#debrief').hidden=true;showView('home');};
  $('#again').onclick=()=>{$('#debrief').hidden=true;reaStart(REA_SC.find(s=>s.id!==sc.id).id);};
}
function reaAbort(){R=null;if(reaRaf)cancelAnimationFrame(reaRaf);reaRaf=null;$('#rea').hidden=true;}

/* ---------- Ereignisse ---------- */
$('#rea').addEventListener('click',e=>{
  if(!R)return;const t=e.target;
  const rc=t.closest('[data-rc]');if(rc){const Q=REA_CHECK[R.ci||0];const o=Q.o[+rc.dataset.rc];
    if(o[1]){R.ci=(R.ci||0)+1;if(R.ci>=REA_CHECK.length){R.step='cpr';reaLog('Reanimation begonnen');R.t0=performance.now();}reaRender();reaMonitor();}
    else{rc.classList.add('wrong');rc.disabled=true;reaErr(o[2],!!o[3]);}return;}
  const ra=t.closest('[data-ra]');if(ra){reaAction(ra.dataset.ra);return;}
  const an=t.closest('[data-an]');if(an){reaAnalyse(an.dataset.an);return;}
  const as=t.closest('[data-as]');if(as){reaAfterShock(as.dataset.as);return;}
  const cz=t.closest('[data-cz]');if(cz){reaCause(cz.dataset.cz);return;}
  const po=t.closest('[data-po]');if(po){reaPost(+po.dataset.po);return;}
  if(t.closest('#rea-press')){if(e.detail===0)reaPress();return;} /* Tastatur; Finger/Maus über pointerdown */
  if(t.closest('#rea-x')){reaAbort();return;}
});
$('#rea').addEventListener('pointerdown',e=>{if(e.target.closest('#rea-press')){e.preventDefault();reaPress();}});
$('#rea').addEventListener('change',e=>{if(e.target.id==='rea-auto'&&R){R.auto=e.target.checked;}});
document.addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('button,input,textarea,select'))return;if(R&&!$('#rea').hidden&&R.step==='cpr'&&(e.code==='Space'||e.key===' ')){e.preventDefault();reaPress();}});
$('#go-rea').onclick=()=>reaStart();
