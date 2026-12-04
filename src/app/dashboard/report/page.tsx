import {loadTeamReports} from '@/lib/team-report-data';
import {SubmissionHeader,SubmissionFooter,PrintReport} from '@/components/submission';
export const dynamic='force-dynamic';
export default async function Page(){const {reports}=await loadTeamReports();return <><SubmissionHeader/><main className="submission-content printable-report"><p className="print-hint">Print this page using your browser, or save it as PDF. Submission date: 4 December 2026.</p><PrintReport reports={reports}/><SubmissionFooter/></main></>;}
