import Link from 'next/link';
import {loadTeamReports} from '@/lib/team-report-data';
import {loadNewsArchive} from '@/lib/news-archive';
import {displayTime} from '@/lib/team-reports';
import {SubmissionHeader,SubmissionFooter,TeamTable,Findings} from '@/components/submission';
import {AnalyticsStats,ArticleCoverage,TeamUrgency,TeamCategories,SourceBreakdown} from '@/components/dashboard-analytics';
import RecentNews from '@/components/recent-news';
export const dynamic='force-dynamic';
export default async function Page(){
 const [{reports},news]=await Promise.all([loadTeamReports(),loadNewsArchive()]);
 return <div className="analytics-shell"><SubmissionHeader/><main className="submission-content analytics-content">
  <div className="analytics-intro"><div><h1>Batanes Election Incident Dashboard</h1><p>Archived news screening and consolidated team reports · Presentation / submission: 4 December 2026</p></div><span className="analytics-tag">Monitoring completed · 28 Nov 2026</span></div>
  <AnalyticsStats reports={reports} news={news}/>
  <div className="analytics-grid"><ArticleCoverage news={news}/><TeamUrgency reports={reports}/><TeamCategories reports={reports}/><SourceBreakdown news={news}/></div>
  <div className="analytics-disclosure"><strong>Separate datasets:</strong> {news.available?news.total:'Unavailable'} collected news articles, three team reports and one update attached to BATANES-001. Actual election impact was not established; report totals are not confirmed incidents or violations.</div>
  <RecentNews articles={news.articles} available={news.available}/>
  <section className="analytics-panel team-register"><div className="analytics-panel-title"><h2>Consolidated team reports</h2><span className="analytics-tag">3 reports · 1 attached update</span></div><TeamTable reports={reports}/></section>
  <details className="analytics-panel analytics-extra"><summary>Team reporting timeline</summary><p className="analytics-note">Team logging is separate from source publication and incident occurrence. Date-only entries have no inferred sequence relative to timed entries.</p><ol className="submission-timeline">{reports.flatMap(r=>[{key:r.code,date:r.logged,text:r.code+' · Initial report'},...r.updates.map(u=>({key:u.id,date:u.logged,text:r.code+' · '+u.title+' (same report)'}))]).map(e=><li key={e.key}><strong>{displayTime(e.date)}</strong><span>{e.text}</span></li>)}</ol></details>
  <details className="analytics-panel analytics-extra"><summary>Findings and limitations</summary><Findings/></details>
  <section className="analytics-panel submission-links"><h2>Submission materials and archive</h2><p><Link href="/dashboard/report">Final report</Link> · <a href="/submission/final-report.pdf">Report PDF</a> · <Link href="/dashboard/poster">Poster</Link> · <a href="/submission/poster.pdf">Poster PDF</a></p><p><a href="/submission/final-report.html" download>Standalone report HTML</a> · <a href="/submission/poster.html" download>Standalone poster HTML</a> · <Link href="/">Automated monitoring archive</Link></p><p className="analytics-note">The archive’s four advisory/background records and collection statistics are retained separately. The last successful collection was 28 November 2026 at 11:55 p.m. PHT. This presentation does not restart monitoring.</p></section>
  <SubmissionFooter/>
 </main></div>;
}
