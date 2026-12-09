import {graphView,drawGraph} from './graph.js';
import {prophets, topics, tracks} from './catalog.js';
import {icon} from './icons.js';
import {fold, parseRef, expandReferences, makeIndex, findPassages} from './library.js';

import {ayahLink, validateStudyPack, parseCorpus, INDOPAK_FONT, bindAyahLinks, wordEntries, buildLexicon, usageNotes} from './study-content.js';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const navItems = [['home','Home','home'],['index','Index','book'],['find','Find','find'],['study','Study','study'],['saved','Saved','saved']];
const studyItems = [
  ['prophets','Prophetic narratives','25 prophets','branch'],['topics','Themes & topics','30 categories','layers'],
  ['timeline','Research timelines','4 study paths','time'],['revelation','Revelation context','Meccan & Medinan','study']
];
const state = {view:'', rows:[], mode:'surah', id:1, readerReady:false, directory:'surah', filter:'', query:'', hits:null, limit:24};
let db, meta, index, related, scrollTimer, searchTimer, theme, language, arabicSize, saved, readingPin, recent;
let completed = new Set();
let navigationSerial = 0;
let studyContent, corpusPromise, script, translationSize, translationIds, compare;
const bundledEditions = [
  {id:'pickthall', language:'en', name:'English · Pickthall', field:'en'},
  {id:'junagarhi', language:'ur', name:'Urdu · Junagarhi', field:'ur'}
];
const translationEditions = () => [...bundledEditions, ...studyContent.editions.filter(e=>e.kind==='translation')];
const editionFor = id => translationEditions().find(e=>e.id===id);
const indoPak = () => studyContent.editions.find(e=>e.kind==='indopak');
function selectedEditions(lang) {
  const available = translationEditions().filter(e=>e.language===lang);
  const primary = available.find(e=>e.id===translationIds[lang]) || available[0];
  const secondary = available.find(e=>e.id===translationIds[lang+'-compare'] && e!==primary)
    || available.find(e=>e!==primary);
  return compare && secondary ? [primary, secondary] : [primary];
}
async function shareVerse(ref) {
  const url = ayahLink(ref);
  try {
    if (navigator.share) { await navigator.share({title:'Pocket Quran · Ayah '+ref, url}); return; }
    await navigator.clipboard.writeText(url);
    toast('Ayah link copied.');
  } catch (error) {
    if (error?.name==='AbortError') return;
    window.prompt('Copy the link to ayah '+ref, url);
  }
}
function read(key, fallback) {
  try {return JSON.parse(localStorage.getItem('pq-'+key)) ?? fallback;} catch {return fallback;}
}
function write(key, value, silent=false) {
  try {localStorage.setItem('pq-'+key, JSON.stringify(value)); return true;}
  catch {if (!silent) toast('Your device could not save this change.'); return false;}
}
function toast(message) {
  const el = $('#toast'); el.textContent = message; el.classList.add('visible');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('visible'), 2600);
}
function restore() {
  const records=read('completed',[]);
  completed=new Set(Array.isArray(records)?records.filter(ref=>index.byRef.has(ref)):[]);
  document.documentElement.dataset.layout=read('layout','stacked')==='columns'?'columns':'stacked';
  theme = read('theme','paper') === 'night' ? 'night' : 'paper';
  language = read('language','both');
  if (!['ar','ur','en','both'].includes(language)) language = 'both';
  arabicSize = Number(read('arabic-size',34));
  if (!Number.isFinite(arabicSize) || arabicSize < 28 || arabicSize > 52) arabicSize = 34;
  script = read('script','indopak')==='indopak' && indoPak() ? 'indopak' : 'uthmani';
  translationSize = Number(read('translation-size',17));
  if (!Number.isInteger(translationSize) || translationSize<14 || translationSize>34) translationSize=17;
  const editions = read('translation-editions',{});
  const savedEditions = editions && typeof editions==='object' && !Array.isArray(editions) ? editions : {};
  translationIds = {en:'english-rwwad', ur:'urdu-luqman', ...savedEditions};
  compare = read('compare-translations',false)===true;
  const stored = read('saved',[]);
  saved = new Set(Array.isArray(stored) ? stored.map(r => parseRef(r,db.ar)).filter(Boolean) : []);
  readingPin = parseRef(read('last-read',''),db.ar);
  const previous = read('recent',null);
  recent = previous && parseRef(previous.ref,db.ar) ? {ref:parseRef(previous.ref,db.ar),mode:previous.mode==='juz'?'juz':'surah'} : null;
  applyAppearance();
}
function applyAppearance() {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty('--arabic-size', arabicSize+'px');
  document.documentElement.style.setProperty('--translation-size', translationSize+'px');
  $('meta[name="theme-color"]').content = theme==='night'?'#101d1b':'#f8f6ef';
  const toggle = $('button[data-theme]'); toggle.innerHTML = icon(theme==='night'?'sun':'moon');
  toggle.setAttribute('aria-label',theme==='night'?'Switch to paper mode':'Switch to night mode');
}
function navigate(hash) {
  if (location.hash===hash) render();
  else location.hash=hash;
}
function urlFor(ref, mode='surah') {
  const row = index.byRef.get(ref);
  return '#reader?'+mode+'='+(mode==='juz'?row.juz:row.s)+'&ayah='+ref;
}
function position() {return recent || {ref:readingPin || '1:1',mode:'surah'};}
function nav(active) {
  const links = navItems.map(([id,name,symbol]) => `<a href="#${id}" ${active===id?'aria-current="page"':''}>${icon(symbol)}<span>${name}</span></a>`).join('');
  for (const el of document.querySelectorAll('.desktop-nav,.mobile-nav')) el.innerHTML = links;
}
function title(heading, note='') {
  return `<div class="page-title"><h1>${esc(heading)}</h1>${note?`<p>${esc(note)}</p>`:''}</div>`;
}
function studyLinks() {
  return '<div class="study-grid"><a href="#graph"><span class="study-icon">◎</span><span><strong>Quran Knowledge Graph</strong><small>Explore connected Ayat</small></span>→</a>'+studyItems.map(([id,name,sub,symbol])=>`<a href="#${id}"><span class="study-icon">${icon(symbol)}</span><span><strong>${name}</strong><small>${sub}</small></span>${icon('chevron')}</a>`).join('')+'</div>';
}
function home() {
  const {ref, mode} = position(), row = index.byRef.get(ref), c = meta.chapters[row.s-1];
  const returning = Boolean(recent || readingPin);
  return title('Reading room') + `<section class="folio" aria-label="Your reading place">
    <div class="folio-ornament" aria-hidden="true"></div>
    <div class="folio-copy"><div class="eyebrow">${icon('book')}${returning?'Continue reading':'Begin reading'}</div>
    <h2>${esc(c.transliteration)}</h2>
    <p>${esc(c.translation)}<span>·</span>Ayah ${row.v} of ${c.total_verses}</p>
    <a class="gold-button" href="${returning?urlFor(ref,mode):'#reader?surah=1'}">${returning?'Resume reading':'Open the Surah'} ${icon('arrow')}</a></div>
  </section>
  ${readingPin && readingPin!==ref?`<a class="pinline" href="${urlFor(readingPin)}">${icon('pin')} Reading pin · ${readingPin}${icon('arrow')}</a>`:''}
  <div class="home-columns"><section><div class="section-head"><h2>Quran index</h2><a href="#index">View all ${icon('arrow')}</a></div>
   ${tabs(true)}<div id="directory-list">${directoryRows(true)}</div></section>
   <section><div class="section-head"><h2>Connected study</h2></div>${studyLinks()}</section></div>`;
}
function tabs(compact=false) {
  return `<div class="segment" role="group" aria-label="Browse the Quran">${['surah','juz'].map(mode=>`<button type="button" data-directory="${mode}" aria-pressed="${state.directory===mode}">${mode==='surah'?'Surahs':'Juz'} <span>${mode==='surah'?'114':'30'}</span></button>`).join('')}</div>`;
}
function chapterRow(c) {
  return `<a class="index-row" href="#reader?surah=${c.id}"><span class="ordinal">${String(c.id).padStart(2,'0')}</span><span class="row-copy"><strong>${esc(c.transliteration)}</strong><small>${esc(c.translation)} · ${c.total_verses} ayat</small></span><span class="row-ar" lang="ar" dir="rtl">${esc(c.name)}</span></a>`;
}
function directoryRows(compact) {
  const q = compact?'':fold(state.filter);
  if (state.directory==='surah') {
    const list = meta.chapters.filter(c=>!q || c.id===Number(q) || [c.transliteration,c.name,c.translation].some(x=>fold(x).includes(q)));
    return (compact?list.slice(0,4):list).map(chapterRow).join('') || empty('No matching surah','Try a chapter number, Arabic name or English name.');
  }
  const list = meta.indexes.juzs.filter(j=>!q || String(j.index)===q || fold('Juz '+j.index)===q || fold(meta.chapters[j.sura-1].transliteration).includes(q));
  return (compact?list.slice(0,4):list).map(j=>`<a class="index-row" href="#reader?juz=${j.index}"><span class="ordinal">${String(j.index).padStart(2,'0')}</span><span class="row-copy"><strong>Juz ${j.index}</strong><small>Begins in ${esc(meta.chapters[j.sura-1].transliteration)} · ${j.sura}:${j.aya}</small></span>${icon('chevron')}</a>`).join('') || empty('No matching juz','Try a number from 1 to 30.');
}
function directory() {
  return title('Quran index') + tabs() + `<label class="search-box">${icon('find')}<input id="filter" type="search" value="${esc(state.filter)}" placeholder="Filter by name or number" aria-label="Filter index"></label><div id="directory-list">${directoryRows(false)}</div>`;
}
function empty(heading, description) {return `<div class="empty"><h2>${esc(heading)}</h2><p>${esc(description)}</p></div>`;}
function finder() {
  return title('Find a passage','Search the Arabic text, English and Urdu translations, or enter an ayah reference.')+
    `<label class="search-box">${icon('find')}<input type="search" dir="auto" id="find-query" aria-label="Find a passage" placeholder="Word, phrase or 2:38" value="${esc(state.query)}"></label><div id="matches">${matches()}</div>`;
}
function matches() {
  if (!state.query.trim()) return '<div class="suggest"><span>Try</span>'+['2:38','mercy','صبر'].map(q=>`<button data-query="${q}" dir="auto">${q}</button>`).join('')+'</div>';
  const {chapters,verses} = state.hits || {chapters:[],verses:[]};
  if (!chapters.length && !verses.length) return empty('No matches','Try another spelling, a shorter phrase or a reference such as 2:38.');
  const q = fold(state.query);
  const results=verses.slice(0,state.limit).map(row=>{
    const lang=['ar','en','ur'].find(key=>fold(row[key]).includes(q)) || (language==='ur'?'ur':language==='ar'?'ar':'en');
    return `<a class="match" href="${urlFor(row.ref)}"><strong>${esc(meta.chapters[row.s-1].transliteration)} · ${row.ref}</strong><p lang="${lang}" dir="${lang==='en'?'ltr':'rtl'}">${esc(row[lang])}</p></a>`;
  }).join('');
  return `<p class="result-count" role="status">${chapters.length} surahs · ${verses.length} matching ayat</p>${chapters.map(chapterRow).join('')}${results}${verses.length>state.limit?'<button class="outline" data-more>Show more ayat</button>':''}`;
}
function updateSearch(q) {
  state.query=q;state.limit=24;state.hits=findPassages(q,db,index,meta);$('#matches').innerHTML=matches();
}
function editionSelect(lang, suffix='', excluded='') {
  const editions = translationEditions().filter(e=>e.language===lang && e.id!==excluded);
  if (editions.length<1) return '';
  const selected = selectedEditions(lang)[suffix?1:0]?.id;
  return `<label>${lang==='en'?'English':'Urdu'} ${suffix?'comparison':'edition'}
    <select data-edition="${lang+suffix}">${editions.map(e=>`<option value="${esc(e.id)}" ${selected===e.id?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label>`;
}
function editionSettings() {
  const languages = ['en','ur'].filter(lang=>translationEditions().filter(e=>e.language===lang).length>1);
  if (!languages.length) return '';
  return `<label><input id="compare-translations" type="checkbox" ${compare?'checked':''}> Compare translations</label>`+
    languages.map(lang=>editionSelect(lang)+(compare?editionSelect(lang,'-compare',selectedEditions(lang)[0].id):'')).join('');
}
function readingSettings() {
  return `<div class="settings"><label>Translation<select id="language">${[['both','English + Urdu'],['ar','Arabic only'],['en','English'],['ur','Urdu']].map(([id,text])=>`<option value="${id}" ${language===id?'selected':''}>${text}</option>`).join('')}</select></label>
    <label>Arabic script<select id="reading-script"><option value="uthmani">Uthmani</option><option value="indopak" ${indoPak()?'':'disabled'} ${script==='indopak'?'selected':''}>Indo-Pak${indoPak()?'':' (unavailable)'}</option></select></label>
    <label>Translation text size <input id="translation-size" type="range" min="14" max="34" value="${translationSize}"><output id="translation-size-value">${translationSize} px</output></label>
    <label>Comparison layout<select id="layout"><option value="stacked">Stacked</option><option value="columns" ${document.documentElement.dataset.layout==='columns'?'selected':''}>Side by side</option></select></label>
    <div id="edition-settings">${editionSettings()}</div>
    <div><span class="field-label">Arabic text size</span><div class="zoom"><button data-size="-2" aria-label="Decrease Arabic size" ${arabicSize<=28?'disabled':''}>A−</button><output>${arabicSize} px</output><button data-size="2" aria-label="Increase Arabic size" ${arabicSize>=52?'disabled':''}>A+</button></div></div></div>`;
}
let recitation;
function closeRecitation() {
  if (!recitation) return;
  const {audio, panel, button} = recitation;
  recitation = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  panel.remove();
  button.setAttribute('aria-expanded', 'false');
}
function listen(button) {
  const same = recitation?.button === button;
  closeRecitation();
  if (same) return;
  const panel = document.createElement('div');
  const caption = document.createElement('p');
  const audio = document.createElement('audio');
  audio.controls = true;
  audio.style.maxWidth = '100%';
  panel.append(caption, audio);
  const player = {audio, panel, button};
  recitation = player;

  // Reuse the user-activated media element for subsequent ayat on mobile.
  function playAt(target) {
    const row = index.byRef.get(target.dataset.listen);
    player.button.setAttribute('aria-expanded','false');
    player.button = target;
    target.setAttribute('aria-expanded','true');
    target.closest('.verse-head').after(panel);
    caption.textContent = 'Abdul Rahman Al-Sudais · AlQuran Cloud · ' + row.ref;
    audio.setAttribute('aria-label','Recitation of ayah '+row.ref);
    audio.src = 'https://cdn.islamic.network/quran/audio/64/ar.abdurrahmaansudais/' + row.audioNumber + '.mp3';
    audio.play().catch(() => {
      if (recitation===player && player.button===target && !audio.error) toast('Tap play in the audio controls to listen.');
    });
  }
  audio.addEventListener('error', () => {
    if (recitation===player && audio.error) caption.textContent = 'Audio unavailable for '+player.button.dataset.listen+'. Check your connection and tap Listen again to reopen.';
  });
  audio.addEventListener('ended',()=>{
    if (recitation!==player || !audio.ended) return;
    const next=player.button.closest('.verse').nextElementSibling?.querySelector('[data-listen]');
    if (!next) return;
    playAt(next);
    next.closest('.verse').scrollIntoView({block:'start'});
  });
  playAt(button);
}
function editionNotes(edition,ref) {
  const note=edition.notes?.[ref];
  return note ? `<details class="source-note"><summary>Translator’s notes</summary><p lang="${edition.language}" dir="auto" translate="no">${esc(note)}</p></details>` : '';
}
function verseTranslations(row) {
  const langs = language==='both'?['en','ur']:language==='ar'?[]:[language];
  return langs.map(lang=>`<div class="translation-comparison">${selectedEditions(lang).map(edition=>
    `<div class="translation ${lang==='ur'?'urdu':''}"><small>${esc(edition.name)}</small><p lang="${lang}" dir="${lang==='ur'?'rtl':'ltr'}" translate="no">${esc(edition.field?row[edition.field]:edition.verses[row.ref])}</p>${editionNotes(edition,row.ref)}</div>`).join('')}</div>`).join('');
}
function tafsirsFor(ref) {
  const editions = studyContent.editions.filter(e=>e.kind==='tafsir' && e.verses[ref]);
  return editions.sort((a,b)=>Number(b.id==='arabic-moyassar')-Number(a.id==='arabic-moyassar'));
}
function tafsirLibrary(params) {
  const ref=parseRef(params.get('ayah') || '',db.ar) || position().ref;
  const editions=tafsirsFor(ref);
  const row=index.byRef.get(ref);
  const adjacent=offset=>index.verses[row.audioNumber-1+offset];
  const step=(offset,label)=>adjacent(offset)?`<a href="#tafsir?ayah=${adjacent(offset).ref}">${label} · ${adjacent(offset).ref}</a>`:'';
  return `<a class="back" href="${urlFor(ref)}">Read ayah ${ref}</a>`+
    title('Tafsir · '+ref,meta.chapters[row.s-1].transliteration)+
    `<form id="tafsir-jump"><label>Surah and ayah <input required value="${ref}" name="reference"></label><button class="solid">Go</button></form>
     <article class="commentary"><p class="arabic${script==='indopak'?' indopak':''}" dir="rtl" lang="ar" translate="no">${esc(script==='indopak'?indoPak().verses[ref]:row.ar)}</p>
     ${editions.map(e=>`<section class="source-block"><h2>${esc(e.name)}</h2><p class="tafsir-text" dir="rtl" lang="ar" translate="no">${esc(e.verses[ref])}</p><a href="#sources">${esc(e.revision)}</a></section>`).join('')||'<p>No commentary available for this ayah.</p>'}
     </article><div class="stepper">${step(-1,'Previous')}${step(1,'Next')}</div>`;
}
function verseStudy(ref) {
  const tafsir=tafsirsFor(ref).length?`<a class="text-link" href="#tafsir?ayah=${ref}">Tafsir · ${ref}</a>`:'';
  return `${tafsir}<details class="ayah-study" data-study-ref="${ref}"><summary>Word study</summary><div class="study-content"></div></details>`;
}
function verse(row) {
  const {ref}=row, isSaved=saved.has(ref), isPin=readingPin===ref;
  const chips=related.get(ref)||[];
  return `<article class="verse" id="v-${ref}" data-ref="${ref}" aria-label="Ayah ${ref}">
    <div class="verse-head"><a class="verse-id" href="${urlFor(ref)}" aria-label="Read ayah ${ref} in its surah">${ref}</a><div class="verse-actions">
    <button class="icon-button" data-share="${ref}" aria-label="Share ayah ${ref}" title="Share ayah">${icon('share')}</button>
    <button class="icon-button" data-listen="${ref}" aria-expanded="false" aria-label="Listen to ayah ${ref} with Al-Sudais" title="Listen with Al-Sudais">${icon('play')}</button>
    <button class="icon-button" data-pin="${ref}" aria-pressed="${isPin}" aria-label="Set reading pin at ${ref}" title="Pin reading place">${icon('pin')}</button>
    <button class="icon-button" data-save="${ref}" aria-pressed="${isSaved}" aria-label="${isSaved?'Remove saved':'Save'} ayah ${ref}" title="${isSaved?'Remove saved ayah':'Save ayah'}">${icon('saved')}</button></div></div>
    <p class="arabic${script==='indopak'?' indopak':''}" lang="ar" dir="rtl" translate="no">${esc(script==='indopak'?indoPak().verses[ref]:row.ar)}</p>
    <div class="verse-translations">${verseTranslations(row)}</div>
    <button class="outline" data-complete="${ref}" aria-pressed="${completed.has(ref)}">Mark read · ${ref}</button>
    ${verseStudy(ref)}
    ${chips.length?`<div class="chips">${chips.map(t=>`<a href="#topics?item=${t.id}">${esc(t.name)}</a>`).join('')}</div>`:''}</article>`;
}
function reader(params) {
  const requested = parseRef(params.get('ayah')||'',db.ar);
  const mode = params.has('juz')?'juz':'surah';
  const group = mode==='juz'?index.byJuz:index.bySurah;
  const number = Number(params.get(mode)) || (requested?index.byRef.get(requested)[mode==='juz'?'juz':'s']:1);
  const id=Number.isInteger(number)&&group[number]?number:1;
  state.rows=group[id];state.id=id;state.mode=mode;
  const c=meta.chapters[state.rows[0].s-1], isSurah=mode==='surah', label=isSurah?'Surah':'Juz';
  state.target=requested && state.rows.some(r=>r.ref===requested)?requested:'';
  const name=isSurah?c.transliteration:'Juz '+id;
  const end=state.rows[state.rows.length-1];
  return `<div class="reader-nav"><a href="#index">${icon('back')} Quran index</a><a href="#find">${icon('find')} Find</a></div>
    <header class="chapter-head"><div class="eyebrow">${label} ${String(id).padStart(2,'0')}${isSurah?' · '+esc(c.type):''}</div>
      <h1>${esc(name)}</h1><p>${isSurah?esc(c.translation):'From '+state.rows[0].ref+' to '+end.ref} · ${state.rows.length} ayat</p>
      ${isSurah?`<div class="chapter-ar" lang="ar" dir="rtl">${esc(c.name)}</div>`:''}</header>
    <p role="status" id="completion">${completed.size} of 6,236 ayat marked read</p><p class="reading-position" id="reading-position">Ayah ${state.target||state.rows[0].ref}</p>
    <div class="reader-tools"><details id="reader-settings"><summary>${icon('settings')} Reading settings</summary>${readingSettings()}</details>
    <details id="reader-jump"><summary>${icon('book')} Go to ayah</summary><form id="jump"><label>${isSurah?'Ayah number':'Surah:ayah in this juz'}<input id="ayah" ${isSurah?'inputmode="numeric"':''} autocomplete="off" required placeholder="${isSurah?'1–'+state.rows.length:'e.g. '+state.rows[0].ref}"></label><button class="solid">Go</button></form></details></div>
    <div class="verses">${state.rows.map(verse).join('')}</div><div class="stepper">
    ${id>1?`<a href="#reader?${mode}=${id-1}">${icon('back')} Previous ${mode}</a>`:''}
    ${id<group.length-1?`<a href="#reader?${mode}=${id+1}">Next ${mode} ${icon('arrow')}</a>`:''}</div>`;
}
function studyView(view, params) {
  if(view==='graph') return graphView(params,{ar:db.ar,esc,urlFor,loadDictionary});
  if (view==='tafsir') return tafsirLibrary(params);
  if (view==='roots') return rootsView();
  if (view==='study') return title('Connected study','Follow a name, theme or event back to its Quranic passages.')+studyLinks()+'<p><a href="#tafsir">Tafsir library</a></p><p><a href="#roots">Quranic root dictionary</a></p>'+'<a class="text-link" href="#sources">Sources &amp; research method '+icon('arrow')+'</a>';
  const trackId=Object.prototype.hasOwnProperty.call(tracks,params.get('path'))?params.get('path'):'origins';
  const path=tracks[trackId];
  const items=view==='prophets'?prophets:view==='topics'?topics:view==='timeline'?path.events:[];
  const item=items.find(x=>x.id===params.get('item'));
  const base='#'+view+(view==='timeline'?'?path='+trackId:'');
  if (item) {
    const refs=expandReferences(item.refs,db.ar);
    return `<a class="back" href="${base}">${icon('back')} ${studyItems.find(x=>x[0]===view)[1]}</a>`+
      title(item.title||item.name,item.description||'Selected passages from the Quran.')+
      `<p class="source-refs">${item.refs.map(esc).join(' · ')}</p>
      ${(item.hadith||[]).map(h=>`<aside class="note"><strong>Related hadith</strong><p><a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.label)}</a> · ${esc(h.note)}</p></aside>`).join('')}
      <details class="inline-settings"><summary>${icon('settings')} Reading settings</summary>${readingSettings()}</details><div class="verses">${refs.map(ref=>verse(index.byRef.get(ref))).join('')}</div>`;
  }
  const back='<a class="back" href="#study">'+icon('back')+' Connected study</a>';
  if (view==='revelation') {
    const period=['meccan','medinan'].includes(params.get('period'))?params.get('period'):'all';
    return back+title('Revelation context','Traditional surah-level classifications. Individual passages can belong to a different period, and scholarly classifications can differ.')+
      '<div class="segment">'+['all','meccan','medinan'].map(p=>`<a href="#revelation?period=${p}" ${p===period?'aria-current="true"':''}>${p[0].toUpperCase()+p.slice(1)}</a>`).join('')+'</div>'+
      meta.chapters.filter(c=>period==='all'||c.type===period).map(chapterRow).join('');
  }
  const headings={prophets:['Prophetic narratives','Selected passages for 25 prophets. The directory is not a chronology. Dhul-Kifl is included in the commonly taught list; scholars discuss his identity and status.'],topics:['Themes & topics','30 editorial starting points. Categories overlap, and the index covers selected ayat.'],timeline:['Research timelines','Follow the passages in a study path. Dates are left open where the sources do not establish them.']};
  const tabs=view==='timeline'?'<div class="path-tabs">'+Object.entries(tracks).map(([key,t])=>`<a href="#timeline?path=${key}" ${key===trackId?'aria-current="true"':''}>${esc(t.name)}</a>`).join('')+'</div>'+titleSmall(path.name,path.description):'';
  return back+title(...headings[view])+tabs+'<div class="study-list">'+items.map(x=>`<a href="${base}${base.includes('?')?'&':'?'}item=${x.id}"><span><strong>${esc(x.title||x.name)}</strong><small>${esc(x.description || (x.alias!==x.name?x.alias+' · ':'')+x.refs.length+' linked passages')}</small></span>${x.ar?`<span class="row-ar" lang="ar" dir="rtl">${esc(x.ar)}</span>`:icon('chevron')}</a>`).join('')+'</div>';
}
function titleSmall(heading, description) {return '<h2>'+esc(heading)+'</h2><p class="muted">'+esc(description)+'</p>';}
function savedView() {
  const pin=readingPin?`<a href="${urlFor(readingPin)}" class="pinline">${icon('pin')} Reading pin · ${readingPin}${icon('arrow')}</a>`:'';
  return title('Saved ayat','Your collection on this device.')+pin+
    (saved.size?`<details class="inline-settings"><summary>${icon('settings')} Reading settings</summary>${readingSettings()}</details><div class="verses">${[...saved].map(ref=>verse(index.byRef.get(ref))).join('')}</div>`:
    empty('Keep a passage here','Tap the bookmark beside an ayah to add it to your collection.')+'<a class="text-link" href="#index">Open the Quran index '+icon('arrow')+'</a>');
}
function sourceView() {
  const links=[
    ['Root dictionary','Quran Roots Dictionary Project v0.1.0, 9 September 2026. Source-backed summaries and form definitions selected by Pocket Quran. Evidence identifiers refer to Lane, Maqayis or Mufradat. Where a derivation is uncertain, consult the attested word examples.','GPL v3 and source notices','ROOT-LICENSE.txt'],
    ['Dictionary data','The separately licensed dictionary extract is provided in its editable form. Quranics examples are grouped by lemma and bilingual meaning, ranked by frequency and linked to the first occurrence.','Editable dictionary extract','root-dictionary.json'],
    ['Word meanings','Quranics (2026), word dataset v5, 25 November 2026, CC BY 4.0. English and Urdu segment glosses grouped by word. Pronouns and disconnected letters with missing glosses are labelled from Corpus grammar. These are vocabulary aids.','Quranics dataset','https://quranics.net/en/downloads.html'],
    ['Gloss licence','Credit to Quranics for the lexicon glosses.','Creative Commons Attribution 4.0','https://creativecommons.org/licenses/by/4.0/'],
    ['Indo-Pak text','DigitalKhatt contributors. Reading lines joined and surah headings excluded.','DigitalKhatt MIT terms','DigitalKhatt-MIT.txt'],
    ['Indo-Pak font','DigitalKhatt Indo-Pak variable font.','SIL Open Font License','DigitalKhatt-OFL.txt'],
    ['Arabic Quran','QPC Hafs from the King Fahd Glorious Quran Printing Complex. Independently reconstructed from Quranpedia.net Mushaf 2, 7 December 2026, in the reader’s v18 encoding. Checked against the original Quran Foundation reference digest.','Edition and source','QPC-NOTICE.txt'],
    ['English interpretation','Marmaduke Pickthall, The Meaning of the Glorious Koran (1930). Translations present the meanings of the Arabic text.','Dataset provenance','sources.json'],
    ['Urdu interpretation','Muhammad Junagarhi, distributed by QuranEnc.com, version 1.1.3.','QuranEnc edition','https://quranenc.com/en/browse/urdu_junagarhi'],
    ['Arabic typography','QPC Hafs, supplied through Quran Foundation, renders the ayat offline. Amiri Quran is used for headings. Surah and juz metadata comes from Tanzil.','QPC font licence','QPC-FONT-LICENSE.txt'],
    ['Connected study','Muhammad Usman Buttar began this research project in 2015. Its prophetic narratives, timelines and themes form a selective editorial index. Some ayat appear under several themes. Each entry links to its source passages.','Dataset licence','DATA-LICENSE.txt']
  ];
  const attribution = studyContent.editions.map(e=>
      `<section class="source-block"><h2>${esc(e.name)}</h2><p>${esc(e.revision)}</p><a href="${esc(e.source)}" rel="noopener" target="_blank">Source</a> · <a href="${esc(e.license)}" rel="noopener" target="_blank">Licence</a>${e.fontLicense?` · <a href="${esc(e.fontLicense)}" rel="noopener" target="_blank">Font licence</a>`:''}</section>`).join('')+
    '<section class="source-block"><h2>Quranic Arabic Corpus</h2><p>Morphology v0.4, copyright © 2011 Kais Dukes, GNU General Public License. The source file retains the original corpus and Tanzil notices.</p><a href="https://corpus.quran.com/download/" rel="noopener" target="_blank">Quranic Arabic Corpus</a> · <a href="quranic-corpus-morphology-0.4.txt" target="_blank">Annotation and notices</a></section>';
  return title('Sources & method')+attribution+links.map(([h,body,label,href])=>`<section class="source-block"><h2>${h}</h2><p>${body}</p><a href="${href}" target="_blank" rel="noopener">${label} ↗</a></section>`).join('')+
    '<a class="text-link" href="TANZIL-LICENSE.txt" target="_blank">Tanzil metadata notice ↗</a> · <a class="text-link" href="AMIRI-OFL.txt" target="_blank">Amiri heading font licence ↗</a>';
}
function loadCorpus() {
  if (!corpusPromise) corpusPromise = fetch('./quranic-corpus-morphology-0.4.txt').then(response=>{
    if (!response.ok) throw Error('Corpus unavailable');
    return response.text();
  }).then(text=>parseCorpus(text,index.byRef)).catch(error=>{
    corpusPromise=null;
    throw error;
  });
  return corpusPromise;
}
let dictionaryPromise;
function loadDictionary(){
  if(!dictionaryPromise) dictionaryPromise=Promise.all([loadCorpus(),loadGlosses(),fetch('./root-dictionary.json').then(r=>{
    if(!r.ok)throw Error('Dictionary unavailable');
    return r.json();
  })]).then(([corpus,glosses,defs])=>({roots:corpus.roots,entries:buildLexicon(corpus,defs,glosses)}))
    .catch(error=>{dictionaryPromise=null;throw error;});
  return dictionaryPromise;
}
function rootArticle(key,refs,entry) {
  const examples=entry.examples.slice(0,4).map(e=>`<li><b dir="rtl" lang="ar">${esc(e.form)}</b>
    <span lang="en">${esc(e.en)}</span><span lang="ur" dir="rtl">${esc(e.ur)}</span>
    <a href="${urlFor(e.ref)}" aria-label="Read Ayah ${e.ref}, word ${e.number}">${e.ref} · ${e.number}</a></li>`).join('');
  const senses=entry.forms.map(([form,en,refs])=>`<li><b dir="rtl" lang="ar">${esc(form)}</b> ${esc(en)} <small>${esc(refs.join(', '))}</small></li>`).join('');
  const usage=usageNotes[entry.key];
  const definition=usage?`<p class="root-meaning">${esc(usage[2])}</p><small>Pocket Quran · meaning in context · <a href="${urlFor(usage[0])}">${usage[0]}, word ${usage[1]}</a> · <a href="https://corpus.quran.com/qurandictionary.jsp?q=${encodeURIComponent(entry.key)}" target="_blank" rel="noopener">Quranic Arabic Corpus</a></small>`:'<p>See the attested word forms below. A single underlying meaning is uncertain.</p>';
  const origin='https://github.com/kwanite/quran-roots-dictionary/blob/699102a7faa3d8938331d3630763a5f3202211a8/data/roots/';
  return `<article class="root-article"><h2 lang="ar" dir="rtl">${esc(entry.ar)}</h2>
    <p>${entry.count} occurrences in ${refs.size} ayat</p>
    ${entry.summary?`<p class="root-meaning">${esc(entry.summary)}</p><small>${esc(entry.refs.join(', '))}</small>`:definition}
    <h3>Meanings in context</h3><ul class="lex-examples">${examples}</ul>
    ${senses?`<details><summary>Word forms and senses (${entry.forms.length})</summary><ul>${senses}</ul></details>`:''}
    <p><a href="${origin+encodeURIComponent(entry.file)}" target="_blank" rel="noopener">Dictionary evidence</a> · <a href="#sources">Sources and licences</a></p>
    <details open><summary>All matching ayat (${refs.size})</summary><div class="root-links">${[...refs].map(ref=>`<a href="${urlFor(ref)}">${ref}</a>`).join('')}</div></details></article>`;
}
function rootMatches(query, roots, entries) {
  const root=fold(query).replace(/\s+/gu,'');
  if(!root) return '<p>Enter an Arabic root or select one below.</p><div class="root-links">'+[...roots.keys()]
    .sort((a,b)=>a.localeCompare(b,'ar')).map(key=>`<a href="#roots?root=${encodeURIComponent(key)}" lang="ar" dir="rtl">${esc(entries.get(key).ar)}</a>`).join('')+'</div>';
  const matches=[...roots].filter(([key])=>fold(key)===root || fold(entries.get(key).ar)===root);
  if(!matches.length) return '<p role="status">No matching root.</p>';
  const passages=new Set(matches.flatMap(([,refs])=>[...refs]));
  const links=['topics','prophets'].flatMap(section=>
    (section==='topics'?topics:prophets).filter(item=>expandReferences(item.refs,db.ar).some(ref=>passages.has(ref)))
      .map(item=>`<a href="#${section}?item=${item.id}">${esc(item.name||item.title)}</a>`));
  return matches.map(([key,refs])=>rootArticle(key,refs,entries.get(key))).join('')+
    (links.length?'<h2>Related study</h2><div class="chips">'+links.join(' ')+'</div>':'');
}
function refreshDictionary(){
  loadDictionary().then(({roots,entries})=>{
    const input=$('#root-query');
    if(input) $('#root-results').innerHTML=rootMatches(input.value,roots,entries);
  }).catch(()=>{if($('#root-results')) $('#root-results').textContent='Dictionary unavailable. Reopen this page to try again.';});
}
function rootsView() {
  const root = new URLSearchParams(location.hash.split('?')[1]).get('root') || '';
  refreshDictionary();
  return title('Quranic root dictionary','Explore 1,642 roots. Word meanings depend on context. Each example links to its Ayah and gives the word number.')+`<label>Arabic root<input id="root-query" type="search" lang="ar" dir="rtl" value="${esc(root)}"></label>
  <div id="root-results"><p role="status">Opening the dictionary…</p></div>`;
}
let glossPromise;
function loadGlosses() {
  if (!glossPromise) glossPromise=fetch('./glosses.json').then(response=>{
    if(!response.ok) throw Error('Word meanings unavailable');
    return response.json();
  }).catch(error=>{glossPromise=null;throw error;});
  return glossPromise;
}
function wordCard(entry) {
  const {number,form,parts,label,grammatical}=entry;
  const analysis=parts.map(part=>`<li><b dir="rtl" lang="ar">${esc(part.form||'∅')}</b> · ${esc(part.tag)}
    ${part.root?` · Root <a href="#roots?root=${encodeURIComponent(part.root)}" lang="ar" dir="rtl">${esc(part.root)}</a>`:''}
    ${part.lemma?` · Lemma <span lang="ar" dir="rtl">${esc(part.lemma)}</span>`:''}
    <small>${esc(part.features)}</small></li>`).join('');
  return `<details class="word-card" translate="no"><summary><span>${number}</span><b lang="ar" dir="rtl">${esc(form)}</b>
    <span lang="en">${esc(label[0])}</span><span lang="ur" dir="rtl">${esc(label[1])}</span></summary>
    <ul>${analysis}</ul><small>${grammatical?'Grammatical label':'Quranics · lexical gloss'} · Quranic Arabic Corpus</small></details>`;
}
document.addEventListener('toggle',async event=>{
  const panel=event.target;
  if (!panel.open || !panel.dataset?.studyRef) return;
  const ref=panel.dataset.studyRef;
  const content=panel.querySelector('.study-content');
  if (content.dataset.ready) return;
  content.dataset.ready='true';
  content.textContent='Opening word study…';
  try {
    const [corpus,glosses]=await Promise.all([loadCorpus(),loadGlosses()]);
    const words=wordEntries(corpus.words.get(ref),glosses[ref]);
    content.innerHTML='<h2>Arabic morphology</h2><p>Choose a word to see its parts, lemma and available roots.</p>'+
      words.map(wordCard).join('')+'<a class="text-link" href="#sources">Word study sources</a>';
  } catch {
    content.textContent='Word study could not open. Close this panel and reopen it to retry.';
    delete content.dataset.ready;
  }
},true);
function setRecent(ref) {
  if (!ref) return;
  const indicator = $('#reading-position');
  if (indicator) indicator.textContent = 'Ayah '+ref+' · '+(state.rows.findIndex(row=>row.ref===ref)+1)+' of '+state.rows.length;
  if (recent?.ref===ref && recent?.mode===state.mode) return;
  recent={ref,mode:state.mode}; write('recent',recent,true);
}
function topVerse() {
  const rows=document.querySelectorAll('.verse[data-ref]');
  let lo=0, hi=rows.length-1;
  if (rows.length && window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2) return rows[rows.length-1].dataset.ref;
  const line=Math.min(window.innerHeight*0.33,240);
  while(lo<hi) {const mid=(lo+hi)>>1;if(rows[mid].getBoundingClientRect().bottom<=line)lo=mid+1;else hi=mid;}
  return rows[lo]?.dataset.ref;
}
function rememberVisible() {if(state.readerReady && state.view==='reader') setRecent(topVerse());}
function render() {
  if (!index) return;
  closeRecitation();
  clearTimeout(scrollTimer); clearTimeout(searchTimer);
  const serial=++navigationSerial;
  const [raw='', query='']=location.hash.slice(1).split('?');
  const routes=['home','reader','index','find','study','prophets','topics','timeline','revelation','saved','sources','roots','tafsir','graph'];
  const firstView=document.documentElement.dataset.startView==='reader'?'reader':'home';
  const view=routes.includes(raw)?raw:firstView, params=new URLSearchParams(query);
  state.view=view;state.readerReady=false;state.target='';
  const views={home,index:directory,find:finder,saved:savedView,sources:sourceView,reader:()=>reader(params)};
  main.innerHTML=views[view]?views[view]():studyView(view,params);
  if(typeof drawGraph==='function')drawGraph();
  nav(view==='reader'?'index':(['roots','tafsir','graph'].includes(view)||studyItems.some(i=>i[0]===view))?'study':view);
  document.title=(main.querySelector('h1')?.textContent||'Home')+' · Pocket Quran : Read and Listen';
  window.scrollTo(0,0);
  main.focus({preventScroll:true});
  if(view==='reader'){
    const target=state.target;
    const settle=()=>{
      if(serial!==navigationSerial)return;
      setRecent(target||state.rows[0].ref);
      if(target){
        const el=document.getElementById('v-'+target);
        el?.classList.add('arrived');
        el?.scrollIntoView({block:'start'});
      }
      state.readerReady=true;
    };
    if (!target) { requestAnimationFrame(settle); return; }
    // WebKit can return the previous view's already-resolved fonts.ready
    // before measuring this surah. Even one fewer line in earlier verses
    // can move the landing point past the requested Ayah.
    const font=script==='indopak'?'Pocket Quran Indo-Pak':'QPC Hafs';
    const sample=index.byRef.get(target).ar;
    const face=document.fonts?.load?.(arabicSize+'px "'+font+'"',sample);
    Promise.resolve(face).catch(()=>{}).then(()=>{
      if(serial!==navigationSerial)return;
      requestAnimationFrame(()=>{
        if(serial!==navigationSerial)return;
        // Resolve layout before reading the font set's readiness promise.
        void main.offsetHeight;
        Promise.resolve(document.fonts?.ready).then(()=>requestAnimationFrame(settle));
      });
    });
  }
}
function redrawVerses() {
  const visible = state.view==='reader' ? topVerse() : null;
  for (const el of document.querySelectorAll('.verse')) {
    const row = index.byRef.get(el.dataset.ref);
    const arabic = el.querySelector('.arabic');
    arabic.classList.toggle('indopak',script==='indopak');
    arabic.textContent=script==='indopak'?indoPak().verses[row.ref]:row.ar;
    el.querySelector('.verse-translations').innerHTML=verseTranslations(row);
  }
  if(visible && !$('#reader-settings')?.open) document.getElementById('v-'+visible)?.scrollIntoView({block:'start'});
}
document.addEventListener('click', e=>{
  const sameAnchor=e.target.closest('a[href^="#"]');
  if(sameAnchor?.hash==='#main'){e.preventDefault();main.focus();return;}
  if(sameAnchor && state.view==='reader') rememberVisible();
  const b=e.target.closest('button');if(!b || !index)return;
  if(b.dataset.zoom!==undefined){const map=$('.kgmap');if(map){const step=Number(b.dataset.zoom);map.style.width=(step?Math.max(100,Math.min(250,(parseInt(map.style.width)||100)+step*25)):100)+'%';map.style.setProperty('--kg-zoom',String(parseInt(map.style.width)/100));}return;}
  if (b.dataset.complete) {
    const ref=b.dataset.complete;
    const next=new Set(completed);
    if(next.has(ref)) next.delete(ref); else next.add(ref);
    if(!write('completed',[...next])) return;
    completed=next;
    b.setAttribute('aria-pressed',completed.has(ref));
    if($('#completion')) $('#completion').textContent=completed.size+' of 6,236 ayat marked read';
    return;
  }
  if (b.dataset.share) {void shareVerse(b.dataset.share);return;}
  if (b.dataset.listen) {listen(b);return;}
  if (b.hasAttribute('data-theme')) {theme=theme==='night'?'paper':'night';write('theme',theme);applyAppearance();return;}
  if (b.dataset.directory) {
    state.directory=b.dataset.directory;state.filter='';const filter=$('#filter');if(filter)filter.value='';
    document.querySelectorAll('[data-directory]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.directory===state.directory));
    $('#directory-list').innerHTML=directoryRows(state.view==='home');return;
  }
  if (b.dataset.query) {$('#find-query').value=b.dataset.query;updateSearch(b.dataset.query);return;}
  if (b.hasAttribute('data-more')) {state.limit+=24;const n=$('#matches').querySelectorAll('.match').length;$('#matches').innerHTML=matches();$('#matches').querySelectorAll('.match')[n]?.focus();return;}
  if (b.dataset.save) {
    const ref=b.dataset.save, next=new Set(saved);if(next.has(ref))next.delete(ref);else next.add(ref);
    if(!write('saved',[...next]))return;saved=next;
    if(state.view==='saved'){closeRecitation();const article=b.closest('article');const neighbor=article.nextElementSibling||article.previousElementSibling;const nextRef=neighbor?.dataset.ref;main.innerHTML=savedView();if(nextRef)document.querySelector('[data-save="'+nextRef+'"]')?.focus();else main.focus();}
    else {b.setAttribute('aria-pressed',saved.has(ref));b.setAttribute('aria-label',(saved.has(ref)?'Remove saved':'Save')+' ayah '+ref);b.title=saved.has(ref)?'Remove saved ayah':'Save ayah';}
    toast(saved.has(ref)?'Ayah '+ref+' saved.':'Ayah '+ref+' removed from Saved.');return;
  }
  if(b.dataset.pin) {
    if(!write('last-read',b.dataset.pin))return;readingPin=b.dataset.pin;
    if(state.view==='reader')setRecent(readingPin);
    document.querySelectorAll('[data-pin]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.pin===readingPin));
    toast('Reading pin set at '+readingPin+'.');return;
  }
  if(b.dataset.size) {
    arabicSize=Math.max(28,Math.min(52,arabicSize+Number(b.dataset.size)));write('arabic-size',arabicSize);applyAppearance();
    const zoom=b.closest('.zoom');zoom.querySelector('output').textContent=arabicSize+' px';
    zoom.querySelector('[data-size="-2"]').disabled=arabicSize<=28;zoom.querySelector('[data-size="2"]').disabled=arabicSize>=52;
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='translation-size'){
    translationSize=Number(e.target.value);write('translation-size',translationSize);applyAppearance();
    $('#translation-size-value').textContent=translationSize+' px';
  }
  if(e.target.id==='root-query') refreshDictionary();
  if(e.target.id==='filter'){state.filter=e.target.value;$('#directory-list').innerHTML=directoryRows(false);}
  if(e.target.id==='find-query'){const q=e.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>updateSearch(q),120);}
});
document.addEventListener('change',e=>{
  if(e.target.id==='layout'){
    document.documentElement.dataset.layout=e.target.value;
    write('layout',e.target.value);
  }
  if(e.target.id==='kg-select'){location.hash=e.target.value;return;}
  if(e.target.id==='reading-script'){
    script=e.target.value==='indopak' && indoPak()?'indopak':'uthmani';write('script',script);redrawVerses();
  }
  if(e.target.id==='compare-translations' || e.target.dataset.edition){
    if(e.target.id==='compare-translations') {compare=e.target.checked;write('compare-translations',compare);}
    else if(editionFor(e.target.value)?.language===e.target.dataset.edition.slice(0,2)) {
      translationIds[e.target.dataset.edition]=e.target.value;write('translation-editions',translationIds);
    }
    redrawVerses();
    $('#edition-settings').innerHTML=editionSettings();
  }
  if(e.target.id==='language'){language=e.target.value;write('language',language);redrawVerses();}
});
document.addEventListener('submit', e=>{
  if(e.target.id==='tafsir-jump') {
    e.preventDefault();
    const ref=parseRef(e.target.elements.reference.value,db.ar);
    if(ref) navigate('#tafsir?ayah='+ref);
    else toast('Enter a valid reference, such as 2:38.');
    return;
  }
  if(e.target.id!=='jump')return;e.preventDefault();
  const input=$('#ayah'),value=fold(input.value), ref=parseRef(state.mode==='surah'?state.id+':'+value:value,db.ar);
  if(!state.rows.some(r=>r.ref===ref)){toast('Enter an ayah within this '+state.mode+'.');input.focus();return;}
  navigate(urlFor(ref,state.mode));
});
// Native webviews may not provide a browser Back button. Leave pinch gestures to the OS.
let edgeStart;
document.addEventListener('touchstart',event=>{
  const t=event.touches[0];
  edgeStart=window.Capacitor?.isNativePlatform?.() && event.touches.length===1 && t.clientX<=24 ? {x:t.clientX,y:t.clientY}:null;
},{passive:true});
document.addEventListener('touchcancel',()=>{edgeStart=null;},{passive:true});
document.addEventListener('touchend',event=>{
  const t=event.changedTouches[0], start=edgeStart;edgeStart=null;
  if(!start || !t || event.touches.length || t.clientX-start.x<80 || Math.abs(t.clientY-start.y)>55 || state.view==='home')return;
  if(history.length>1)history.back();else navigate('#home');
},{passive:true});
window.addEventListener('hashchange',render);
window.addEventListener('scroll',()=>{if(!state.readerReady)return;clearTimeout(scrollTimer);scrollTimer=setTimeout(rememberVisible,200);},{passive:true});
window.addEventListener('pagehide',()=>{rememberVisible();closeRecitation();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)rememberVisible();});
async function boot(){
  try {
    const files=await Promise.all(['arabic','english','urdu','metadata'].map(async name=>{
      const response=await fetch('./'+name+'.json');if(!response.ok)throw Error(name);return response.json();
    }));
    db={ar:files[0],en:files[1],ur:files[2]};meta=files[3];index=makeIndex(db,meta);related=new Map();
    for(const t of topics)for(const ref of expandReferences(t.refs,db.ar)){if(!related.has(ref))related.set(ref,[]);related.get(ref).push(t);}
    const pack = await fetch('./study-pack.json').then(response=>response.ok?response.json():null).catch(()=>null);
    try { studyContent=validateStudyPack(pack,index.byRef); }
    catch { studyContent=validateStudyPack({version:1,editions:[]},index.byRef); }
    if (indoPak()) {
      try {
        const font = new FontFace('Pocket Quran Indo-Pak', 'url('+INDOPAK_FONT+') format("woff2")');
        document.fonts.add(await font.load());
      } catch {
        studyContent.editions=studyContent.editions.filter(edition=>edition.kind!=='indopak');
      }
    }
    restore();render();
    if (window.Capacitor?.isNativePlatform?.()) {
      bindAyahLinks(window.Capacitor.Plugins?.App,index.byRef,ref=>{
        const target=urlFor(ref);
        if (location.hash!==target) navigate(target);
        else document.getElementById('v-'+ref)?.scrollIntoView({block:'start'});
      }).catch(()=>toast('Could not open the shared link.'));
    }
    if('serviceWorker' in navigator && ['http:','https:'].includes(location.protocol) && !window.Capacitor?.isNativePlatform?.()){
      navigator.serviceWorker.register('./sw.js').catch(()=>{});
    }
  } catch(error) {
    main.innerHTML=empty('The Quran text could not open','Please reopen the app or try again.')+'<button class="outline" id="retry">Try again</button>';
    $('#retry').onclick=boot;
  }
}
boot();
