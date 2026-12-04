import {chromium} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1122,height:1500}});
 await page.goto(pathToFileURL(resolve('public/submission/final-report.html')).href);
 await page.pdf({path:'public/submission/final-report.pdf',format:'A4',printBackground:true,margin:{top:'16mm',bottom:'16mm',left:'14mm',right:'14mm'}});
 await page.goto(pathToFileURL(resolve('public/submission/poster.html')).href);
 await page.emulateMedia({media:'print'});
 const height=await page.locator('.submission-poster').evaluate(el=>Math.ceil(el.getBoundingClientRect().bottom)+4);
 await page.pdf({path:'public/submission/poster.pdf',width:'1122px',height:height+'px',printBackground:true,margin:{top:0,bottom:0,left:0,right:0}});
 console.log('Rendered A4 report PDF and one-page content-sized poster PDF; poster paper size remains selectable when printing.');
}finally{await browser.close();}
