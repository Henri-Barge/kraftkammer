// KRAFTKAMMER – App-Logik
(function(){
'use strict';

// ---------- Zugriff & Zustand ----------
const UMAP = {};
DB.uebungen.forEach(u => UMAP[u.id] = u);
const U = id => UMAP[id];

const SPEICHER = 'kraftkammer_v1';

let state = {
  tab: 'heute',
  profil: null,
  xp: 0,
  handstandStufe: 1,
  rueckenLevel: 1,
  eigene: [],      // gespeicherte eigene Einheiten
  verlauf: [],     // abgeschlossene Einheiten
  plan: null
};

function laden(){
  try{
    const roh = localStorage.getItem(SPEICHER);
    if(roh){ Object.assign(state, JSON.parse(roh)); state.tab = 'heute'; }
  }catch(e){ console.warn('Speicher unlesbar', e); }
}
function speichern(){
  const {tab, ...rest} = state;
  localStorage.setItem(SPEICHER, JSON.stringify(rest));
}

// ---------- Helfer ----------
const $ = sel => document.querySelector(sel);
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function datumKey(d){ d = d || new Date(); const p = n => String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
function heuteIdx(){ return (new Date().getDay()+6)%7; } // Mo=0
function zeitFmt(sek){ const m = Math.floor(sek/60), s = sek%60; return m>0 ? m+':'+String(s).padStart(2,'0')+' min' : s+' s'; }
function levelPunkte(n){ let h=''; for(let i=1;i<=5;i++) h += '<i class="lvlpkt'+(i<=n?' an':'')+'"></i>'; return '<span class="lvlreihe" title="Schwierigkeit '+n+'/5">'+h+'</span>'; }

function wochenKey(d){
  d = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  d.setDate(d.getDate() + 3 - ((d.getDay()+6)%7));
  const jahr = d.getFullYear();
  const ersterDo = new Date(jahr,0,4);
  ersterDo.setDate(ersterDo.getDate() + 3 - ((ersterDo.getDay()+6)%7));
  const woche = 1 + Math.round((d - ersterDo) / 604800000);
  return jahr + '-' + String(woche).padStart(2,'0');
}

// ---------- Rang & XP ----------
function rangFuer(xp){
  let r = DB.raenge[0];
  DB.raenge.forEach(x => { if(xp >= x.ab) r = x; });
  return r;
}
function naechsterRang(xp){
  return DB.raenge.find(x => x.ab > xp) || null;
}
function medaille(r, groesse){
  groesse = groesse || 72;
  const gid = 'g'+r.name;
  return '<svg class="medaille" width="'+groesse+'" height="'+groesse+'" viewBox="0 0 100 100">'+
    '<defs><radialGradient id="'+gid+'" cx="35%" cy="30%"><stop offset="0%" stop-color="'+r.schein+'"/><stop offset="55%" stop-color="'+r.farbe+'"/><stop offset="100%" stop-color="#141210"/></radialGradient></defs>'+
    '<circle cx="50" cy="50" r="46" fill="url(#'+gid+')" stroke="'+r.schein+'" stroke-width="2"/>'+
    '<circle cx="50" cy="50" r="36" fill="none" stroke="'+r.schein+'" stroke-width="1.2" opacity=".55"/>'+
    '<path d="M50 20 L56 40 L77 40 L60 52 L66 73 L50 60 L34 73 L40 52 L23 40 L44 40 Z" fill="'+r.schein+'" opacity=".9"/>'+
    '<ellipse cx="38" cy="26" rx="16" ry="7" fill="#fff" opacity=".25" transform="rotate(-25 38 26)"/></svg>';
}

// ---------- Beschwerde-Logik ----------
function passtBeschwerden(u, p){
  const sr = u.schulterRisiko||0, rr = u.rueckenRisiko||0;
  if(p.schulter==='deutlich' && sr>=2) return false;
  if(p.schulter==='leicht' && sr>=3) return false;
  if(p.ruecken==='schmerzen' && rr>=2) return false;
  return true;
}
function ausweichUebung(u, p){
  const kandidaten = [u.leichter].concat(u.alt||[]).filter(Boolean);
  for(const id of kandidaten){ const k = U(id); if(k && passtBeschwerden(k,p)) return id; }
  return null;
}
function waehleAusKette(name, p){
  const stufen = DB.ketten[name];
  const ok = stufen.filter(s => s.abLevel <= p.level && passtBeschwerden(U(s.id), p));
  return ok.length ? ok[ok.length-1].id : stufen[0].id;
}

// ---------- Vorlagen auflösen ----------
function loeseVorlage(v, p){
  const items = [], gesehen = new Set();
  v.slots.forEach(slot => {
    if(slot.beiSchulter && p.schulter==='keine') return;
    if(slot.abLevel && p.level < slot.abLevel) return;
    let uid = slot.kette ? waehleAusKette(slot.kette, p) : slot.id;
    let u = U(uid);
    if(!u) return;
    if(!passtBeschwerden(u, p)){
      const ersatz = ausweichUebung(u, p);
      if(ersatz){ uid = ersatz; u = U(uid); } else return;
    }
    if(gesehen.has(uid)) return;
    gesehen.add(uid);
    items.push({ uid, dos: slot.dos || u.dos });
  });
  return items;
}

// ---------- Intelligentes Aufwärmen ----------
function warmupFuer(items, p){
  const strukturen = new Set(), subs = new Set();
  items.forEach(it => { const u = U(it.uid); u.strukturen.forEach(s => strukturen.add(s)); subs.add(u.sub); });
  const w = ['pulsmacher'];
  if(strukturen.has('handgelenk')) w.push('handgelenk_mobi');
  if(strukturen.has('schulter')){
    w.push('schulterkreisen','wandengel');
    if(subs.has('push')||subs.has('skill')) w.push('skapula_liegestuetz');
    if(subs.has('zug')) w.push('scap_pulls');
    if(p.schulter!=='keine') w.push('aussenrotation');
  }
  if(strukturen.has('huefte')||strukturen.has('knie')) w.push('hueftkreisen','beinpendel','luftkniebeuge');
  if(strukturen.has('ruecken')||strukturen.has('rumpf')) w.push('katze_kuh');
  if(p.ruecken!=='keine' && !w.includes('katze_kuh')) w.push('katze_kuh');
  if(p.ruecken!=='keine') w.push('beckenkippen');
  if(p.beweglichkeit==='eingeschraenkt') w.push('worlds_greatest');
  const haupt = new Set(items.map(i => i.uid));
  const fertig = [];
  w.forEach(id => {
    if(haupt.has(id) || fertig.some(f => f.uid===id)) return;
    const u = U(id);
    const dos = Object.assign({}, u.dos, {s:1});
    fertig.push({ uid:id, dos, warm:true });
  });
  return fertig.slice(0, 9);
}

// ---------- Beweglichkeits-Skalierung (für Dehn-Routinen) ----------
function skaliereMobi(items, p){
  const f = p.beweglichkeit==='gut' ? 0.75 : (p.beweglichkeit==='eingeschraenkt' ? 1.3 : 1);
  return items.map(it => {
    const u = U(it.uid);
    const dos = Object.assign({}, it.dos || u.dos);
    if(dos.z) dos.z = Math.max(15, Math.round(dos.z * f / 5) * 5);
    return Object.assign({}, it, {dos});
  });
}

// ---------- Wochenplan ----------
function planErstellen(p){
  const belegungen = {2:[0,3], 3:[0,2,4], 4:[0,1,3,4], 5:[0,1,2,4,5], 6:[0,1,2,3,4,5]};
  const rotationen = {
    2:['gk_a','gk_b'],
    3:['push_tag','zug_tag','bein_tag'],
    4:['push_tag','zug_tag','bein_tag','core_tag'],
    5:['push_tag','zug_tag','bein_tag','hantel_tag','core_tag'],
    6:['push_tag','zug_tag','bein_tag','hantel_tag','core_tag','gk_a']
  };
  const belegung = belegungen[p.frequenz] || belegungen[3];
  const rota = (rotationen[p.frequenz] || rotationen[3]).slice();
  if(p.level===1) rota[0] = 'gk_sanft';
  const tage = [null,null,null,null,null,null,null];
  belegung.forEach((d,i) => { tage[d] = rota[i]; });
  const ruhetage = [0,1,2,3,4,5,6].filter(d => !belegung.includes(d));
  return {
    tage,
    handstandTage: p.ziele.handstand ? belegung.slice(0, Math.min(4, belegung.length)) : [],
    mobiTage: p.ziele.mobil ? ruhetage.slice(0, 2) : [],
    rueckenTaeglich: p.ziele.ruecken
  };
}

// ---------- Statistik ----------
function wochenSerie(){
  if(!state.profil) return 0;
  const ziel = state.profil.frequenz;
  const proWoche = {};
  state.verlauf.forEach(v => {
    if(v.art==='haupt'){ const wk = wochenKey(new Date(v.datum+'T12:00:00')); proWoche[wk] = (proWoche[wk]||0)+1; }
  });
  let serie = 0;
  const jetzt = new Date();
  if((proWoche[wochenKey(jetzt)]||0) >= ziel) serie++;
  const d = new Date(jetzt);
  d.setDate(d.getDate()-7);
  while((proWoche[wochenKey(d)]||0) >= ziel){ serie++; d.setDate(d.getDate()-7); }
  return serie;
}
function dieseWoche(){
  const wk = wochenKey(new Date());
  return state.verlauf.filter(v => v.art==='haupt' && wochenKey(new Date(v.datum+'T12:00:00'))===wk).length;
}

// ---------- Hinweise je Profil ----------
function hinweiseFuer(u, alle){
  const p = state.profil || {};
  const h = [];
  if((alle || (p.groesse||0)>=190) && u.tall) h.push({label:'Für Große', text:u.tall});
  if((alle || p.schulter!=='keine') && u.schulter) h.push({label:'Schulter', text:u.schulter});
  if((alle || p.ruecken!=='keine') && u.ruecken) h.push({label:'Rücken', text:u.ruecken});
  if((alle || p.skoliose) && u.skoli) h.push({label:'Skoliose', text:u.skoli});
  if((alle || p.beweglichkeit==='eingeschraenkt') && u.flex) h.push({label:'Beweglichkeit', text:u.flex});
  if((alle || p.schlank) && u.polster) h.push({label:'Polster-Tipp', text:'Wenig natürliche Polsterung? Matte doppelt legen oder ein Handtuch unter Steißbein und Wirbel legen.'});
  return h;
}
function hinweisHtml(u, alle){
  return hinweiseFuer(u, alle).map(h => '<div class="hinweis"><span class="hinweis-label">'+h.label+'</span>'+esc(h.text)+'</div>').join('');
}

// ---------- Dosierung anzeigen ----------
function dosText(item){
  const u = U(item.uid), d = item.dos || u.dos;
  if(d.z){
    const halten = !item.warm && u.sub!=='sanft';
    return (d.s>1 ? d.s+' × ' : '')+d.z+' s'+(halten ? ' halten' : '');
  }
  return d.s+' × '+d.w;
}

// ================================================================
// ANSICHTEN
// ================================================================
let letzterTab = null;
function render(){
  const nav = $('#nav');
  nav.querySelectorAll('button').forEach(b => b.classList.toggle('an', b.dataset.tab===state.tab));
  const view = $('#view');
  if(!state.profil){ view.innerHTML=''; zeigeOnboarding(); return; }
  switch(state.tab){
    case 'heute': view.innerHTML = ansichtHeute(); break;
    case 'training': view.innerHTML = ansichtTraining(); break;
    case 'programme': view.innerHTML = ansichtProgramme(); break;
    case 'uebungen': view.innerHTML = ansichtUebungen(); break;
    case 'profil': view.innerHTML = ansichtProfil(); break;
  }
  if(letzterTab !== state.tab) window.scrollTo(0,0);
  letzterTab = state.tab;
}

// ---------- HEUTE ----------
function ansichtHeute(){
  const p = state.profil;
  const r = rangFuer(state.xp), nr = naechsterRang(state.xp);
  const fortschritt = nr ? Math.round(100*(state.xp-r.ab)/(nr.ab-r.ab)) : 100;
  const serie = wochenSerie(), woche = dieseWoche();
  const hi = heuteIdx();
  const plan = state.plan;

  let heuteHtml = '';
  const vid = plan && plan.tage[hi];
  if(vid){
    const v = DB.vorlagen.find(x => x.id===vid);
    heuteHtml += karteStart(v.name, v.fokus+' · '+v.dauer, 'start-vorlage', vid, 'HAUPTEINHEIT');
  } else {
    heuteHtml += '<div class="karte ruhig"><div class="karte-titel">Ruhetag</div><div class="karte-sub">Erholung baut den Muskel – heute höchstens Beweglichkeit oder das Rücken-Ritual.</div></div>';
  }
  if(plan && plan.handstandTage.includes(hi)){
    const st = DB.handstandStufen[state.handstandStufe-1];
    heuteHtml += karteStart('Handstand-Schule · Stufe '+st.nr, st.name+' – '+st.motto, 'start-handstand', '', 'SKILL · 15 MIN');
  }
  if(plan && plan.rueckenTaeglich){
    const rl = DB.rueckenLevels[state.rueckenLevel-1];
    heuteHtml += karteStart('Rücken-Ritual · Level '+rl.nr, rl.name+' – tägliche Pflege, ca. 10 min', 'start-ruecken', '', 'WIRBELSÄULE');
  }
  if(plan && plan.mobiTage.includes(hi)){
    heuteHtml += karteStart('Beweglichkeit', 'Ganzkörper-Geschmeidigkeit – idealer Ruhetags-Inhalt', 'start-mobi', 'mobi_ganz', 'MOBILITÄT');
  }

  const tagesChips = DB.wochentage.map((t,i) => {
    const belegt = plan && plan.tage[i];
    const erledigt = state.verlauf.some(v => v.datum===datumKey() && i===hi && v.art==='haupt');
    const kl = ['wtag']; if(i===hi) kl.push('istHeute'); if(belegt) kl.push('belegt'); if(i===hi && erledigt) kl.push('fertig');
    const v = belegt ? DB.vorlagen.find(x => x.id===belegt) : null;
    return '<div class="'+kl.join(' ')+'"><span>'+t+'</span><small>'+(v ? esc(v.name.split(' ')[0].replace(',','')) : '–')+'</small></div>';
  }).join('');

  return '<section class="rang-karte">'+
      medaille(r, 84)+
      '<div class="rang-info"><div class="rang-name">'+r.name+'</div>'+
      '<div class="xp-balken"><i style="width:'+fortschritt+'%"></i></div>'+
      '<div class="rang-sub">'+state.xp+' Funken'+(nr ? ' · '+(nr.ab-state.xp)+' bis '+nr.name : ' · Höchster Rang!')+'</div>'+
      '<div class="rang-sub">Woche: <b>'+woche+' / '+p.frequenz+'</b> Einheiten'+(serie>0 ? ' · <b>'+serie+'</b> Wochen in Serie ✦' : '')+'</div></div>'+
    '</section>'+
    '<h2>Heute, '+DB.wochentageLang[hi]+'</h2>'+heuteHtml+
    '<h2>Deine Woche</h2><div class="wochenreihe">'+tagesChips+'</div>'+
    '<div class="fussnote">Plan basiert auf deinem Profil ('+p.frequenz+'× pro Woche, Stufe '+['','Sanfter Start','Aufbau','Fortgeschritten'][p.level]+'). Ändern unter „Profil“.</div>';
}
function karteStart(titel, sub, aktion, wert, tag){
  return '<div class="karte klick" role="button" tabindex="0" data-a="'+aktion+'" data-wert="'+wert+'">'+
    (tag ? '<div class="karte-tag">'+tag+'</div>' : '')+
    '<div class="karte-titel">'+esc(titel)+'</div><div class="karte-sub">'+esc(sub)+'</div>'+
    '<div class="karte-pfeil">Starten ➤</div></div>';
}

// ---------- TRAINING ----------
let bauFilter = {suche:'', geraet:'', kat:''};
let bauListe = [];
let bauWarmup = true;

function ansichtTraining(){
  const p = state.profil;
  const vorlagenHtml = DB.vorlagen.map(v => {
    const items = loeseVorlage(v, p);
    return '<div class="karte vorlage">'+
      '<div class="karte-titel">'+esc(v.name)+'</div>'+
      '<div class="karte-sub">'+esc(v.fokus)+' · '+items.length+' Übungen · '+v.dauer+'</div>'+
      '<div class="knopfreihe"><button class="knopf gold" data-a="start-vorlage" data-wert="'+v.id+'">Starten</button>'+
      '<button class="knopf" data-a="zeig-vorlage" data-wert="'+v.id+'">Ansehen</button></div></div>';
  }).join('');

  const eigeneHtml = state.eigene.length ? state.eigene.map((e,i) =>
    '<div class="karte vorlage"><div class="karte-titel">'+esc(e.name)+'</div>'+
    '<div class="karte-sub">'+e.items.length+' Übungen · selbst gebaut</div>'+
    '<div class="knopfreihe"><button class="knopf gold" data-a="start-eigene" data-wert="'+i+'">Starten</button>'+
    '<button class="knopf" data-a="lade-eigene" data-wert="'+i+'">Bearbeiten</button>'+
    '<button class="knopf rot" data-a="loesch-eigene" data-wert="'+i+'">Löschen</button></div></div>'
  ).join('') : '<div class="fussnote">Noch keine eigenen Einheiten – baue dir unten eine zusammen.</div>';

  return '<h2>Fertige Einheiten</h2><div class="fussnote oben-eng">Automatisch an dein Level und deine Beschwerden angepasst – Übungen wechseln, wenn du stärker wirst.</div>'+
    vorlagenHtml+
    '<h2>Meine Einheiten</h2>'+eigeneHtml+
    '<h2>Baukasten</h2>'+baukastenHtml();
}

function baukastenHtml(){
  const geraete = ['','Barren','Klimmzugstange','Hanteln','Bank','Matte'];
  const kats = [['','Alle'],['kraft','Kraft'],['handstand','Handstand'],['mobi','Mobilität'],['ruecken','Rücken'],['warmup','Aufwärmen']];
  const gefiltert = DB.uebungen.filter(u => {
    if(bauFilter.suche && !u.name.toLowerCase().includes(bauFilter.suche.toLowerCase())) return false;
    if(bauFilter.geraet && !u.geraet.includes(bauFilter.geraet)) return false;
    if(bauFilter.kat && !u.tags.includes(bauFilter.kat)) return false;
    return true;
  });
  const liste = gefiltert.map(u =>
    '<div class="bau-zeile"><div class="bau-zeile-info" role="button" tabindex="0" data-a="zeig-uebung" data-wert="'+u.id+'"><b>'+esc(u.name)+'</b> '+levelPunkte(u.level)+
    '<small>'+esc(u.muskeln.slice(0,3).join(', '))+'</small></div>'+
    '<button class="knopf mini gold" data-a="bau-plus" data-wert="'+u.id+'">+</button></div>'
  ).join('') || '<div class="fussnote">Nichts gefunden.</div>';

  const gewaehlt = bauListe.length ? bauListe.map((it,i) => {
    const u = U(it.uid);
    return '<div class="bau-zeile gewaehlt"><div class="bau-zeile-info"><b>'+esc(u.name)+'</b><small>'+dosText(it)+'</small></div>'+
      '<span class="bau-knoepfe">'+
      '<button class="knopf mini" data-a="bau-dose" data-wert="'+i+'">⚙</button>'+
      '<button class="knopf mini" data-a="bau-hoch" data-wert="'+i+'">▲</button>'+
      '<button class="knopf mini" data-a="bau-runter" data-wert="'+i+'">▼</button>'+
      '<button class="knopf mini rot" data-a="bau-weg" data-wert="'+i+'">✕</button></span></div>';
  }).join('') : '<div class="fussnote">Tippe bei den Übungen auf „+“, um deine Einheit zu füllen.</div>';

  return '<div class="karte">'+
    '<div class="filterreihe"><input id="bau-suche" type="search" placeholder="Übung suchen …" value="'+esc(bauFilter.suche)+'">'+
    '<select id="bau-geraet">'+geraete.map(g => '<option value="'+g+'"'+(bauFilter.geraet===g?' selected':'')+'>'+(g||'Alle Geräte')+'</option>').join('')+'</select>'+
    '<select id="bau-kat">'+kats.map(k => '<option value="'+k[0]+'"'+(bauFilter.kat===k[0]?' selected':'')+'>'+k[1]+'</option>').join('')+'</select></div>'+
    '<div class="bau-liste">'+liste+'</div></div>'+
    '<h3>Meine Einheit ('+bauListe.length+')</h3>'+gewaehlt+
    '<label class="schalter"><input type="checkbox" id="bau-warmup"'+(bauWarmup?' checked':'')+'> Intelligentes Aufwärmen automatisch davorsetzen</label>'+
    '<div class="knopfreihe">'+
    '<button class="knopf gold gross" data-a="bau-start"'+(bauListe.length?'':' disabled')+'>Einheit starten</button>'+
    '<button class="knopf" data-a="bau-speichern"'+(bauListe.length?'':' disabled')+'>Als Einheit speichern</button></div>';
}

// ---------- PROGRAMME ----------
function ansichtProgramme(){
  const p = state.profil;
  const st = DB.handstandStufen[state.handstandStufe-1];
  const stufenListe = DB.handstandStufen.map(s => {
    const status = s.nr < state.handstandStufe ? 'fertig' : (s.nr === state.handstandStufe ? 'aktiv' : 'zu');
    return '<div class="stufe '+status+'"><span class="stufe-nr">'+s.nr+'</span><div><b>'+esc(s.name)+'</b><small>'+esc(s.motto)+'</small></div></div>';
  }).join('');

  const rl = DB.rueckenLevels[state.rueckenLevel-1];
  const rlListe = DB.rueckenLevels.map(s => {
    const status = s.nr < state.rueckenLevel ? 'fertig' : (s.nr === state.rueckenLevel ? 'aktiv' : 'zu');
    return '<div class="stufe '+status+'"><span class="stufe-nr">'+s.nr+'</span><div><b>'+esc(s.name)+'</b><small>'+esc(s.motto)+'</small></div></div>';
  }).join('');

  const mobis = DB.mobiRoutinen.map(m =>
    '<div class="karte vorlage"><div class="karte-titel">'+esc(m.name)+'</div><div class="karte-sub">'+esc(m.ziel)+'</div>'+
    '<div class="knopfreihe"><button class="knopf gold" data-a="start-mobi" data-wert="'+m.id+'">Starten</button></div></div>'
  ).join('');

  const beweglichNotiz = {gut:'Du bist beweglich – die Haltezeiten sind für dich verkürzt.', mittel:'Standard-Haltezeiten für dich.', eingeschraenkt:'Haltezeiten für dich verlängert – Beweglichkeit braucht bei dir gerade etwas mehr Zeit.'}[p.beweglichkeit];

  return '<h2>Handstand-Schule</h2>'+
    '<div class="karte programm"><div class="karte-tag">GESTÜTZT LERNEN · STUFE '+st.nr+' VON 6</div>'+
    '<div class="karte-titel">'+esc(st.name)+'</div><div class="karte-sub">'+esc(st.motto)+'</div>'+
    '<div class="kriterium"><b>Aufstiegs-Ziel:</b> '+esc(st.kriterium)+'</div>'+
    '<div class="knopfreihe"><button class="knopf gold" data-a="start-handstand">Einheit starten (ca. 15 min)</button>'+
    (state.handstandStufe<6 ? '<button class="knopf" data-a="handstand-hoch">Ziel geschafft ➜ Stufe '+(st.nr+1)+'</button>' : '')+
    (state.handstandStufe>1 ? '<button class="knopf leise" data-a="handstand-runter">Stufe zurück</button>' : '')+'</div>'+
    '<div class="stufen-liste">'+stufenListe+'</div>'+
    (p.schulter==='deutlich' ? '<div class="hinweis"><span class="hinweis-label">Schulter</span>Mit deutlichen Schulterproblemen bleib bei Stufe 1–2, bis die Schulter-Werkstatt Wirkung zeigt – Überkopf-Belastung erst, wenn es beschwerdefrei geht.</div>' : '')+
    '</div>'+

    '<h2>Rücken-Ritual</h2>'+
    '<div class="karte programm"><div class="karte-tag">GESUNDE WIRBELSÄULE · LEVEL '+rl.nr+' VON 3</div>'+
    '<div class="karte-titel">'+esc(rl.name)+'</div><div class="karte-sub">'+esc(rl.motto)+'</div>'+
    '<div class="kriterium"><b>Aufstiegs-Ziel:</b> '+esc(rl.kriterium)+'</div>'+
    '<div class="knopfreihe"><button class="knopf gold" data-a="start-ruecken">Ritual starten (ca. 10 min)</button>'+
    (state.rueckenLevel<3 ? '<button class="knopf" data-a="ruecken-hoch">Ziel geschafft ➜ Level '+(rl.nr+1)+'</button>' : '')+
    (state.rueckenLevel>1 ? '<button class="knopf leise" data-a="ruecken-runter">Level zurück</button>' : '')+'</div>'+
    '<div class="stufen-liste">'+rlListe+'</div>'+
    (p.skoliose ? '<div class="hinweis"><span class="hinweis-label">Skoliose</span>Dein Ritual endet automatisch mit einem Zusatzblock: seitliche Dehnung und Koffertragen – beidseitig, mit Gefühl. Die individuelle Krümmungsrichtung besprichst du am besten einmal mit Physiotherapeut oder Ärztin.</div>' : '')+
    '<div class="hinweis"><span class="hinweis-label">Wichtig</span>Bei akuten, ausstrahlenden oder nächtlichen Schmerzen: erst ärztlich abklären. Die App ersetzt keine Diagnose – sie begleitet dich beim Aufbauen.</div>'+
    '</div>'+

    (p.schulter!=='keine' ?
      '<h2>Schulter-Werkstatt</h2><div class="karte programm"><div class="karte-tag">SCHULTER-PFLEGE</div>'+
      '<div class="karte-titel">'+esc(DB.schulterWerkstatt.name)+'</div><div class="karte-sub">'+esc(DB.schulterWerkstatt.ziel)+'</div>'+
      '<div class="knopfreihe"><button class="knopf gold" data-a="start-schulter">Starten (ca. 10 min)</button></div></div>' : '')+

    '<h2>Beweglichkeit</h2><div class="fussnote oben-eng">'+beweglichNotiz+'</div>'+mobis;
}

// ---------- ÜBUNGEN ----------
let bibFilter = {suche:'', geraet:'', kat:''};
function ansichtUebungen(){
  const geraete = ['','Barren','Klimmzugstange','Hanteln','Bank','Matte','Wand'];
  const kats = [['','Alle'],['kraft','Kraft'],['handstand','Handstand'],['mobi','Mobilität'],['ruecken','Rücken'],['warmup','Aufwärmen']];
  const gefiltert = DB.uebungen.filter(u => {
    if(bibFilter.suche && !(u.name+' '+u.muskeln.join(' ')).toLowerCase().includes(bibFilter.suche.toLowerCase())) return false;
    if(bibFilter.geraet && !u.geraet.includes(bibFilter.geraet)) return false;
    if(bibFilter.kat && !u.tags.includes(bibFilter.kat)) return false;
    return true;
  });
  const liste = gefiltert.map(u =>
    '<div class="bau-zeile" role="button" tabindex="0" data-a="zeig-uebung" data-wert="'+u.id+'"><div class="bau-zeile-info"><b>'+esc(u.name)+'</b> '+levelPunkte(u.level)+
    '<small>'+esc(u.muskeln.slice(0,3).join(', '))+(u.geraet.length ? ' · '+esc(u.geraet.join(', ')) : '')+'</small></div>'+
    '<span class="pfeilchen">➤</span></div>'
  ).join('');
  return '<h2>Übungs-Bibliothek</h2>'+
    '<div class="filterreihe"><input id="bib-suche" type="search" placeholder="Übung oder Muskel suchen …" value="'+esc(bibFilter.suche)+'">'+
    '<select id="bib-geraet">'+geraete.map(g => '<option value="'+g+'"'+(bibFilter.geraet===g?' selected':'')+'>'+(g||'Alle Geräte')+'</option>').join('')+'</select>'+
    '<select id="bib-kat">'+kats.map(k => '<option value="'+k[0]+'"'+(bibFilter.kat===k[0]?' selected':'')+'>'+k[1]+'</option>').join('')+'</select></div>'+
    '<div class="fussnote oben-eng">'+gefiltert.length+' Übungen</div>'+liste;
}

function zeigeUebungsDetail(uid){
  const u = U(uid);
  const alts = [].concat(u.leichter||[], u.alt||[], u.schwerer||[]).filter((x,i,a) => x && a.indexOf(x)===i && U(x));
  modal('<div class="detail">'+
    '<h3>'+esc(u.name)+'</h3>'+
    '<div class="detail-meta">'+levelPunkte(u.level)+' · '+esc(u.muskeln.join(', '))+(u.geraet.length ? '<br>Gerät: '+esc(u.geraet.join(', ')) : '<br>Ohne Gerät')+'</div>'+
    (ZEICHNUNG.hat(u.id) ? '<div class="zeichnung-rahmen klein">'+ZEICHNUNG.svg(u.id)+'</div>' : '')+
    '<p>'+esc(u.besch)+'</p>'+
    '<ol class="schritte">'+u.schritte.map(s => '<li>'+esc(s)+'</li>').join('')+'</ol>'+
    hinweisHtml(u, true)+
    (alts.length ? '<h4>Alternativen</h4><div class="alt-reihe">'+alts.map(a => '<button class="knopf mini" data-a="zeig-uebung" data-wert="'+a+'">'+esc(U(a).name)+'</button>').join('')+'</div>' : '')+
    '<div class="knopfreihe"><button class="knopf gold" data-a="bau-plus-zu" data-wert="'+u.id+'">In den Baukasten</button>'+
    '<button class="knopf" data-a="modal-zu">Schließen</button></div></div>');
}

// ---------- PROFIL ----------
function ansichtProfil(){
  const p = state.profil;
  const r = rangFuer(state.xp);
  const verlaufHtml = state.verlauf.slice(-15).reverse().map(v =>
    '<div class="verlauf-zeile"><span>'+v.datum.split('-').reverse().join('.')+'</span><b>'+esc(v.name)+'</b><span class="gold-text">+'+v.xp+' ✦</span></div>'
  ).join('') || '<div class="fussnote">Noch keine Einheiten abgeschlossen – heute wäre ein guter Tag dafür.</div>';

  function opt(name, wert, aktuell, text){ return '<button class="wahl'+(aktuell===wert?' an':'')+'" data-a="profil-set" data-feld="'+name+'" data-wert="'+wert+'">'+text+'</button>'; }

  return '<h2>Dein Profil</h2>'+
    '<div class="karte"><div class="profil-reihe"><label>Körpergröße</label>'+
    '<span class="stepper"><button class="knopf mini" data-a="groesse" data-wert="-1">−</button><b>'+(p.groesse||'–')+' cm</b><button class="knopf mini" data-a="groesse" data-wert="1">+</button></span></div>'+
    '<label class="schalter"><input type="checkbox" id="pf-schlank"'+(p.schlank?' checked':'')+'> Sehr schlank / wenig Körperfett (Polster-Tipps anzeigen)</label></div>'+

    '<div class="karte"><h4>Beweglichkeit</h4><div class="wahlreihe">'+
    opt('beweglichkeit','gut',p.beweglichkeit,'Eher beweglich')+opt('beweglichkeit','mittel',p.beweglichkeit,'Mittel')+opt('beweglichkeit','eingeschraenkt',p.beweglichkeit,'Eher steif')+'</div>'+
    '<h4>Schultern</h4><div class="wahlreihe">'+
    opt('schulter','keine',p.schulter,'Keine Probleme')+opt('schulter','leicht',p.schulter,'Ab und zu')+opt('schulter','deutlich',p.schulter,'Deutlich')+'</div>'+
    '<h4>Rücken</h4><div class="wahlreihe">'+
    opt('ruecken','keine',p.ruecken,'Kein Thema')+opt('ruecken','verspannungen',p.ruecken,'Verspannungen')+opt('ruecken','schmerzen',p.ruecken,'Schmerzen')+'</div>'+
    '<label class="schalter"><input type="checkbox" id="pf-skoliose"'+(p.skoliose?' checked':'')+'> Leichte Skoliose</label></div>'+

    '<div class="karte"><h4>Trainings-Stufe</h4><div class="wahlreihe">'+
    opt('level',1,p.level,'1 · Sanfter Start')+opt('level',2,p.level,'2 · Aufbau')+opt('level',3,p.level,'3 · Fortgeschritten')+'</div>'+
    '<h4>Einheiten pro Woche</h4><div class="wahlreihe">'+[2,3,4,5,6].map(f => opt('frequenz',f,p.frequenz,f+'×')).join('')+'</div>'+
    '<h4>Ziele</h4>'+
    '<label class="schalter"><input type="checkbox" id="pf-z-handstand"'+(p.ziele.handstand?' checked':'')+'> Handstand lernen</label>'+
    '<label class="schalter"><input type="checkbox" id="pf-z-ruecken"'+(p.ziele.ruecken?' checked':'')+'> Gesunder Rücken (tägliches Ritual)</label>'+
    '<label class="schalter"><input type="checkbox" id="pf-z-mobil"'+(p.ziele.mobil?' checked':'')+'> Beweglichkeit</label>'+
    '<div class="knopfreihe"><button class="knopf gold" data-a="plan-neu">Änderungen übernehmen &amp; Plan neu bauen</button></div></div>'+

    '<h2>Bilanz</h2><div class="karte"><div class="bilanz">'+
    '<div><b>'+state.verlauf.length+'</b><small>Einheiten</small></div>'+
    '<div><b>'+state.xp+'</b><small>Funken</small></div>'+
    '<div><b>'+r.name+'</b><small>Rang</small></div>'+
    '<div><b>'+wochenSerie()+'</b><small>Wochen-Serie</small></div></div></div>'+
    '<h2>Verlauf</h2>'+verlaufHtml+
    '<h2>Daten</h2><div class="knopfreihe">'+
    '<button class="knopf" data-a="export">Daten sichern (Datei)</button>'+
    '<label class="knopf" for="import-datei">Daten laden</label><input type="file" id="import-datei" accept=".json" hidden>'+
    '<button class="knopf rot" data-a="reset">Alles zurücksetzen</button></div>'+
    '<div class="fussnote">KRAFTKAMMER trainiert mit dir, ersetzt aber keine ärztliche oder physiotherapeutische Beratung – besonders bei Skoliose, Schulter- oder Rückenschmerzen gilt: Schmerz ist ein Stopp-Signal.</div>';
}

// ================================================================
// ONBOARDING
// ================================================================
let obDaten = null, obSchritt = 0;
function zeigeOnboarding(){
  if(!obDaten) obDaten = { groesse:195, schlank:true, beweglichkeit:'mittel', schulter:'leicht', ruecken:'verspannungen', skoliose:true, level:1, frequenz:3, ziele:{kraft:true, handstand:true, ruecken:true, mobil:true} };
  const s = obSchritt;
  let inhalt = '';
  function opt(feld, wert, text, sub){
    const an = obDaten[feld]===wert;
    return '<button class="wahl gross'+(an?' an':'')+'" data-a="ob-set" data-feld="'+feld+'" data-wert="'+wert+'">'+text+(sub?'<small>'+sub+'</small>':'')+'</button>';
  }
  if(s===0){
    inhalt = '<div class="ob-logo">✦</div><h2 class="ob-titel">KRAFTKAMMER</h2>'+
      '<p class="ob-text">Dein Heimtraining mit Barren, Hanteln, Bank, Matte und Klimmzugstange.<br><br>Intelligente Aufwärmprogramme, Handstand-Schule mit Wand-Stütze, Rücken-Ritual für eine gesunde Wirbelsäule – alles in Stufen, die mit dir wachsen.</p>'+
      '<p class="ob-text leise">Kurz eingerichtet, für immer angepasst. Kein medizinischer Rat – bei akuten Schmerzen bitte erst abklären lassen.</p>';
  } else if(s===1){
    inhalt = '<h3>Dein Körper</h3><p class="ob-text">Damit Tipps für lange Hebel und dünne Polster an der richtigen Stelle auftauchen.</p>'+
      '<div class="profil-reihe mitte"><label>Körpergröße</label><span class="stepper"><button class="knopf mini" data-a="ob-groesse" data-wert="-1">−</button><b>'+obDaten.groesse+' cm</b><button class="knopf mini" data-a="ob-groesse" data-wert="1">+</button></span></div>'+
      '<label class="schalter mitte"><input type="checkbox" id="ob-schlank"'+(obDaten.schlank?' checked':'')+'> Sehr schlank / wenig Körperfett</label>';
  } else if(s===2){
    inhalt = '<h3>Beweglichkeit</h3><div class="wahlreihe senk">'+
      opt('beweglichkeit','gut','Eher beweglich','Dehnen fällt mir leicht')+
      opt('beweglichkeit','mittel','Mittel','Mal so, mal so')+
      opt('beweglichkeit','eingeschraenkt','Eher steif','Zehen berühren? Schwierig')+'</div>';
  } else if(s===3){
    inhalt = '<h3>Worauf soll die App achten?</h3>'+
      '<h4>Schultern</h4><div class="wahlreihe">'+opt('schulter','keine','Keine Probleme')+opt('schulter','leicht','Ab und zu')+opt('schulter','deutlich','Deutlich')+'</div>'+
      '<h4>Rücken</h4><div class="wahlreihe">'+opt('ruecken','keine','Kein Thema')+opt('ruecken','verspannungen','Verspannungen')+opt('ruecken','schmerzen','Schmerzen')+'</div>'+
      '<label class="schalter mitte"><input type="checkbox" id="ob-skoliose"'+(obDaten.skoliose?' checked':'')+'> Leichte Skoliose</label>'+
      '<p class="ob-text leise">Die App wählt dann schonendere Übungsvarianten, ergänzt Pflege-Blöcke und zeigt passende Hinweise direkt an der Übung.</p>';
  } else if(s===4){
    inhalt = '<h3>Wie steigen wir ein?</h3><div class="wahlreihe senk">'+
      opt('level',1,'Stufe 1 · Sanfter Start','Behutsam aufbauen – nichts überfordert')+
      opt('level',2,'Stufe 2 · Aufbau','Ich trainiere schon ab und zu')+
      opt('level',3,'Stufe 3 · Fortgeschritten','Dips und Klimmzüge sind Freunde')+'</div>'+
      '<h4>Einheiten pro Woche</h4><div class="wahlreihe">'+[2,3,4,5,6].map(f => opt('frequenz',f,f+'×')).join('')+'</div>';
  } else {
    inhalt = '<h3>Deine Ziele</h3>'+
      '<label class="schalter mitte"><input type="checkbox" id="ob-z-handstand"'+(obDaten.ziele.handstand?' checked':'')+'> Handstand lernen (gestützt an der Wand)</label>'+
      '<label class="schalter mitte"><input type="checkbox" id="ob-z-ruecken"'+(obDaten.ziele.ruecken?' checked':'')+'> Gesunder Rücken – tägliches 10-min-Ritual</label>'+
      '<label class="schalter mitte"><input type="checkbox" id="ob-z-mobil"'+(obDaten.ziele.mobil?' checked':'')+'> Beweglicher werden</label>'+
      '<p class="ob-text leise">Kraft mit Barren, Hanteln &amp; Stange ist immer dabei. Alles später im Profil änderbar.</p>';
  }
  const punkte = [0,1,2,3,4,5].map(i => '<i class="'+(i===s?'an':'')+'"></i>').join('');
  $('#modal').innerHTML = '<div class="modal-box ob">'+inhalt+
    '<div class="ob-punkte">'+punkte+'</div>'+
    '<div class="knopfreihe mitte">'+(s>0 ? '<button class="knopf" data-a="ob-zurueck">Zurück</button>' : '')+
    '<button class="knopf gold gross" data-a="ob-weiter">'+(s===0 ? 'Los geht’s' : (s===5 ? 'Kammer öffnen ✦' : 'Weiter'))+'</button></div></div>';
  $('#modal').classList.add('offen');
}
function obAbschliessen(){
  state.profil = obDaten;
  state.plan = planErstellen(state.profil);
  speichern();
  $('#modal').classList.remove('offen');
  obDaten = null; obSchritt = 0;
  render();
  funken();
}

// ================================================================
// PLAYER
// ================================================================
// seq.modus: 'ruht' | 'bereit' | 'laeuft' | 'wechsel' | 'pause' | 'angehalten'
let seq = null;
let timerIv = null;
let autoAn = localStorage.getItem('kk_auto') !== 'aus';
let wachSperre = null;

function normEinheit(liste){
  return liste.map(x => {
    const uid = x.uid || x.id;
    const eintrag = { uid };
    if(x.dos) eintrag.dos = Object.assign({}, x.dos);
    return eintrag;
  });
}

function starteEinheit(name, art, hauptItems, mitWarmup){
  const p = state.profil;
  let items = normEinheit(hauptItems).map(it => Object.assign({satz:0}, it, {dos: Object.assign({}, it.dos || U(it.uid).dos)}));
  if(mitWarmup){
    const w = warmupFuer(items.filter(i => !i.warm), p).map(it => Object.assign({satz:0}, it));
    items = w.concat(items);
  }
  seq = { name, art, items, idx:0, start:Date.now(), modus:'ruht', rest:0 };
  $('#player').classList.add('offen');
  document.body.classList.add('fixiert');
  wachSperreAn();
  zeigeUebung(0);
}

// Bildschirm während des Trainings anlassen
function wachSperreAn(){
  if(!navigator.wakeLock) return;
  navigator.wakeLock.request('screen').then(s => { wachSperre = s; }).catch(() => {});
}
function wachSperreAus(){
  if(wachSperre){ try{ wachSperre.release(); }catch(e){} wachSperre = null; }
}
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState!=='visible' || !seq) return;
  if(!wachSperre) wachSperreAn();
  if(timerIv) tick();   // im Hintergrund verpasste Zeit sofort nachholen
});

function starteVorlage(vid){
  const v = DB.vorlagen.find(x => x.id===vid);
  starteEinheit(v.name, 'haupt', loeseVorlage(v, state.profil), true);
}
function starteHandstand(){
  const st = DB.handstandStufen[state.handstandStufe-1];
  starteEinheit('Handstand · Stufe '+st.nr+': '+st.name, 'handstand', normEinheit(st.einheit), true);
}
function starteRuecken(){
  const rl = DB.rueckenLevels[state.rueckenLevel-1];
  let items = normEinheit(rl.einheit);
  if(state.profil.skoliose) items = items.concat(normEinheit(DB.skolioseZusatz));
  starteEinheit('Rücken-Ritual · Level '+rl.nr, 'ruecken', skaliereMobi(items, state.profil), false);
}
function starteMobi(mid){
  const m = DB.mobiRoutinen.find(x => x.id===mid);
  starteEinheit(m.name, 'mobi', skaliereMobi(normEinheit(m.einheit), state.profil), false);
}
function starteSchulter(){
  starteEinheit(DB.schulterWerkstatt.name, 'schulter', normEinheit(DB.schulterWerkstatt.einheit), false);
}

// ---------- Übung anzeigen (volles Neuzeichnen) ----------
function zeigeUebung(idx){
  stoppeTimer();
  if(!seq) return;
  seq.idx = idx;
  if(idx >= seq.items.length){ renderZusammenfassung(); return; }
  const it = seq.items[idx];
  it.seite = 1;
  renderPlayer();
  satzAutomatik();
}

// Startet bei Zeit-Übungen automatisch den Bereitmachen-Countdown
function satzAutomatik(){
  const it = seq.items[seq.idx];
  if(!autoAn || !it.dos.z){ setzeModus('ruht'); return; }
  setzeTimer('bereit', it.warm ? 3 : 5);
}

function renderPlayer(){
  const pl = $('#player');
  if(!seq){ pl.classList.remove('offen'); document.body.classList.remove('fixiert'); wachSperreAus(); return; }
  if(seq.idx >= seq.items.length){ renderZusammenfassung(); return; }
  const it = seq.items[seq.idx];
  const u = U(it.uid);
  const gesamt = seq.items.length;
  pl.innerHTML = '<div class="player-kopf">'+
      '<button class="knopf leise" data-a="player-zu">✕</button>'+
      '<div class="player-fortschritt"><i style="width:'+Math.round(100*seq.idx/gesamt)+'%"></i></div>'+
      '<button class="knopf mini auto-schalter'+(autoAn?' an':'')+'" data-a="auto-um" title="Timer laufen automatisch durch">'+
        (autoAn ? '▶▶ Auto' : '✋ Manuell')+'</button>'+
      '<span class="player-zaehler">'+(seq.idx+1)+'/'+gesamt+'</span></div>'+
    '<div class="player-inhalt">'+
      (it.warm ? '<div class="karte-tag">AUFWÄRMEN</div>' : '')+
      (it.getauscht ? '<div class="karte-tag tausch">ALTERNATIVE GEWÄHLT</div>' : '')+
      '<h2 class="player-name">'+esc(u.name)+'</h2>'+
      '<div class="detail-meta">'+levelPunkte(u.level)+' · '+esc(u.muskeln.join(', '))+(u.geraet.length ? ' · '+esc(u.geraet.join(' + ')) : '')+'</div>'+
      (ZEICHNUNG.hat(it.uid) ? '<div class="zeichnung-rahmen">'+ZEICHNUNG.svg(it.uid)+'</div>' : '')+
      '<div class="dos-anzeige">'+dosText(it)+(u.typ==='seiten' ? ' <small>(je Seite)</small>' : '')+'</div>'+
      '<div class="satz-reihe" id="satz-reihe">'+satzKreise(it)+'</div>'+
      '<div id="timer-box"></div>'+
      '<p class="player-besch">'+esc(u.besch)+'</p>'+
      '<ol class="schritte">'+u.schritte.map(x => '<li>'+esc(x)+'</li>').join('')+'</ol>'+
      hinweisHtml(u)+
    '</div>'+
    '<div class="player-fuss">'+
      '<button class="knopf" data-a="alternative">Klappt nicht? Alternative</button>'+
      '<button class="knopf" data-a="weiter-uebung">'+(seq.idx+1>=gesamt ? 'Abschließen' : 'Überspringen ➤')+'</button>'+
    '</div>';
  pl.scrollTop = 0;
  malTimerBox();
}

function satzKreise(it){
  let h = '';
  for(let i=1; i<=it.dos.s; i++){
    h += '<button class="satz'+(it.satz>=i?' fertig':'')+(it.satz===i-1?' dran':'')+'" data-a="satz">'+(it.satz>=i?'✓':i)+'</button>';
  }
  return h;
}
function malSaetze(){
  const el = $('#satz-reihe');
  if(el && seq) el.innerHTML = satzKreise(seq.items[seq.idx]);
}

// ---------- Timer-Box (wird allein aktualisiert, damit die Zeichnung ruhig bleibt) ----------
function malTimerBox(){
  const el = $('#timer-box');
  if(!el || !seq) return;
  const it = seq.items[seq.idx];
  const u = U(it.uid);
  const bekannt = ['ruht','bereit','laeuft','wechsel','pause','angehalten'];
  const m = bekannt.includes(seq.modus) ? seq.modus : 'ruht';
  const proSeite = u.typ==='seiten' && it.dos.z;

  if(m==='ruht'){
    el.innerHTML = it.dos.z
      ? '<button class="knopf gold gross timerknopf" data-a="timer-los">▶ '+it.dos.z+' s starten</button>'
      : '<div class="timer-hinweis">Satz geschafft? Tippe oben auf den Kreis.</div>';
    return;
  }
  if(m==='bereit'){
    el.innerHTML = box('bereit', 'Fertig machen'+(proSeite ? ' – Seite '+it.seite : ''), seq.rest+' s',
      '<button class="knopf mini" data-a="timer-los">Sofort starten</button>'+
      '<button class="knopf mini" data-a="timer-anhalten">⏸</button>');
    return;
  }
  if(m==='laeuft'){
    const titel = (it.warm || u.sub==='sanft' || u.sub==='dehnen') ? 'Los geht’s' : 'Halten';
    el.innerHTML = box('halte', titel+(proSeite ? ' – Seite '+it.seite : ''), seq.rest+' s',
      '<button class="knopf mini" data-a="timer-neu">↻ Neu</button>'+
      '<button class="knopf mini" data-a="timer-anhalten">⏸ Anhalten</button>');
    return;
  }
  if(m==='wechsel'){
    el.innerHTML = box('wechsel', 'Seite wechseln!', seq.rest+' s',
      '<button class="knopf mini gold" data-a="timer-los">Bin bereit ➤</button>');
    return;
  }
  if(m==='pause'){
    el.innerHTML = box('', seq.pauseDanach ? 'Kurz durchatmen – dann die nächste Übung' : 'Satzpause', zeitFmt(seq.rest),
      '<button class="knopf mini" data-a="pause-plus">+30 s</button>'+
      '<button class="knopf mini" data-a="timer-anhalten">⏸</button>'+
      '<button class="knopf mini gold" data-a="pause-skip">Weiter ➤</button>');
    return;
  }
  if(m==='angehalten'){
    el.innerHTML = box('ruhend', 'Angehalten', zeitFmt(seq.rest),
      '<button class="knopf mini gold" data-a="timer-weiter">▶ Weiter</button>'+
      '<button class="knopf mini" data-a="timer-neu">↻ Neu</button>');
  }
}
function box(art, titel, zeit, knoepfe){
  return '<div class="pause-box '+art+'"><div class="pause-titel">'+esc(titel)+'</div>'+
    '<div class="pause-zeit">'+zeit+'</div>'+
    '<div class="knopfreihe mitte">'+knoepfe+'</div></div>';
}

// ---------- Zustandsautomat ----------
function setzeModus(m){ stoppeTimer(); seq.modus = m; malTimerBox(); }

// Timer rechnen mit echter Uhrzeit statt Tick-Zählen – sonst verzählen sie sich,
// sobald der Browser die App im Hintergrund drosselt (Bildschirm aus, App gewechselt).
function setzeTimer(modus, sek){
  stoppeTimer();
  seq.modus = modus;
  seq.rest = sek;
  seq.endeMs = Date.now() + sek*1000;
  seq.zuletztGepiept = sek + 1;
  malTimerBox();
  timerIv = setInterval(tick, 250);
}
function stoppeTimer(){ if(timerIv){ clearInterval(timerIv); timerIv = null; } }

function tick(){
  if(!seq){ stoppeTimer(); return; }
  const rest = Math.ceil((seq.endeMs - Date.now()) / 1000);
  if(rest > 0){
    if(rest !== seq.rest){
      seq.rest = rest;
      if(rest < seq.zuletztGepiept){
        seq.zuletztGepiept = rest;
        if(seq.modus==='bereit' && rest<=3) piep(660, .07);
        else if(seq.modus==='laeuft' && rest<=3) piep(770, .06);
        else if(seq.modus==='wechsel' && rest<=2) piep(660, .07);
        else if(seq.modus==='pause' && rest<=3) piep(620, .06);
      }
      malTimerBox();
    }
    return;
  }
  seq.rest = 0;
  stoppeTimer();
  switch(seq.modus){
    case 'bereit':  starteHalten(); break;
    case 'wechsel': seq.items[seq.idx].seite = 2; starteHalten(); break;
    case 'laeuft':  halteFertig(); break;
    case 'pause':   pauseVorbei(); break;
    default: malTimerBox();
  }
}

function starteHalten(){
  const it = seq.items[seq.idx];
  piep(990, .12);
  setzeTimer('laeuft', it.dos.z);
}
function halteFertig(){
  const it = seq.items[seq.idx];
  const u = U(it.uid);
  // Bei „je Seite“-Halteübungen läuft der Timer zweimal
  if(u.typ==='seiten' && it.seite===1){
    piep(880, .1);
    setzeTimer('wechsel', 6);
    return;
  }
  satzGeschafft();
}

function satzGeschafft(){
  const it = seq.items[seq.idx];
  it.satz++;
  it.seite = 1;
  piep(880, .09); setTimeout(() => piep(1180, .12), 120);
  malSaetze();
  const letzteUebung = seq.idx+1 >= seq.items.length;
  if(it.satz >= it.dos.s){
    if(letzteUebung){ zeigeUebung(seq.idx+1); return; }
    startePause(Math.min(it.pause || U(it.uid).pause || 60, 90), true);
  } else {
    startePause(it.pause || U(it.uid).pause || 60, false);
  }
}

function startePause(sek, dannWeiter){
  seq.pauseDanach = dannWeiter;
  const kurz = seq.items[seq.idx].warm;   // Aufwärmen: nur kurz durchatmen
  setzeTimer('pause', kurz ? Math.min(sek, 12) : sek);
}
function pauseVorbei(){
  piep(660, .12); setTimeout(() => piep(990, .16), 160);
  if(seq.pauseDanach){ zeigeUebung(seq.idx+1); return; }
  satzAutomatik();   // nächster Satz derselben Übung
}

function zeigeAlternativen(){
  const it = seq.items[seq.idx];
  const u = U(it.uid);
  stoppeTimer();
  seq.vorherModus = seq.modus;
  seq.modus = 'angehalten';
  malTimerBox();
  const ids = [].concat(u.leichter||[], u.alt||[], u.schwerer||[])
    .filter((x,i,a) => x && a.indexOf(x)===i && x!==it.uid && U(x));
  const liste = ids.map(id => {
    const a = U(id);
    return '<div class="bau-zeile klick" role="button" tabindex="0" data-a="tausche" data-wert="'+id+'"><div class="bau-zeile-info"><b>'+esc(a.name)+'</b> '+levelPunkte(a.level)+'<small>'+esc(a.besch)+'</small></div></div>';
  }).join('') || '<div class="fussnote">Keine direkte Alternative hinterlegt – du kannst die Übung überspringen.</div>';
  modal('<h3>Alternative wählen</h3><p class="fussnote">Zu schwer, zwickt oder Gerät belegt? Nimm eine Variante – zählt genauso.</p>'+liste+
    '<div class="knopfreihe"><button class="knopf" data-a="player-weiter">Abbrechen</button></div>');
}
function tauscheUebung(id){
  const it = seq.items[seq.idx];
  it.uid = id;
  it.dos = Object.assign({}, U(id).dos, {s: it.dos.s});
  it.satz = 0;
  it.getauscht = true;
  schliesseModal();
  zeigeUebung(seq.idx);
}

function renderZusammenfassung(){
  stoppeTimer();
  wachSperreAus();
  const dauer = Math.max(1, Math.round((Date.now()-seq.start)/60000));
  const haupt = seq.items.filter(i => !i.warm).length;
  const saetze = seq.items.reduce((a,i) => a+i.satz, 0);
  const xpNeu = Math.min(40, 12 + 2*haupt);
  const vorher = rangFuer(state.xp);
  state.xp += xpNeu;
  const nachher = rangFuer(state.xp);
  state.verlauf.push({ datum: datumKey(), name: seq.name, art: seq.art==='haupt'?'haupt':seq.art, xp: xpNeu, dauerMin: dauer, saetze });
  speichern();
  const aufstieg = nachher.name !== vorher.name;
  let extra = '';
  if(seq.art==='handstand'){
    const st = DB.handstandStufen[state.handstandStufe-1];
    extra = '<div class="kriterium"><b>Stufen-Ziel:</b> '+esc(st.kriterium)+'<br><small>Geschafft? Dann schalte unter „Programme“ die nächste Stufe frei.</small></div>';
  }
  if(seq.art==='ruecken'){
    const rl = DB.rueckenLevels[state.rueckenLevel-1];
    extra = '<div class="kriterium"><b>Level-Ziel:</b> '+esc(rl.kriterium)+'</div>';
  }
  $('#player').innerHTML = '<div class="player-inhalt zusammenfassung">'+
    '<div class="ob-logo">✦</div>'+
    '<h2>'+(aufstieg ? 'RANG-AUFSTIEG!' : 'Geschafft!')+'</h2>'+
    (aufstieg ? '<div class="aufstieg">'+medaille(nachher, 110)+'<div class="rang-name gross">'+nachher.name+'</div></div>' : '')+
    '<p class="player-besch">'+esc(seq.name)+'</p>'+
    '<div class="bilanz"><div><b>'+dauer+'</b><small>Minuten</small></div><div><b>'+saetze+'</b><small>Sätze</small></div><div><b>+'+xpNeu+'</b><small>Funken ✦</small></div></div>'+
    extra+
    '<div class="knopfreihe mitte"><button class="knopf gold gross" data-a="player-fertig">Fertig</button></div></div>';
  funken();
  seq = null;
}

function playerSchliessen(){
  if(seq && seq.idx < seq.items.length){
    stoppeTimer();
    seq.vorherModus = seq.modus;
    seq.modus = 'angehalten';
    modal('<h3>Einheit beenden?</h3><p class="fussnote">Der Fortschritt dieser Einheit wird nicht gespeichert.</p>'+
      '<div class="knopfreihe"><button class="knopf rot" data-a="player-wirklich-zu">Beenden</button><button class="knopf gold" data-a="player-weiter">Weitermachen</button></div>');
  } else {
    seq = null; renderPlayer();
  }
}

// ================================================================
// EFFEKTE
// ================================================================
let audioCtx = null;
function piep(freq, dauer){
  try{
    audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(.18, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, audioCtx.currentTime + dauer);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dauer);
  }catch(e){}
}
function funken(){
  const wrap = document.createElement('div');
  wrap.className = 'funken-wrap';
  for(let i=0; i<42; i++){
    const f = document.createElement('i');
    const wink = Math.random()*2*Math.PI, weite = 60+Math.random()*180;
    f.style.setProperty('--dx', Math.cos(wink)*weite+'px');
    f.style.setProperty('--dy', (Math.sin(wink)*weite-120)+'px');
    f.style.setProperty('--dl', (Math.random()*0.25)+'s');
    f.style.background = ['#f6dd8a','#e8c258','#fff3c4','#c99a3f'][i%4];
    wrap.appendChild(f);
  }
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 1900);
}

// ================================================================
// MODAL
// ================================================================
function modal(html){
  $('#modal').innerHTML = '<div class="modal-box">'+html+'</div>';
  $('#modal').classList.add('offen');
}
function schliesseModal(){
  $('#modal').classList.remove('offen');
  $('#modal').innerHTML = '';
}

// ================================================================
// EREIGNISSE
// ================================================================
document.addEventListener('click', e => {
  const a = e.target.closest('[data-a]');
  if(!a) return;
  const akt = a.dataset.a, wert = a.dataset.wert;
  switch(akt){
    // Navigation & Karten
    case 'start-vorlage': starteVorlage(wert); break;
    case 'zeig-vorlage': {
      const v = DB.vorlagen.find(x => x.id===wert);
      const items = loeseVorlage(v, state.profil);
      modal('<h3>'+esc(v.name)+'</h3><p class="fussnote">'+esc(v.fokus)+' – so sieht die Einheit auf deiner Stufe aus:</p>'+
        items.map(it => '<div class="bau-zeile" role="button" tabindex="0" data-a="zeig-uebung" data-wert="'+it.uid+'"><div class="bau-zeile-info"><b>'+esc(U(it.uid).name)+'</b><small>'+dosText(it)+'</small></div><span class="pfeilchen">➤</span></div>').join('')+
        '<div class="knopfreihe"><button class="knopf gold" data-a="modal-start-vorlage" data-wert="'+v.id+'">Starten</button><button class="knopf" data-a="modal-zu">Schließen</button></div>');
      break; }
    case 'modal-start-vorlage': schliesseModal(); starteVorlage(wert); break;
    case 'start-handstand': starteHandstand(); break;
    case 'start-ruecken': starteRuecken(); break;
    case 'start-mobi': starteMobi(wert || 'mobi_ganz'); break;
    case 'start-schulter': starteSchulter(); break;
    case 'start-eigene': {
      const eig = state.eigene[+wert];
      starteEinheit(eig.name, 'haupt', eig.items.map(x => Object.assign({}, x)), eig.warmup !== false);
      break; }
    case 'lade-eigene': {
      const eig = state.eigene[+wert];
      bauListe = eig.items.map(x => Object.assign({}, x));
      bauWarmup = eig.warmup !== false;
      render();
      break; }
    case 'loesch-eigene':
      modal('<h3>„'+esc(state.eigene[+wert].name)+'“ löschen?</h3><div class="knopfreihe"><button class="knopf rot" data-a="loesch-eigene-ja" data-wert="'+wert+'">Löschen</button><button class="knopf" data-a="modal-zu">Behalten</button></div>');
      break;
    case 'loesch-eigene-ja': state.eigene.splice(+wert,1); speichern(); schliesseModal(); render(); break;

    // Programme
    case 'handstand-hoch': state.handstandStufe = Math.min(6, state.handstandStufe+1); speichern(); render(); funken(); break;
    case 'handstand-runter': state.handstandStufe = Math.max(1, state.handstandStufe-1); speichern(); render(); break;
    case 'ruecken-hoch': state.rueckenLevel = Math.min(3, state.rueckenLevel+1); speichern(); render(); funken(); break;
    case 'ruecken-runter': state.rueckenLevel = Math.max(1, state.rueckenLevel-1); speichern(); render(); break;

    // Baukasten
    case 'bau-plus': bauListe.push({uid:wert, dos:Object.assign({}, U(wert).dos)}); render(); break;
    case 'bau-plus-zu': bauListe.push({uid:wert, dos:Object.assign({}, U(wert).dos)}); schliesseModal(); state.tab='training'; render(); break;
    case 'bau-weg': bauListe.splice(+wert,1); render(); break;
    case 'bau-hoch': if(+wert>0){ const t=bauListe[+wert]; bauListe[+wert]=bauListe[+wert-1]; bauListe[+wert-1]=t; render(); } break;
    case 'bau-runter': if(+wert<bauListe.length-1){ const t=bauListe[+wert]; bauListe[+wert]=bauListe[+wert+1]; bauListe[+wert+1]=t; render(); } break;
    case 'bau-dose': zeigeDosen(+wert); break;
    case 'bau-start':
      if(bauListe.length) starteEinheit('Eigene Einheit', 'haupt', bauListe.map(x => Object.assign({}, x)), bauWarmup);
      break;
    case 'bau-speichern':
      modal('<h3>Einheit speichern</h3><input id="vorlage-name" class="eingabe" placeholder="Name, z. B. Mein Barren-Tag" maxlength="40">'+
        '<div class="knopfreihe"><button class="knopf gold" data-a="bau-speichern-ja">Speichern</button><button class="knopf" data-a="modal-zu">Abbrechen</button></div>');
      setTimeout(() => { const el=$('#vorlage-name'); if(el) el.focus(); }, 50);
      break;
    case 'bau-speichern-ja': {
      const name = ($('#vorlage-name').value || 'Meine Einheit').trim();
      state.eigene.push({ name, items: bauListe.map(x => Object.assign({}, x)), warmup: bauWarmup });
      speichern(); schliesseModal(); render();
      break; }
    case 'dose-s': { const it=bauListe[dosIdx]; it.dos.s=Math.max(1,Math.min(6,it.dos.s + +wert)); zeigeDosen(dosIdx); break; }
    case 'dose-z': { const it=bauListe[dosIdx]; it.dos.z=Math.max(5,Math.min(300,(it.dos.z||30) + +wert)); zeigeDosen(dosIdx); break; }
    case 'dose-fertig': schliesseModal(); render(); break;

    // Übungen
    case 'zeig-uebung': zeigeUebungsDetail(wert); break;

    // Onboarding
    case 'ob-set': {
      const feld = a.dataset.feld;
      obDaten[feld] = isNaN(+wert) ? wert : +wert;
      zeigeOnboarding();
      break; }
    case 'ob-groesse': obDaten.groesse = Math.max(140, Math.min(230, obDaten.groesse + +wert)); zeigeOnboarding(); break;
    case 'ob-weiter':
      obLesen();
      if(obSchritt>=5){ obAbschliessen(); } else { obSchritt++; zeigeOnboarding(); }
      break;
    case 'ob-zurueck': obLesen(); obSchritt=Math.max(0,obSchritt-1); zeigeOnboarding(); break;

    // Profil
    case 'profil-set': {
      const feld = a.dataset.feld;
      state.profil[feld] = isNaN(+wert) ? wert : +wert;
      speichern(); render();
      break; }
    case 'groesse': state.profil.groesse = Math.max(140, Math.min(230, (state.profil.groesse||190) + +wert)); speichern(); render(); break;
    case 'plan-neu':
      profilLesen();
      state.plan = planErstellen(state.profil);
      speichern(); state.tab='heute'; render(); funken();
      break;
    case 'export': exportieren(); break;
    case 'reset':
      modal('<h3>Wirklich alles zurücksetzen?</h3><p class="fussnote">Profil, Plan, Ränge und Verlauf werden gelöscht.</p>'+
        '<div class="knopfreihe"><button class="knopf rot" data-a="reset-ja">Ja, alles löschen</button><button class="knopf gold" data-a="modal-zu">Abbrechen</button></div>');
      break;
    case 'reset-ja': localStorage.removeItem(SPEICHER); location.reload(); break;

    // Player
    case 'satz': stoppeTimer(); satzGeschafft(); break;
    case 'timer-los': case 'timer-neu': starteHalten(); break;
    case 'timer-anhalten':
      seq.rest = Math.max(1, Math.ceil((seq.endeMs - Date.now())/1000));
      stoppeTimer();
      seq.vorherModus = seq.modus;
      seq.modus = 'angehalten';
      malTimerBox();
      break;
    case 'timer-weiter': setzeTimer(seq.vorherModus || 'laeuft', Math.max(1, seq.rest)); break;
    case 'auto-um':
      autoAn = !autoAn;
      localStorage.setItem('kk_auto', autoAn ? 'an' : 'aus');
      if(!autoAn && timerIv){          // laufende Automatik anhalten statt abwürgen
        seq.rest = Math.max(1, Math.ceil((seq.endeMs - Date.now())/1000));
        stoppeTimer();
        seq.vorherModus = seq.modus;
        seq.modus = 'angehalten';
      }
      renderPlayer();
      break;
    case 'pause-plus':
      seq.endeMs += 30000;
      seq.rest = Math.ceil((seq.endeMs - Date.now())/1000);
      seq.zuletztGepiept = seq.rest + 1;
      malTimerBox();
      break;
    case 'pause-skip': stoppeTimer(); pauseVorbei(); break;
    case 'weiter-uebung': zeigeUebung(seq.idx+1); break;
    case 'alternative': zeigeAlternativen(); break;
    case 'tausche': tauscheUebung(wert); break;
    case 'player-zu': playerSchliessen(); break;
    case 'player-weiter':
      schliesseModal();
      if(seq && seq.modus==='angehalten' && autoAn) setzeTimer(seq.vorherModus || 'laeuft', Math.max(1, seq.rest));
      else malTimerBox();
      break;
    case 'player-wirklich-zu': schliesseModal(); stoppeTimer(); wachSperreAus(); seq=null; renderPlayer(); break;
    case 'player-fertig': $('#player').classList.remove('offen'); document.body.classList.remove('fixiert'); wachSperreAus(); render(); break;

    case 'modal-zu': schliesseModal(); break;
  }
});

let dosIdx = 0;
function zeigeDosen(i){
  dosIdx = i;
  const it = bauListe[i], u = U(it.uid);
  modal('<h3>'+esc(u.name)+'</h3>'+
    '<div class="profil-reihe"><label>Sätze</label><span class="stepper"><button class="knopf mini" data-a="dose-s" data-wert="-1">−</button><b>'+it.dos.s+'</b><button class="knopf mini" data-a="dose-s" data-wert="1">+</button></span></div>'+
    (it.dos.z != null ?
      '<div class="profil-reihe"><label>Haltezeit</label><span class="stepper"><button class="knopf mini" data-a="dose-z" data-wert="-5">−</button><b>'+it.dos.z+' s</b><button class="knopf mini" data-a="dose-z" data-wert="5">+</button></span></div>' :
      '<div class="profil-reihe"><label>Wiederholungen</label><input id="dose-w" class="eingabe schmal" value="'+esc(it.dos.w)+'"></div>')+
    '<div class="knopfreihe"><button class="knopf gold" data-a="dose-fertig">Übernehmen</button></div>');
}

document.addEventListener('keydown', e => {
  if((e.key==='Enter' || e.key===' ') && e.target.matches && e.target.matches('[role="button"][data-a]')){
    e.preventDefault();
    e.target.click();
  }
});

document.addEventListener('input', e => {
  if(e.target.id==='bau-suche'){ bauFilter.suche = e.target.value; aktualisiereBaukasten(); }
  if(e.target.id==='bib-suche'){ bibFilter.suche = e.target.value; render(); haltefokus('bib-suche'); }
  if(e.target.id==='dose-w' && bauListe[dosIdx]) bauListe[dosIdx].dos.w = e.target.value;
});
document.addEventListener('change', e => {
  const id = e.target.id;
  if(id==='bau-geraet'){ bauFilter.geraet = e.target.value; render(); }
  if(id==='bau-kat'){ bauFilter.kat = e.target.value; render(); }
  if(id==='bib-geraet'){ bibFilter.geraet = e.target.value; render(); }
  if(id==='bib-kat'){ bibFilter.kat = e.target.value; render(); }
  if(id==='bau-warmup') bauWarmup = e.target.checked;
  if(id==='pf-schlank'){ state.profil.schlank = e.target.checked; speichern(); }
  if(id==='pf-skoliose'){ state.profil.skoliose = e.target.checked; speichern(); }
  if(id==='import-datei') importiere(e.target.files[0]);
});
function aktualisiereBaukasten(){ render(); haltefokus('bau-suche'); }
function haltefokus(id){
  const el = document.getElementById(id);
  if(el){ el.focus(); const v = el.value; el.value=''; el.value=v; }
}
function obLesen(){
  const s = id => document.getElementById(id);
  if(s('ob-schlank')) obDaten.schlank = s('ob-schlank').checked;
  if(s('ob-skoliose')) obDaten.skoliose = s('ob-skoliose').checked;
  if(s('ob-z-handstand')) obDaten.ziele.handstand = s('ob-z-handstand').checked;
  if(s('ob-z-ruecken')) obDaten.ziele.ruecken = s('ob-z-ruecken').checked;
  if(s('ob-z-mobil')) obDaten.ziele.mobil = s('ob-z-mobil').checked;
}
function profilLesen(){
  const s = id => document.getElementById(id);
  if(s('pf-z-handstand')) state.profil.ziele.handstand = s('pf-z-handstand').checked;
  if(s('pf-z-ruecken')) state.profil.ziele.ruecken = s('pf-z-ruecken').checked;
  if(s('pf-z-mobil')) state.profil.ziele.mobil = s('pf-z-mobil').checked;
}

// Navigation
$('#nav').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if(!b) return;
  state.tab = b.dataset.tab;
  render();
});

// ---------- Export / Import ----------
function exportieren(){
  const blob = new Blob([JSON.stringify(state, null, 1)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'kraftkammer-sicherung-'+datumKey()+'.json';
  a.click();
  URL.revokeObjectURL(a.href);
}
function importiere(datei){
  if(!datei) return;
  const leser = new FileReader();
  leser.onload = () => {
    try{
      const d = JSON.parse(leser.result);
      if(!d.profil) throw new Error('kein Profil');
      Object.assign(state, d, {tab:'heute'});
      speichern(); render();
      modal('<h3>Daten geladen ✦</h3><div class="knopfreihe"><button class="knopf gold" data-a="modal-zu">Super</button></div>');
    }catch(err){
      modal('<h3>Datei nicht lesbar</h3><p class="fussnote">Bitte eine echte KRAFTKAMMER-Sicherung wählen.</p><div class="knopfreihe"><button class="knopf" data-a="modal-zu">Ok</button></div>');
    }
  };
  leser.readAsText(datei);
}

// ---------- Start ----------
laden();
render();
})();
