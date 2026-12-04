import {db} from './db';
import {approvedReports,submissionVersion,validateTeamReports} from './team-reports';
export async function loadTeamReports(){
 // The versioned release is real team-submitted data, not demo data. It keeps the
 // presentation available while the one-table SQL migration is being installed.
 try{
  const result=await db().from('team_reports').select('report_code,payload,submission_version').order('report_code');
  if(result.error)throw new Error('DATABASE_UNAVAILABLE');
  if(result.data.some(r=>r.submission_version!==submissionVersion||r.report_code!==r.payload?.code))throw new Error('RELEASE_MISMATCH');
  const reports=validateTeamReports(result.data.map(r=>r.payload));
  if(JSON.stringify(reports)!==JSON.stringify(approvedReports))throw new Error('RELEASE_MISMATCH');
  return {reports,version:submissionVersion,storage:'supabase' as const};
 }catch{
  return {reports:approvedReports,version:submissionVersion,storage:'versioned-release' as const};
 }
}
