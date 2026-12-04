import {notFound} from 'next/navigation';
import {loadTeamReports} from '@/lib/team-report-data';
import {SubmissionHeader,SubmissionFooter,ReportDetails} from '@/components/submission';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{code:string}>}){const {code}=await params;const {reports}=await loadTeamReports();const report=reports.find(r=>r.code===code);if(!report)notFound();return <><SubmissionHeader/><main className="submission-content"><ReportDetails report={report}/><SubmissionFooter/></main></>;}
