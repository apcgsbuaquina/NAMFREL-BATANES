import {z} from 'zod';
import release from '../../submissions/team-reports.json';
export const submissionDate='2026-12-04';
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s);
const timestamp=z.object({date,time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable()});
const id=z.string().uuid().nullable();
const evidence=z.object({label:z.string(),url:z.string().url().refine(s=>s.startsWith('https://')),publisher:z.string(),published:timestamp,sourceItemId:id,versionId:id,note:z.string()}).refine(e=>!!e.versionId===!!e.sourceItemId,'Archived evidence requires both identifiers');
export const teamReportSchema=z.object({code:z.enum(['BATANES-001','BATANES-002','BATANES-003']),title:z.string(),urgency:z.enum(['MEDIUM','LOW']),reporter:z.string(),aiAssistance:z.enum(['ChatGPT','Claude']),logged:timestamp,occurrence:z.null(),scope:z.string(),municipalities:z.array(z.string()),summary:z.string(),sourceVerification:z.string(),impactVerification:z.string(),unknowns:z.array(z.string()),possibleProhibitedAct:z.string(),recommendedAction:z.string(),evidence:z.array(evidence).min(1),updates:z.array(z.object({id:z.string(),title:z.string(),logged:timestamp,summary:z.string(),evidence:z.array(evidence).min(1)})),related:z.array(z.string()),corrections:z.array(z.object({date,field:z.string(),original:z.string(),corrected:z.string(),reason:z.string()}))});
export type TeamReport=z.infer<typeof teamReportSchema>;
export type Evidence=TeamReport['evidence'][number];
export function validateTeamReports(input:unknown):TeamReport[]{
 const reports=z.array(teamReportSchema).length(3).parse(input).sort((a,b)=>a.code.localeCompare(b.code));
 if(new Set(reports.map(r=>r.code)).size!==3)throw new Error('Exactly three distinct team reports required');
 if(reports[0].urgency!=='MEDIUM'||reports.slice(1).some(r=>r.urgency!=='LOW'))throw new Error('Submission urgency totals changed');
 if(reports[0].updates.length!==1||reports[0].updates[0].id!=='BATANES-001-U1'||reports.slice(1).some(r=>r.updates.length))throw new Error('Only one update, attached to BATANES-001, is allowed');
 if(reports.slice(1).some(r=>r.logged.time!==null))throw new Error('Unknown logging times must remain unknown');
 if(reports.some(r=>r.related.some(code=>!reports.some(other=>other.code===code))))throw new Error('Unknown cross-reference');
 return reports;
}
export const approvedReports=validateTeamReports(release.reports);
export const submissionVersion=release.version;
export function displayTime(value:{date:string;time:string|null}){
 const label=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',day:'numeric',month:'short',year:'numeric'}).format(new Date(value.date+'T00:00:00+08:00'));
 if(!value.time)return label+' · time not recorded';
 return new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value.date+'T'+value.time+':00+08:00'))+' PHT';
}
export function allEvidence(report:TeamReport){return [...report.evidence,...report.updates.flatMap(u=>u.evidence)];}
