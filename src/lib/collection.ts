import { load } from 'cheerio';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { canonicalUrl, permittedGet, safeGet, validateUrl } from './safe-http';
import type { Source, Item } from './types';
import {PAGASA_WEEKLY_PDF_URL} from './official-documents';
import {discoverWeekly} from './pagasa-weekly';

export const normalize=(s:string)=>s.replace(/\s+/g,' ').trim();
export const fingerprint=(s:string)=>createHash('sha256').update(normalize(s)).digest('hex');
export function extract(html:string,selector:string) {const $=load(html);$('script,style,nav,header,footer,aside,form,iframe,.advertisement,.ads,.social,.share,.related,[aria-hidden="true"]').remove();const selected=$(selector);if(!selected.length) throw new Error('Content selector matched nothing; coverage gap');return normalize(selected.text()).slice(0,18000);}
export function publicationTime(raw?:string|null) {if(!raw) return null; // Never infer timezone from a naive timestamp.
 if(!/(?:Z|[+-]\d\d:?\d\d|GMT|UTC)\s*$/i.test(raw)) return null;
 const d=new Date(raw);return Number.isFinite(d.valueOf())?d.toISOString():null;}
export function parseArticle(html:string,url:string,source:Source):Item {
 const $=load(html);const text=extract(html,source.articleSelector??'article');if(text.length<100) throw new Error('Article content missing or too short');
 const title=normalize($('h1').first().text()||$('meta[property="og:title"]').attr('content')||$('title').text());
 return {url:canonicalUrl(url),title,text,publisher:source.name,publishedAt:publicationTime($('meta[property="article:published_time"]').attr('content')||$('time[datetime]').first().attr('datetime')),access:'full content'};
}
export function parseFeed(xml:string,source:Source):Item[] {
 if(/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true) throw new Error('Unsafe or malformed feed XML');
 const parsed=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@_',processEntities:false}).parse(xml);
 const arr=(x:unknown):any[]=>x==null?[]:Array.isArray(x)?x:[x];
 const rows=parsed.rss?.channel?.item??parsed.feed?.entry;if(!rows) throw new Error('No RSS/Atom entries');
 return arr(rows).slice(0,80).flatMap(row=>{try {
  const links=arr(row.link);const raw=typeof row.link==='string'?row.link:links.find(x=>!x['@_rel']||x['@_rel']==='alternate')?.['@_href'];
  const url=canonicalUrl(validateUrl(raw,source.allowedHosts).href);const title=normalize(String(row.title?.['#text']??row.title??''));
  const body=String(row.description??row.summary?.['#text']??row.summary??'');
  return [{url,title,text:extract(`<article>${body}</article>`,'article'),publisher:source.name,publishedAt:publicationTime(row.pubDate??row.published??row.updated),access:'headline/snippet only' as const}];
 }catch{return [];}});
}
export async function discover(source:Source,get:typeof permittedGet=permittedGet):Promise<{items:Item[];etag?:string;last_modified?:string;unchanged?:boolean}> {
 if(source.id==='pagasa-weekly'&&source.url===PAGASA_WEEKLY_PDF_URL)return discoverWeekly(source,get);
 if(source.kind==='brave') {
  if(!process.env.BRAVE_SEARCH_API_KEY) throw new Error('Brave API key not configured; search coverage unavailable');
  const endpoint='https://api.search.brave.com/res/v1/web/search?q='+encodeURIComponent('Batanes (election OR weather OR boat OR NAMFREL)')+'&count=20&freshness=pd';
  const r=await safeGet(endpoint,{hosts:['api.search.brave.com'],headers:{'X-Subscription-Token':process.env.BRAVE_SEARCH_API_KEY},timeout:7000});
  if(r.status!==200) throw new Error(`Search API HTTP ${r.status}`);
  const json=JSON.parse(r.text);
  const items=(json.web?.results??[]).flatMap((x:any)=>{try {return [{url:canonicalUrl(validateUrl(x.url).href),title:normalize(x.title),text:normalize(load(x.description??'').text()),publishedAt:null,publisher:new URL(x.url).hostname,access:'headline/snippet only' as const}];}catch{return [];}});
  return {items}; // Search URLs are saved as snippets; never automatically fetch arbitrary destinations.
 }
 const headers:Record<string,string>={};if(source.etag) headers['If-None-Match']=source.etag;if(source.last_modified) headers['If-Modified-Since']=source.last_modified;
 const r=await get(source.url,source.allowedHosts,headers);
 if(r.status===304) return {items:[],unchanged:true};
 const metadata={etag:r.headers.etag,last_modified:r.headers['last-modified']};
 if(source.kind==='feed') return {items:parseFeed(r.text,source),...metadata};
 if(source.kind==='page') {
  if(!source.selector) throw new Error('Explicit advisory selector required');
  let text=extract(r.text,source.selector);if(source.id==='pagasa-weather') text=text.split('Temperature and Relative Humidity Extremes')[0].trim();
  if(text.length<30) throw new Error(source.id==='pagasa-weekly'?'PAGASA HTML forecast is empty. Update this source to the official weekly PDF URL in sources/registry.json; manual review required until updated.':'Advisory extraction too short');
  const noGale=source.id==='pagasa-gale'&&/no Gale Warning Issued/i.test(text);
  if(/weekly|gale|weather/i.test(source.id)&&!noGale&&!/(?:issued|valid|forecast|warning|outlook).{0,160}\d{1,4}/i.test(text)) throw new Error('No dated advisory text; image/JS content requires manual review');
  const issue=text.match(/Issued at:\s*(\d{1,2}:\d{2}\s*[AP]M),?\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
  const publishedAt=issue?publicationTime(`${issue[2]} ${issue[1]} +0800`):null;
  return {items:[{url:canonicalUrl(source.url),title:source.name,text,publishedAt,publisher:source.name,access:'full content'}],...metadata};
 }
 if(!source.linkSelector) throw new Error('Explicit listing link selector required');
 const $=load(r.text);const seen=new Set<string>();const items:Item[]=[];
 $(source.linkSelector).each((_,el)=>{try {const a=$(el);const url=canonicalUrl(validateUrl(new URL(a.attr('href')??'',source.url).href,source.allowedHosts).href);const title=normalize(a.text());if(title.length>15&&!seen.has(url)){seen.add(url);items.push({url,title,text:'',publishedAt:null,publisher:source.name,access:'headline/snippet only'});}}catch{}});
 if(!items.length) throw new Error('Listing selector matched no usable links');
 return {items:items.slice(0,80),...metadata};
}
export async function retrieve(url:string,source:Source) {const r=await permittedGet(url,source.allowedHosts);return parseArticle(r.text,url,source);}
