import type {SupabaseClient} from '@supabase/supabase-js';
import {checked,DatabaseError} from './db';

// Explicit sort columns are checked against the PostgreSQL schema in integration tests.
// operational_status is keyed by kind; it has no id column.
export const dashboardQueries=[
 {key:'config',table:'monitor_config',limit:1,order:'id'},
 {key:'incidents',table:'incidents',limit:2000,order:'updated_at'},
 {key:'items',table:'source_items',limit:4000,order:'last_seen_at'},
 {key:'sources',table:'sources',limit:100,order:'id'},
 {key:'runs',table:'runs',limit:30,order:'started_at'},
 {key:'checks',table:'source_checks',limit:100,order:'checked_at'},
 {key:'notifications',table:'notifications',limit:200,order:'created_at'},
 {key:'operational',table:'operational_status',limit:4,order:'kind'},
 {key:'summaries',table:'final_summaries',limit:10,order:'created_at'},
 {key:'queue',table:'collection_queue',limit:200,order:'id'},
] as const;

export async function loadDashboard(client:SupabaseClient) {
 const results=await Promise.all(dashboardQueries.map(async({key,table,limit,order})=>{
  const result=checked(await client.from(table).select('*').order(order,{ascending:false}).limit(limit),`dashboard:${table}`);
  return [key,result.data??[]] as const;
 }));
 const data=Object.fromEntries(results);
 if(!data.config?.[0])throw new DatabaseError('MONITOR_CONFIG_MISSING','dashboard:monitor_config');
 return data;
}
