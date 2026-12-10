import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {renderToStaticMarkup} from 'react-dom/server';
import QRCode from 'qrcode';
import {approvedReports,submissionVersion} from '../src/lib/team-reports';
import {PrintReport,SubmissionFooter} from '../src/components/submission';
import SuppliedPoster from '../src/components/supplied-poster';
import {posterAsset} from '../src/lib/poster-asset';
const base='https://namfrel-batanes.vercel.app';
await mkdir('public/submission',{recursive:true});
const qr=await QRCode.toString(base+'/dashboard',{type:'svg',margin:2,errorCorrectionLevel:'M'});
await writeFile('public/submission/dashboard-qr.svg',qr);
const css=await readFile('src/app/globals.css','utf8');
for(const [name,title,body] of [
 ['final-report','Batanes final team report',<><PrintReport reports={approvedReports}/><SubmissionFooter/></>],
 ['poster','Batanes team report poster',<SuppliedPoster/>]
] as const){
 const content=renderToStaticMarkup(body).replaceAll('href="/dashboard',`href="${base}/dashboard`).replace('src="'+posterAsset.path+'"','src="data:'+posterAsset.mime+';base64,'+(await readFile('public'+posterAsset.path)).toString('base64')+'"');
 await writeFile('public/submission/'+name+'.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>'+css+'</style></head><body>'+(name==='poster'?content:'<main class="submission-content">'+content+'</main>')+'</body></html>');
}
const migration=await readFile('supabase/migrations/004_team_reports.sql','utf8');
const literal=(s:string)=>"'"+s.replaceAll("'","''")+"'";
const rows=approvedReports.map(r=>`(${literal(r.code)},${literal(submissionVersion)},${literal(JSON.stringify(r))}::jsonb)`).join(',\n');
await writeFile('supabase/submission-setup.sql','-- Generated from the validated submission release; run in this monitor project only.\nbegin;\n'+migration+'\ninsert into public.team_reports(report_code,submission_version,payload) values\n'+rows+'\non conflict(report_code) do update set submission_version=excluded.submission_version,payload=excluded.payload,updated_at=now();\ncommit;\n');
console.log('Generated standalone report, poster, QR and repeatable one-table database setup for '+submissionVersion);
