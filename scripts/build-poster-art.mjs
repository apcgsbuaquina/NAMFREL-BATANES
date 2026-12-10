import {readFile,writeFile} from 'node:fs/promises';
import QRCode from 'qrcode';
// The bitmap artwork was edited with image_gen. The QR is a functional, native
// SVG element placed in its intentionally blank footer, not a generated pattern.
const art=await readFile('public/submission/poster-v2.png');
const qr=await QRCode.toString('https://namfrel-batanes.vercel.app/dashboard',{type:'svg',margin:4,errorCorrectionLevel:'M'});
await writeFile('public/submission/poster-v2.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536"><title>Batanes Election: What We Monitored</title><image width="1024" height="1536" href="data:image/png;base64,${art.toString('base64')}"/><image x="32" y="1404" width="132" height="132" href="data:image/svg+xml;base64,${Buffer.from(qr).toString('base64')}"/></svg>`);
console.log('Built self-contained illustrated poster with a machine-generated dashboard QR.');
