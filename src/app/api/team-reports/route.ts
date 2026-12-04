import {loadTeamReports} from '@/lib/team-report-data';
import {submissionDate} from '@/lib/team-reports';
export const dynamic='force-dynamic';
export async function GET(){return Response.json({submissionDate,...await loadTeamReports()});}
