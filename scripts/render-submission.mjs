import {chromium} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1122,height:1500}});
 if(!process.argv.includes('--poster-only')){
  await page.goto(pathToFileURL(resolve('public/submission/final-report.html')).href);
  await page.pdf({path:'public/submission/final-report.pdf',format:'A4',printBackground:true,margin:{top:'16mm',bottom:'16mm',left:'14mm',right:'14mm'}});
 }
 await page.goto(pathToFileURL(resolve('public/submission/poster.html')).href);
 await page.emulateMedia({media:'print'});
 const size=await page.locator('.supplied-poster img').evaluate(i=>({width:i.naturalWidth,height:i.naturalHeight}));
 await page.setViewportSize(size);
 // Chromium rounds paper dimensions; allow two pixels to avoid a blank second page.
 await page.pdf({path:'public/submission/poster.pdf',width:size.width+'px',height:(size.height+2)+'px',printBackground:true,margin:{top:0,bottom:0,left:0,right:0}});
 console.log('Rendered the supplied poster image alone as one PDF page.');
}finally{await browser.close();}
