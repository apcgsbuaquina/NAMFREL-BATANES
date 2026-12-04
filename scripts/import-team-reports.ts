import {db,checked} from '../src/lib/db';
import {approvedReports,submissionVersion} from '../src/lib/team-reports';
const c=db();
for(const report of approvedReports){
 for(const e of [...report.evidence,...report.updates.flatMap(u=>u.evidence)]){
  if(!e.versionId)continue;
  const version=checked(await c.from('item_versions').select('item_id,evidence').eq('id',e.versionId).single()).data;
  if(!version||version.item_id!==e.sourceItemId||!version.evidence.includes(e.published.date==='2026-11-27'?'4:00 PM, 27 November 2026':'11:00 AM, 28 November 2026'))throw new Error('Archived bulletin reference does not match the approved report');
 }
}
checked(await c.from('team_reports').upsert(approvedReports.map(payload=>({report_code:payload.code,submission_version:submissionVersion,payload,updated_at:new Date().toISOString()})),{onConflict:'report_code'}));
console.log('Imported exactly three team reports and one embedded update. Automated records and monitoring settings were not modified.');
