import {loadTeamReports} from '@/lib/team-report-data';
import {SubmissionHeader,Poster} from '@/components/submission';
export const dynamic='force-dynamic';
export default async function Page(){const {reports}=await loadTeamReports();return <><SubmissionHeader/><main className="submission-content"><p className="print-hint">Print-ready poster · choose the required paper size and fit-to-page setting in your browser. No poster dimensions were assumed.</p><Poster reports={reports}/></main></>;}
