export function monitorState(config:any,runs:any[],sources:any[],now=Date.now()) {
 if(now>=new Date(config.ends_at).valueOf()) return 'Ended';
 if(!config.enabled) return 'Paused';
 if(now<new Date(config.starts_at).valueOf()) return 'Waiting for start';
 if(!config.scheduled_verified_at) return 'Awaiting scheduled verification';
 const stale=!config.last_completed_at||now-new Date(config.last_completed_at).valueOf()>config.interval_minutes*60000*3;
 if(stale||runs[0]?.status==='degraded'||sources.some(s=>s.enabled&&(s.last_error||!s.last_success_at)))return 'Degraded';
 return 'Enabled';
}

export function nextCheck(config:any,now=Date.now()):{at:string|null;message:string} {
 if(now>=new Date(config.ends_at).valueOf())return {at:null,message:'None — monitoring ended'};
 if(!config.enabled)return {at:null,message:'None — monitoring paused'};
 if(now<new Date(config.starts_at).valueOf())return {at:config.starts_at,message:'Configured start time'};
 if(!config.scheduled_verified_at)return {at:null,message:'Scheduler not verified'};
 const last=config.last_started_at??config.scheduled_verified_at;
 const at=new Date(new Date(last).valueOf()+config.interval_minutes*60000).toISOString();
 return {at,message:new Date(at).valueOf()<now?'Overdue — inspect scheduler':'Expected if scheduler is healthy'};
}
