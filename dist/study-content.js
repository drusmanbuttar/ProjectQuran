export const INDOPAK_FONT = './fonts/IndoPak.woff2';
export const SHARE_ORIGIN = 'https://usmanbuttar.com/apps/pockett-quran/';

export function ayahLink(ref) {
  const [surah, ayah] = ref.split(':');
  return SHARE_ORIGIN + (surah==='1'?'':'surah/'+surah+'/') + '#ayah-' + ayah;
}

const languages = new Set(['en', 'ur', 'ar']);
const kinds = new Set(['indopak', 'translation', 'tafsir']);
const https = value => typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export function validateStudyPack(pack, byRef) {
  if (pack?.version !== 1 || !Array.isArray(pack.editions)) throw Error('Invalid study content version');
  const ids = new Set(['pickthall', 'junagarhi']);
  let scriptSeen = false;
  for (const edition of pack.editions) {
    const { id, kind, language, name, source, license, revision, verses } = edition;
    if (!/^[a-z][a-z0-9-]*$/.test(id) || ids.has(id) || !kinds.has(kind) ||
        !languages.has(language) || !nonempty(name) || !https(source) ||
        !https(license) || !nonempty(revision)) throw Error('Invalid edition metadata');
    ids.add(id);
    if (kind === 'indopak') {
      if (scriptSeen || language !== 'ar' || !https(edition.fontLicense)) throw Error('Invalid Indo-Pak edition');
      scriptSeen = true;
    }
    if (kind === 'translation' && language === 'ar') throw Error('Invalid translation language');
    const entries = Object.entries(verses ?? {});
    if (!entries.length || (kind !== 'tafsir' && entries.length !== byRef.size) ||
        entries.some(([ref, text]) => !byRef.has(ref) || !nonempty(text))) {
      throw Error('Invalid verse coverage in ' + id);
    }
  }
  return { editions: pack.editions };
}

const buckwalter = "'|>&<}AbptvjHxd*rzs$SDTZEgfqklmnhwYyFNKaui~o`{";
const arabic = "ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىيًٌٍَُِّْٰٱ";
const letters = new Map([...buckwalter].map((value,i)=>[value,arabic[i]]));
for (const [symbol, codePoint] of Object.entries({
  '_':0x0640, '^':0x0653, '#':0x0654, ':':0x06dc, '@':0x06df, '"':0x06e0,
  '[':0x06e2, ';':0x06e3, ',':0x06e5, '.':0x06e6, '!':0x06e8, '-':0x06ea,
  '+':0x06eb, '%':0x06ec, ']':0x06ed
})) letters.set(symbol,String.fromCodePoint(codePoint));
const decode = word => [...word].map(value=>letters.get(value) ?? value).join('');

export function parseCorpus(text, byRef) {
  const words = new Map(), roots = new Map();
  let segments = 0, wordCount = 0, lastRef, lastWord = 0, lastSegment = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith('(')) continue;
    const [location, form, tag, features] = line.split('\t');
    const locationParts = /^\((\d+:\d+):(\d+):(\d+)\)$/.exec(location);
    if (!locationParts || form===undefined || !tag || !features) throw Error('Malformed Quranic Arabic Corpus row');
    const [, ref, wordNumber, segmentNumber] = locationParts;
    const word = Number(wordNumber), segment = Number(segmentNumber);
    if (!byRef.has(ref)) throw Error('Corpus ayah is outside the verified verse index');
    if (ref!==lastRef) {
      if (words.has(ref)) throw Error('Corpus ayah repeated out of order');
      words.set(ref, []);
      lastRef = ref;
      lastWord = 0;
    }
    if (word!==lastWord) {
      if (word!==lastWord+1) throw Error('Corpus word sequence has a gap');
      wordCount++;
      lastWord = word;
      lastSegment = 0;
    }
    if (segment!==++lastSegment) throw Error('Corpus segment sequence has a gap');
    const feature = key => features.split('|').find(value=>value.startsWith(key+':'))?.slice(key.length+1);
    const rootCode = feature('ROOT'), lemmaCode = feature('LEM');
    const root = rootCode && decode(rootCode), lemma = lemmaCode && decode(lemmaCode);
    words.get(ref).push({ref, word, segment, form:decode(form), tag, root, lemma, features});
    if (root) {
      if (!roots.has(root)) roots.set(root, new Set());
      roots.get(root).add(ref);
    }
    segments++;
  }
  if (segments!==128219 || wordCount!==77429 || words.size!==6236) throw Error('Incomplete Quranic Arabic Corpus');
  return { words, roots };
}

// Accept only this reader's HTTPS URLs and its explicit application scheme.
export function incomingAyah(value, byRef) {
  if (typeof value !== 'string') return '';
  const web = /^https:\/\/usmanbuttar\.com\/apps\/pockett-quran\/(?:surah\/([1-9]\d{0,2})\/)?#ayah-([1-9]\d{0,2})$/.exec(value);
  const custom = /^pocketquran:\/\/ayah\/([1-9]\d{0,2})\/([1-9]\d{0,2})$/.exec(value);
  const match = web || custom;
  if (!match) return '';
  const ref = (match[1] || '1') + ':' + match[2];
  return byRef.has(ref) ? ref : '';
}

export async function bindAyahLinks(plugin, byRef, open) {
  if (!plugin) return;
  let received = false;
  await plugin.addListener('appUrlOpen', event => {
    const ref = incomingAyah(event?.url, byRef);
    if (ref) {
      received = true;
      open(ref);
    }
  });
  const launch = await plugin.getLaunchUrl();
  const ref = incomingAyah(launch?.url, byRef);
  if (ref && !received) open(ref);
}

// The Quranics lexicon omits standalone pronouns and the disconnected letters.
// Label these from their Corpus grammatical tags, without inferring hidden meanings.
const grammaticalLabels = {
  '1S':['I','میں'], '1P':['we','ہم'], '2MS':['you (singular)','تم'],
  '2MP':['you (plural)','تم سب'], '2D':['you two','تم دونوں'],
  '3MS':['he / it','وہ'], '3FS':['she / it','وہ'], '3MP':['they','وہ سب'],
  '3FP':['they (feminine)','وہ سب'], '3D':['they two','وہ دونوں'],
  INL:['Disconnected letters','حروفِ مقطعات']
};

export function wordEntries(segments, glosses) {
  const groups = new Map();
  for (const segment of segments) {
    if (!groups.has(segment.word)) groups.set(segment.word, []);
    groups.get(segment.word).push(segment);
  }
  if (groups.size !== glosses?.length) throw Error('Word coverage mismatch');
  return [...groups].map(([number, parts]) => {
    const pair = glosses[number-1];
    const tag = parts[0].tag==='INL' ? 'INL' : parts[0].features.split('|').pop();
    const grammar = parts.length===1 && ['PRON','INL'].includes(parts[0].tag);
    const label = pair[0] && pair[1] ? pair : grammar && grammaticalLabels[tag];
    if (!label) throw Error('Missing gloss');
    return {number, parts, label, grammatical:!pair[0], form:parts.map(part=>part.form).join('')};
  });
}
