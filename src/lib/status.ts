export function monitorState(config:any,runs:any[],sources:any[],now=Date.now()) {
 if(now>=new Date(config.ends_at).valueOf()) return 'Ended';
 if(!config.enabled) return 'Paused';
 if(now<new Date(config.starts_at).valueOf()) return 'Waiting for start';
 if(!config.scheduled_verified_at) return 'Awaiting scheduled verification';
 const stale=!config.last_completed_at||now-new Date(config.last_completed_at).valueOf()>config.interval_minutes*60000*3||nextCheck(config,now,runs).message.startsWith('Overdue');
 if(stale||runs[0]?.status==='degraded'||sources.some(s=>s.enabled&&(s.last_error||!s.last_success_at)))return 'Degraded';
 return 'Enabled';
}

export function nextCheck(config:any,now=Date.now(),runs:any[]=[]):{at:string|null;message:string} {
 if(now>=new Date(config.ends_at).valueOf())return {at:null,message:'None — monitoring ended'};
 if(!config.enabled)return {at:null,message:'None — monitoring paused'};
 if(now<new Date(config.starts_at).valueOf())return {at:config.starts_at,message:'Configured start time'};
 if(!config.scheduled_verified_at)return {at:null,message:'Scheduler not verified'};
 // Manual checks never move the scheduled cadence. Older databases use real run
 // history until migration 003 supplies the separate scheduled-start timestamp.
 const last=config.last_scheduled_started_at??runs.find(r=>r.trigger_kind==='scheduled')?.started_at??config.scheduled_verified_at;
 const interval=config.interval_minutes*60000;
 const due=(Math.floor(new Date(last).valueOf()/interval)+1)*interval;
 const at=new Date(due).toISOString();
 if(config.lock_until&&new Date(config.lock_until).valueOf()>now)return {at,message:'Check in progress'};
 // Allow dispatch, startup and dashboard refresh latency before warning. The due
 // timestamp stays fixed so a missed check cannot turn into a moving countdown.
 return {at,message:now>due+90000?'Overdue — inspect scheduler':now>=due?'Awaiting scheduled check':'Expected if scheduler is healthy'};
}
