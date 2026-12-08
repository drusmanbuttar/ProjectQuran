import {topics,prophets,tracks} from './catalog.js';
import {expandReferences} from './library.js';

const themesAr='الخلق والكون|الإيمان والغيب|العبادة|المجتمع والعدل|الأسرة والعلاقات|المال والتجارة|الأخلاق والسلوك|العلم والتفكر|الرحمة والتوبة|الصبر والابتلاء|قصص قرآنية|الطبيعة والكائنات|الموت والبعث|الحساب والجزاء|الجنة|النار|الأنبياء والرسل|الوحي والكتب|الملائكة والجن|أصل الإنسان وكرامته|الصلاة والطهارة|الصوم ورمضان|الحج والشعائر|الزكاة والتكافل|الميراث والوصايا|الطعام والحلال|النزاع والسلام والعهود|الأمانات والعهود والشهادة|الدعاء والذكر|الإخلاص والنفاق'.split('|');
const themesUr='تخلیق اور کائنات|ایمان اور غیب|عبادت|معاشرہ اور انصاف|خاندان اور رشتے|مال اور تجارت|اخلاق اور کردار|علم اور غور و فکر|رحمت اور توبہ|صبر اور آزمائش|قرآنی واقعات|فطرت اور جاندار|موت اور دوبارہ زندگی|حساب اور جواب دہی|جنت|جہنم|انبیاء اور رسول|وحی اور کتابیں|فرشتے اور جن|انسانی اصل اور وقار|نماز اور طہارت|روزہ اور رمضان|حج اور مناسک|زکوٰۃ اور کفالت|وراثت اور وصیت|خوراک اور حلال|جنگ، امن اور معاہدے|امانت، وعدے اور گواہی|دعا اور ذکر|اخلاص اور نفاق'.split('|');
const eventsUr='آسمان اور زمین|زندگی|آدم|آدم|نوح|ہود اور صالح|ابراہیم|یوسف|موسیٰ اور ہارون|داؤد اور سلیمان|عیسیٰ|محمد|اقرأ|ہجرت|بدر|فتح|موت اور برزخ|دوبارہ اٹھنا|حساب|جنت اور جہنم'.split('|');
const ethics=[
 ['justice','Justice','العدل','انصاف','4:135'],['trust','Trust','الأمانة','امانت','4:58'],
 ['trade','Trade','التجارة','تجارت','2:282'],['honesty','Honesty','الصدق','دیانت داری','83:1-3'],
 ['consultation','Consultation','الشورى','مشاورت','42:38'],['accountability','Accountability','المحاسبة','جواب دہی','99:7-8']
];
export function graphNodes(ar){
 const nodes=ethics.map(([id,en,a,u,ref])=>({id,names:[en,a,u],refs:[ref],group:0}));
 topics.forEach((t,i)=>nodes.push({id:'t-'+t.id,names:[t.title||t.name,themesAr[i],themesUr[i]],refs:t.refs,group:1}));
 prophets.forEach(p=>nodes.push({id:'p-'+p.id,names:[p.name,p.ar,p.ar],refs:p.refs,group:2}));
 let i=0;
 for(const [key,path] of Object.entries(tracks)) for(const e of path.events)
   nodes.push({id:key+'-'+e.id,names:[e.title,e.ar,eventsUr[i++]],refs:e.refs,group:3});
 return nodes.map(n=>({...n,verses:[...new Set(expandReferences(n.refs,ar))]}));
}
export function graphView(params,{ar,esc,urlFor,loadDictionary}){
 const lang=['en','ar','ur'].includes(params.get('lang'))?params.get('lang'):'en';
 const l=['en','ar','ur'].indexOf(lang), tr=(...s)=>s[l];
 const groups=[tr('Quranic Ethics','الأخلاق القرآنية','قرآنی اخلاق'),tr('Themes','الموضوعات','موضوعات'),tr('Prophets','الأنبياء','انبیاء'),tr('Events','الأحداث','واقعات')];
 const nodes=graphNodes(ar), active=nodes.find(n=>n.id===params.get('node'));
 const target=active||{id:'ethics',names:['Quranic Ethics','الأخلاق القرآنية','قرآنی اخلاق'],verses:nodes.filter(n=>!n.group).flatMap(n=>n.verses)};
 const refs=new Set(target.verses);
 const url=(id,page=0,language=lang)=>'#graph?node='+encodeURIComponent(id)+'&lang='+language+'&page='+page;
 const related=active?nodes.filter(n=>n!==active).map(n=>({n,shared:n.verses.filter(v=>refs.has(v))})).filter(x=>x.shared.length).sort((a,b)=>b.shared.length-a.shared.length):nodes.slice(0,6).map(n=>({n,shared:n.refs}));
 const edges=related.length?related:target.verses.map(ref=>({shared:[ref]}));
 const pages=Math.ceil(edges.length/6),page=Math.max(0,Math.min(pages-1,parseInt(params.get('page'),10)||0));
 const visible=edges.slice(page*6,page*6+6);
 const read=tr('Read','اقرأ','پڑھیں'),tafsir=tr('Tafsir','التفسير','تفسیر');
 const name=n=>esc(n.names[l]);
 const link=(n,label)=>`<a href="${url(n.id)}">${label}</a>`;
 const roots=tr('Arabic roots in these Ayat','الجذور في هذه الآيات','ان آیات کے عربی مادّے');
 const token=url(target.id,page);
 loadDictionary().then(({entries,roots:map})=>{
   const box=document.getElementById('graph-roots');
   if(!box||box.dataset.token!==token)return;
   const links=[];
   for(const [key,occurrences] of map){
     const ref=target.verses.find(v=>occurrences.has(v));
     if(!ref)continue;
     const word=entries.get(key).ar;
     links.push(`<a href="#roots?root=${encodeURIComponent(word)}"><b lang="ar">${esc(word)}</b> <bdi dir="ltr">${ref}</bdi></a>`);
   }
   box.innerHTML=links.join('')||'—';
 }).catch(()=>{const box=document.getElementById('graph-roots');if(box?.dataset.token===token)box.textContent=tr('Roots unavailable','الجذور غير متاحة','مادّے دستیاب نہیں')});
 return `<section class="kg" lang="${lang}" dir="${l?'rtl':'ltr'}">
 <div class="kgbar"><a href="#study">${tr('Connected study','الدراسة المترابطة','مربوط مطالعہ')}</a><div>${['English','العربية','اردو'].map((label,i)=>`<a href="${url(target.id,page,['en','ar','ur'][i])}" ${i===l?'aria-current="true"':''}>${label}</a>`).join(' ')}</div></div>
 <h1>${tr('Quran Knowledge Graph','خريطة المعرفة القرآنية','قرآنی علم کا نقشہ')}</h1>
 <p>${tr('Editorial study links. Select a topic to explore shared Ayat. A shared reference does not imply the same meaning.','روابط دراسية اجتهادية. اختر موضوعًا لاستكشاف الآيات المشتركة. الاشتراك في الآية لا يعني تطابق المعنى.','یہ مطالعاتی روابط ہیں۔ مشترک آیات دیکھنے کے لیے موضوع منتخب کریں۔ مشترک حوالہ یکساں معنی کا ثبوت نہیں۔')}</p>
 <label>${tr('Explore a category','اختر موضوعًا','موضوع منتخب کریں')}<select id="kg-select"><option value="${url('ethics')}">${groups[0]}</option>${groups.map((g,i)=>`<optgroup label="${g}">${nodes.filter(n=>n.group===i).map(n=>`<option value="${url(n.id)}" ${n===active?'selected':''}>${name(n)}</option>`).join('')}</optgroup>`).join('')}</select></label>
 <div class="kgbar"><a href="${url('ethics')}">${groups[0]}</a><div dir="ltr">${['−','100%','+'].map((x,i)=>`<button data-zoom="${i-1}" aria-label="${[tr('Zoom out','تصغير','چھوٹا کریں'),tr('Reset zoom','إعادة الضبط','اصل حجم'),tr('Zoom in','تكبير','بڑا کریں')][i]}">${x}</button>`).join('')}</div></div>
 <div class="kgscroll" tabindex="0" role="region" aria-label="${name(target)}"><div class="kgmap" dir="ltr">
 <div class="kgcenter" dir="auto">${name(target)}</div>
 ${visible.map(({n,shared},i)=>`<a class="kgitem k${i}" href="${n?url(n.id):urlFor(shared[0])}"><strong dir="auto">${n?name(n):read}</strong><span>${shared[0]}${shared.length>1?' +'+(shared.length-1):''}</span></a>`).join('')}</div></div>
 ${pages>1?`<div class="kgbar">${page?`<a href="${url(target.id,page-1)}">${tr('Previous','السابق','پچھلا')}</a>`:''}<bdi>${page+1} / ${pages}</bdi>${page+1<pages?`<a href="${url(target.id,page+1)}">${tr('Next','التالي','اگلا')}</a>`:''}</div>`:''}
 <h2>${name(target)} · ${refs.size}</h2>
 ${visible.filter(x=>x.n).map(({n,shared})=>`<div class="kgrow">${link(n,name(n))}<span>${shared.map(r=>`<a dir="ltr" href="${urlFor(r.split('-')[0])}">${r}</a>`).join(' ')}</span></div>`).join('')}
 <details open><summary>${tr('Ayat and translations','الآيات والترجمات','آیات اور تراجم')}</summary>${[...refs].map(r=>`<div class="kgrow"><a href="${urlFor(r)}">${read} <bdi dir="ltr">${r}</bdi></a><a href="#tafsir?ayah=${r}">${tafsir} <bdi dir="ltr">${r}</bdi></a></div>`).join('')}</details>
 <details><summary>${roots}</summary><div class="chips" id="graph-roots" data-token="${token}" aria-live="polite">…</div></details></section>`;
}

// Measure after layout so Arabic wrapping and font scaling never obscure labels.
let observer;
export function drawGraph(){
 observer?.disconnect();
 const map=document.querySelector('.kgmap');
 if(!map)return;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('aria-hidden','true');map.prepend(svg);
 const center=map.querySelector('.kgcenter'),items=[...map.querySelectorAll('.kgitem')];
 function paint(){
   const x=n=>n.offsetLeft+n.offsetWidth/2,y=n=>n.offsetTop+n.offsetHeight/2;
   svg.innerHTML=items.map(n=>{
     const bend=n.classList.contains('k0')||n.classList.contains('k1');
     const mid=bend&&y(center)>y(n)+map.offsetHeight*.4?' L '+x(center)+' '+y(n):'';
     return '<path fill="none" d="M '+x(center)+' '+y(center)+mid+' L '+x(n)+' '+y(n)+'"/>';
   }).join('');
 }
 paint();
 if(typeof ResizeObserver!=='undefined'){
   observer=new ResizeObserver(paint);
   [map,center,...items].forEach(n=>observer.observe(n));
 }
}
