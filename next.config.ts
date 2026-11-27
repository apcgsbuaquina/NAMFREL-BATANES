import type { NextConfig } from 'next';
// The disposable OCR worker loads its own dependencies outside Next's JS bundle.
const pdfFiles=['./scripts/workers/pagasa-pdf.cjs','./node_modules/{unpdf,tesseract.js,tesseract.js-core,bmp-js,is-url,regenerator-runtime,wasm-feature-detect}/**/*','./node_modules/@tesseract.js-data/eng/**/*','./node_modules/@napi-rs/canvas*/**/*'];
const config: NextConfig = { poweredByHeader: false, serverExternalPackages:['unpdf','tesseract.js','@napi-rs/canvas','@tesseract.js-data/eng'],outputFileTracingIncludes:{'/api/monitor':pdfFiles,'/api/actions':pdfFiles},async headers() { return [{ source: '/(.*)', headers: [{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'},{key:'X-Frame-Options',value:'DENY'},{key:'Cache-Control',value:'no-store'}] }]; } };
export default config;
