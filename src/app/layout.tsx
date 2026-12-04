import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'Batanes Election Incident Monitor | NAMFREL',description:'Consolidated team reports, evidence review and the completed Batanes monitoring archive.'};
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="en"><body>{children}</body></html>;}
