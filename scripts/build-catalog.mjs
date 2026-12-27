#!/usr/bin/env node
// Serpent — gera catalog.json: um catálogo compacto (≈1/10 do tamanho das fontes brutas)
// que o site carrega primeiro, para abrir rápido mesmo em aparelhos antigos.
// Uso: node scripts/build-catalog.mjs [--probe]   (Node 18+, sem dependências)
//   --probe  testa se cada servidor responde e grava o resultado em report.json (não remove canais:
//            o teste definitivo é feito no navegador de quem assiste).
import {readFile, writeFile} from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const cfg = JSON.parse(await readFile(new URL('sources.json', root), 'utf8'));
const PROBE = process.argv.includes('--probe');

async function get(url, type = 'json', tries = 3){
  for(let i = 1; ; i++){
    try{
      const r = await fetch(url, {signal: AbortSignal.timeout(120000)});
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return type === 'json' ? await r.json() : await r.text();
    }catch(e){ if(i >= tries) throw new Error(`${url}: ${e.message}`); await new Promise(s => setTimeout(s, 2000 * i)) }
  }
}
function parseM3U(txt, src){
  const out = []; let cur = null;
  for(const l of txt.split(/\r?\n/)){
    if(l.startsWith('#EXTINF')){
      const a = k => (l.match(new RegExp(k + '="([^"]*)"')) || [])[1] || '';
      cur = {tvg: a('tvg-id').split('@')[0], title: l.replace(/^#EXTINF:[^\s,]*(\s+[\w-]+="[^"]*")*\s*,/, '').replace(/\s*[ⓈⓉⒼⓎ]+\s*/g, ' ').trim(), logo: a('tvg-logo'), country: a('tvg-country').split(';')[0].toUpperCase(), src};
      cur.geo = /Ⓖ|geo-blocked/i.test(l);
    }else if(cur && l && !l.startsWith('#')){ cur.url = l.trim(); out.push(cur); cur = null }
  }
  return out;
}
const pick = (o, ks) => { const r = {}; for(const k of ks) if(o[k] != null && !(Array.isArray(o[k]) && !o[k].length) && o[k] !== false && o[k] !== '') r[k] = o[k]; return r };
const playable = u => /^https?:\/\//i.test(u) && !/(youtube\.com|youtu\.be|twitch\.tv|dailymotion\.com|facebook\.com)\//i.test(u);

const t0 = Date.now(), report = {gerado: new Date().toISOString(), fontes: {}};
const B = cfg.base.url;
const [channels, streams, logos, blocklist, countries, feeds] = await Promise.all(cfg.base.arquivos.map(n => get(B + n + '.json')));
report.fontes[cfg.base.nome] = {streams: streams.length, ok: true};

const blocked = new Set(blocklist.map(b => b.channel));
const meta = new Map(channels.map(c => [c.id, c]));
const bad = c => !c || blocked.has(c.id) || c.is_nsfw || c.closed || c.replaced_by || (c.categories || []).includes('xxx');
const seen = new Set(), outSt = [];
const key = u => u.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
for(const s of streams){
  if(!s.url || seen.has(key(s.url))) continue;
  if(s.channel && bad(meta.get(s.channel))) continue;
  seen.add(key(s.url));
  outSt.push(pick(s, ['channel', 'feed', 'title', 'url', 'quality', 'label', 'labels', 'user_agent', 'referrer']));
}
for(const L of cfg.listas.filter(l => l.ativa)){
  try{
    const items = parseM3U(await get(L.url, 'text'), L.id); let add = 0, dup = 0;
    for(const it of items){
      if(!playable(it.url)) continue;
      if(seen.has(key(it.url))){ dup++; continue }
      const id = meta.has(it.tvg) ? it.tvg : null;
      if(id && bad(meta.get(id))) continue;
      seen.add(key(it.url)); add++;
      outSt.push(pick({channel: id, title: it.title, url: it.url, logo: id ? '' : it.logo, country: id ? '' : it.country, labels: it.geo ? ['Geo-blocked'] : [], src: it.src}, ['channel', 'title', 'url', 'logo', 'country', 'labels', 'src']));
    }
    report.fontes[L.nome] = {itens: items.length, novos: add, duplicados: dup, ok: true};
  }catch(e){ report.fontes[L.nome] = {ok: false, erro: e.message} }
}
const used = new Set(outSt.map(s => s.channel).filter(Boolean));
const cat = {
  formato: 2, gerado: report.gerado,
  ch: channels.filter(c => used.has(c.id)).map(c => pick(c, ['id', 'name', 'alt_names', 'network', 'country', 'categories'])),
  st: outSt,
  lg: logos.filter(l => used.has(l.channel) && /^https:/.test(l.url || '')).map(l => pick(l, ['channel', 'feed', 'url'])),
  bl: [], // a lista de bloqueio já foi aplicada acima
  co: countries.map(c => pick(c, ['code', 'languages'])),
  fe: feeds.filter(f => used.has(f.channel)).map(f => ({channel: f.channel, id: f.id, is_main: f.is_main || undefined, name: f.name, languages: f.languages, broadcast_area: (f.broadcast_area || []).filter(a => a === 'c/BR')}))
};
// logos: um por canal, preferindo o principal
const lg = new Map(); for(const l of cat.lg){ const p = lg.get(l.channel); if(!p || (p.feed && !l.feed)) lg.set(l.channel, l) }
cat.lg = [...lg.values()].map(l => ({channel: l.channel, url: l.url}));

if(PROBE){
  const hosts = [...new Set(outSt.map(s => { try{ return new URL(s.url).origin }catch{ return null } }).filter(Boolean))];
  let alive = 0, i = 0;
  await Promise.all(Array.from({length: 48}, async () => { while(i < hosts.length){ const h = hosts[i++]; try{ await fetch(h, {method: 'HEAD', signal: AbortSignal.timeout(6000)}); alive++ }catch{} } }));
  report.servidores = {total: hosts.length, respondendo: alive};
}
const json = JSON.stringify(cat);
await writeFile(new URL('catalog.json', root), json);
report.catalogo = {canais: cat.ch.length, sinais: cat.st.length, bytes: json.length, segundos: Math.round((Date.now() - t0) / 1000)};
await writeFile(new URL('report.json', root), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
