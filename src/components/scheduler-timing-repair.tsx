'use client';
import {useState} from 'react';

export default function SchedulerTimingRepair({applied}:{applied:boolean}){
 const [sql,setSql]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 if(applied)return null;
 return <section className="panel"><h2>Scheduler timing update required</h2><p>The current database can skip five-minute checks when requests arrive slightly earlier than the previous one. Apply this one-time repair in your monitor project&apos;s Supabase SQL editor. It preserves the monitoring window, existing Cron job and saved reports.</p><button disabled={busy} onClick={async()=>{setBusy(true);try{const response=await fetch('/scheduler-timing-fix.sql',{cache:'no-store'});if(!response.ok)throw new Error();const text=await response.text();setSql(text);try{await navigator.clipboard.writeText(text);setMessage('Repair SQL copied. Paste it into Supabase SQL Editor and click Run, then refresh this dashboard.');}catch{setMessage('Select and copy the SQL shown below. Run it in Supabase SQL Editor, then refresh this dashboard.');}}catch{setMessage('Could not load the repair SQL. Open supabase/migrations/003_scheduler_slots.sql from the project repository.');}finally{setBusy(false);}}}>{busy?'Loading repair…':'Copy timing repair SQL'}</button>{message&&<p role="status">{message}</p>}{sql&&<details open><summary>Database timing repair SQL</summary><pre className="scheduler-sql">{sql}</pre></details>}</section>;
}
