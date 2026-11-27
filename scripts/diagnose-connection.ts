import {db} from '../src/lib/db';
import {dashboardQueries} from '../src/lib/dashboard-data';

// Read-only diagnostics. Never print keys, request headers or database contents.
const client=db();
for(const {table,order} of dashboardQueries) {
 const result=await client.from(table).select('*').order(order,{ascending:false}).limit(1);
 const secrets=[process.env.SUPABASE_SERVICE_ROLE_KEY,process.env.MONITOR_SECRET].filter(Boolean) as string[];
 let message=result.error?.message??null;
 if(message)for(const secret of secrets)message=message.replaceAll(secret,'[redacted]');
 console.log(JSON.stringify({table,order,status:result.status,code:result.error?.code??null,message,hasRows:!!result.data?.length}));
 if(result.status===401||result.status===403||result.status===0) break;
}
