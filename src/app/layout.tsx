import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'Batanes Election Incident Monitor | NAMFREL',description:'Private incident intake, evidence review and operational monitoring for Batanes.'};
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="en"><body>{children}</body></html>;}
