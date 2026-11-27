import Dashboard from '@/components/dashboard';
export default function Page(){return <Dashboard configured={!!process.env.NEXT_PUBLIC_SUPABASE_URL&&!!process.env.SUPABASE_SERVICE_ROLE_KEY}/>;}
