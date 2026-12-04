import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadNewsArchive,summarizeNews,articleExcerpt,type ArchivedArticle} from '../src/lib/news-archive';
import {AnalyticsStats,ArticleCoverage,TeamUrgency,TeamCategories} from '../src/components/dashboard-analytics';
import {approvedReports} from '../src/lib/team-reports';
const fixture:ArchivedArticle[]=[{id:'a',title:'SIMULATED article',url:'https://example.org/a',publisher:'TEST',publishedAt:null,checkedAt:null,access:'full content',excerpt:'TEST ONLY',linked:true},{id:'b',title:'SIMULATED limited article',url:'https://example.org/b',publisher:'TEST',publishedAt:null,checkedAt:null,access:'headline/snippet only',excerpt:'',linked:false}];
test('article coverage counts unique saved rows separately from curated team reports and limited content',()=>{
 const summary=summarizeNews(fixture);assert.deepEqual({total:summary.total,full:summary.fullText,limited:summary.limited,linked:summary.linked},{total:2,full:1,limited:1,linked:1});
 assert.equal(articleExcerpt('SIMULATED title and byline. MANILA – Retained article opening.'),'MANILA – Retained article opening.');
 const news={available:true as const,articles:fixture,...summary};
 const html=renderToStaticMarkup(<><AnalyticsStats reports={approvedReports} news={news}/><ArticleCoverage news={news}/><TeamUrgency reports={approvedReports}/><TeamCategories reports={approvedReports}/></>);
 assert.match(html,/data-testid="news-total">2/);assert.match(html,/data-testid="team-total">3/);assert.match(html,/data-testid="screened-total">1/);assert.doesNotMatch(html,/Avg Sentiment|Average sentiment/);assert.match(html,/not a confirmed-incident count/);
});
test('news loader excludes advisory/manual rows, keeps latest saved excerpt, and distinguishes unavailable data from zero',async()=>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.org';process.env.SUPABASE_SERVICE_ROLE_KEY='TEST';let available=true;
 const transport=mock.method(globalThis,'fetch',async(input:RequestInfo|URL)=>{
  const u=new URL(String(input));if(!available)return Response.json({code:'error'},{status:503});
  if(u.pathname.endsWith('/sources'))return Response.json([{id:'news',config:{kind:'feed'}},{id:'weather',config:{kind:'page'}}]);
  if(u.pathname.endsWith('/source_items')){assert.equal(u.searchParams.get('source_id'),'in.(news)');return Response.json([{id:'a',title:'TEST',canonical_url:'https://example.org/a',publisher:'TEST',published_at:null,last_verified_at:null,access:'full content',incident_id:null}]);}
  return Response.json([{item_id:'a',evidence:'Newest retained evidence',observed_at:'2026-11-28T00:00:00Z'},{item_id:'a',evidence:'Older evidence',observed_at:'2026-11-27T00:00:00Z'}]);
 });
 try{const result=await loadNewsArchive();assert.equal(result.total,1);assert.equal(result.articles[0].excerpt,'Newest retained evidence');available=false;const failed=await loadNewsArchive();assert.equal(failed.available,false);assert.equal(failed.total,null);}
 finally{transport.mock.restore();if(url===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=url;if(key===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=key;}
});
