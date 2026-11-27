export function monitorState(config:any,runs:any[],sources:any[],now=Date.now()) {
 if(now>=new Date(config.ends_at).valueOf()) return 'Ended';
 if(!config.enabled) return 'Paused';
 if(now<new Date(config.starts_at).valueOf()) return 'Waiting for start';
 if(!config.scheduled_verified_at) return 'Awaiting scheduled verification';
 const stale=!config.last_completed_at||now-new Date(config.last_completed_at).valueOf()>config.interval_minutes*60000*3;
 if(stale||runs[0]?.status==='degraded'||sources.some(s=>s.enabled&&(s.last_error||!s.last_success_at)))return 'Degraded';
 return 'Enabled';
}
