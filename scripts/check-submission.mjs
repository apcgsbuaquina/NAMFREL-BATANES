import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const base=process.env.SUBMISSION_TEST_ORIGIN??'http://127.0.0.1:3100';
await mkdir('tmp/submission-qa',{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
try{
 const response=await page.goto(base+'/dashboard');assert.equal(response.status(),200);
 assert.equal(await page.locator('.submission-table tbody tr').count(),3);
 assert.equal(await page.locator('form,textarea,input:not([type="search"])').count(),0);
 assert.equal(await page.getByTestId('news-total').innerText(),'53');
 assert.equal(await page.getByTestId('screened-total').innerText(),'52');
 assert.equal(await page.getByTestId('team-total').innerText(),'3');
 assert.equal(await page.locator('.secondary-header').innerText(),'Incident Report Intake Team · Batanes');
 assert.equal(await page.locator('.analytics-stat').count(),2);
 assert.equal(await page.locator('.analytics-grid > .analytics-panel').count(),2);
 for(const name of ['Critical team reports','Article screening coverage','Team report categories'])assert.equal(await page.getByText(name,{exact:true}).count(),0);
 assert.ok(await page.locator('.team-register').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.news-panel'))&Node.DOCUMENT_POSITION_FOLLOWING)));
 assert.equal(await page.locator('.recent-news-item').count(),1);
 await page.getByRole('button',{name:'All collected (53)',exact:true}).click();
 assert.equal(await page.locator('.recent-news-item').count(),6);
 await page.getByRole('button',{name:'Show more articles'}).click();
 assert.equal(await page.locator('.recent-news-item').count(),12);
 const search=page.getByRole('searchbox',{name:'Search archived articles'});
 await search.fill('zzzz-no-article-matches-zzzz');assert.equal(await page.locator('.recent-news-item').count(),0);
 await search.fill('  PHILSTAR  ');assert.ok(await page.locator('.recent-news-item').count()>0);
 assert.ok((await page.locator('.recent-news-item .news-metadata').allTextContents()).every(s=>s.includes('Philstar')));
 await search.fill('');assert.equal(await page.locator('.recent-news-item').count(),6);
 await page.getByRole('button',{name:'Batanes-linked (1)',exact:true}).click();
 assert.equal(await page.locator('.recent-news-item').count(),1);
 assert.equal(await page.getByText('Avg Sentiment',{exact:true}).count(),0);
 await page.screenshot({path:'tmp/submission-qa/dashboard-desktop.png',fullPage:true});
 for(const code of ['BATANES-001','BATANES-002','BATANES-003']){
  const r=await page.goto(base+'/dashboard/reports/'+code);assert.equal(r.status(),200);
  const text=await page.locator('main').innerText();assert.ok(!/Rosas Marlon/i.test(text));
  if(code==='BATANES-001'){assert.equal(await page.locator('.submission-update').count(),1);assert.equal(await page.getByRole('link',{name:'Read archived bulletin version'}).count(),2);}
  else assert.match(await page.locator('.submission-facts').innerText(),code==='BATANES-002'?/4:12 pm PHT/i:/4:24 pm PHT/i);
  if(code==='BATANES-003'){assert.match(await page.locator('.submission-report > p').first().innerText(),/Viber/);assert.match(await page.locator('.submission-correction').filter({hasText:'Corrected the earlier'}).innerText(),/Corrected the earlier/);}
 }
 for(const id of ['8af26522-61d3-456b-ad4f-774609fab271','a093e83e-40ef-49a0-a91b-e52872e3930a']){
  const r=await page.goto(base+'/dashboard/evidence/'+id);assert.equal(r.status(),200);assert.ok((await page.locator('.archived-evidence').innerText()).length>100);
 }
 for(const name of ['report','poster']){
  await page.goto(base+'/dashboard/'+name);await page.screenshot({path:'tmp/submission-qa/'+name+'.png',fullPage:true});
  if(name==='report')assert.match(await page.locator('main').innerText(),/4 December 2026/);
  if(name==='poster'){
   const img=page.locator('.supplied-poster img');assert.ok(await img.evaluate(i=>i.complete&&i.naturalWidth>0));
   assert.equal(await img.getAttribute('src'),'/submission/poster-v4.png');
   assert.equal((await page.locator('main').innerText()).trim(),'');assert.equal(await page.locator('.site-header').count(),1);assert.equal(await page.getByRole('link',{name:'Dashboard',exact:true}).getAttribute('href'),'/dashboard');
  }
 }
 const data=await(await page.request.get(base+'/api/team-reports')).json();assert.equal(data.reports.length,3);assert.equal(data.storage,'supabase');
 assert.equal((await page.request.post(base+'/api/team-reports',{data:{}})).status(),405);
 for(const name of ['final-report','poster']){
  const pdf=await page.request.get(base+'/submission/'+name+'.pdf');assert.equal(pdf.status(),200);assert.equal((await pdf.body()).subarray(0,5).toString(),'%PDF-');
 }
 await page.setViewportSize({width:390,height:844});
 for(const route of ['/dashboard','/dashboard/reports/BATANES-001','/dashboard/poster']){
  await page.goto(base+route);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No document-wide overflow at '+route);
  if(route==='/dashboard')await page.screenshot({path:'tmp/submission-qa/dashboard-mobile.png',fullPage:true});
 }
 console.log(JSON.stringify({origin:base,result:'passed',newsArticles:53,fullTexts:52,snippetOnly:1,teamReports:3,attachedUpdates:1,articleFilters:'passed',storage:data.storage,evidenceVersions:2,mobileWidth:390,publicTeamPostStatus:405,screenshots:'tmp/submission-qa'}));
}finally{await browser.close();}
