import { permittedGet } from '../src/lib/safe-http';
import {load} from 'cheerio';
for(const url of ['https://www.pna.gov.ph/','https://www.pna.gov.ph/article/comelec-says-new-batanes-solon-known-by-election-night','https://www.pagasa.dost.gov.ph/weather','https://www.pagasa.dost.gov.ph/weather/weather-outlook-weekly','https://www.pagasa.dost.gov.ph/marine/gale-warning']) {
 try {const r=await permittedGet(url,[new URL(url).hostname]);const $=load(r.text);
 const selectors=$('[id],[class]').toArray().filter(e=>/weather|forecast|weekly|gale|content|article|synop|issued|general/i.test(($(e).attr('id')??'')+' '+($(e).attr('class')??''))).map(e=>({tag:e.tagName,id:$(e).attr('id'),class:$(e).attr('class'),length:$(e).text().trim().length})).slice(-65);
 console.log(JSON.stringify({url,selectors,links:$('a').toArray().filter(e=>/NATIONAL|PROVINCIAL/.test($(e).text())).map(e=>$(e).attr('href')),scripts:$('script[src]').toArray().map(e=>$(e).attr('src')).slice(-10)}));
 }catch(e){console.log(url,(e as Error).message);}
}
