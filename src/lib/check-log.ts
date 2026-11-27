import {z} from 'zod';

export const checkDetailSchema=z.object({
 v:z.literal(1),scope:z.enum(['source','report']),
 outcome:z.enum(['collected','unchanged','flagged','no_finding','limited','failed']),
 url:z.string().max(2000),title:z.string().max(300),publisher:z.string().max(150),
 access:z.enum(['full content','headline/snippet only','listing/feed','not retrieved']),
 reason:z.string().max(1000),publishedAt:z.string().nullable().optional(),
 change:z.string().max(100).optional(),retrievalError:z.string().max(500).optional(),
 discovered:z.number().int().nonnegative().optional(),defang:z.boolean().optional(),
});
export type CheckDetail=z.infer<typeof checkDetailSchema>;
export function encodeCheckDetail(detail:CheckDetail) {return JSON.stringify(checkDetailSchema.parse(detail));}
export function decodeCheckDetail(detail:unknown):CheckDetail|null {
 if(typeof detail!=='string')return null;
 try {const parsed=checkDetailSchema.safeParse(JSON.parse(detail));return parsed.success?parsed.data:null;}catch{return null;}
}
export const checkLabels={collected:'Source collected',unchanged:'Unchanged',flagged:'Flagged for review',no_finding:'No finding detected',limited:'Limited content',failed:'Collection failed',unknown:'Outcome not recorded',pending:'Awaiting full report'} as const;
export const reportCheckStatuses=['report flagged','report no finding','report limited','report failed','article success','article failure'];
export const sourceCheckStatuses=['success','failed'];
export const outcomeStatuses:Record<string,string[]>={flagged:['report flagged'],no_finding:['report no finding'],limited:['report limited'],failed:['report failed','failed','article failure'],collected:['success'],unknown:['article success']};
export function reportOutcome(flagged:boolean,access:string,retrievalError?:string):CheckDetail['outcome'] {
 if(flagged)return 'flagged';if(retrievalError)return 'failed';if(access!=='full content')return 'limited';return 'no_finding';
}
export function reportCheckStatus(outcome:CheckDetail['outcome']) {return outcome==='flagged'?'report flagged':outcome==='no_finding'?'report no finding':outcome==='failed'?'report failed':'report limited';}
export function checkEntry(row:any,sources:Record<string,{name:string;url:string}>) {
 const detail=decodeCheckDetail(row.detail),source=sources[row.source_id];
 const scope=detail?.scope??(reportCheckStatuses.includes(row.status)?'report':'source');
 const outcome=detail?.outcome??(row.status==='success'?'collected':['failed','article failure'].includes(row.status)?'failed':'unknown');
 return {id:String(row.id),run_id:row.run_id,checked_at:row.checked_at,source_id:row.source_id,
  scope,outcome,label:checkLabels[outcome],publisher:detail?.publisher??source?.name??row.source_id??'Unknown source',
  title:detail?.title??(scope==='source'?source?.name??'Source request':'Article check (older entry)'),
  url:detail?.url??(scope==='source'?source?.url??null:null),access:detail?.access??'Not recorded',
  reason:detail?.reason??row.detail??'Assessment was not recorded for this older check.',
  published_at:detail?.publishedAt??null,change:detail?.change??null,retrieval_error:detail?.retrievalError??null,
  discovered:detail?.discovered??null,defang:detail?.defang??false,legacy:!detail};
}
