import {notFound} from 'next/navigation';
import {db} from '@/lib/db';
import {approvedReports,allEvidence,displayTime} from '@/lib/team-reports';
import {SubmissionHeader,SubmissionFooter} from '@/components/submission';
import {phTime} from '@/lib/types';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{version:string}>}){
 const {version}=await params;const reference=approvedReports.flatMap(allEvidence).find(e=>e.versionId===version);if(!reference)notFound();
 let capture:{evidence:string;observed_at:string;item_id:string}|null=null;
 try{const result=await db().from('item_versions').select('evidence,observed_at,item_id').eq('id',version).single();if(!result.error&&result.data.item_id===reference.sourceItemId)capture=result.data;}catch{}
 const issued=reference.published.time?new Date(reference.published.date+'T'+reference.published.time+':00+08:00').valueOf():null;
 return <><SubmissionHeader/><main className="submission-content"><h1>{reference.label}</h1><p>Publisher: {reference.publisher} · Issue: {displayTime(reference.published)}</p><p>This is a specific retained evidence version, independent of later changes to the publisher&apos;s live page.</p>{capture?<><p>Recorded capture time: {phTime(capture.observed_at)}. This is separate from team logging and incident occurrence.</p>{issued&&new Date(capture.observed_at).valueOf()<issued&&<p className="submission-callout">The stored capture timestamp precedes the bulletin&apos;s stated issue time. This metadata discrepancy needs review; both values are retained without silently changing them.</p>}<p className="archived-evidence">{capture.evidence}</p></>:<p className="submission-callout">The archived text could not be loaded. Its reference is retained; no replacement bulletin or invented evidence is displayed.</p>}<p><a href={reference.url} target="_blank" rel="noreferrer">Publisher page (may now show a later bulletin)</a></p><SubmissionFooter/></main></>;
}
