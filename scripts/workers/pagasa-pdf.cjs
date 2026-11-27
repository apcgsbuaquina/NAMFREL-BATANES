// Runs in a disposable Node worker: PDF parsing and OCR cannot block the collector.
const {parentPort,workerData}=require('node:worker_threads');
const {createWorker,OEM,PSM}=require('tesseract.js');
const eng=require('@tesseract.js-data/eng');
(async()=>{
 let ocr,stage='load PDF library';
 try {
  if(typeof workerData?.pdfBase64!=='string'||workerData.pdfBase64.length>2700000)throw new Error('Invalid bulletin worker payload');
  const bytes=new Uint8Array(Buffer.from(workerData.pdfBase64,'base64'));
  if(!bytes.length||Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-')throw new Error('Invalid bulletin worker payload');
  const {getDocumentProxy,extractText,renderPageAsImage}=await import('unpdf');
  stage='parse PDF';
  const pdf=await getDocumentProxy(bytes,{maxImageSize:8000000,isEvalSupported:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false});
  if(pdf.numPages!==1)throw new Error('Weekly bulletin page count changed; manual review required');
  stage='extract PDF text';const extracted=await extractText(pdf,{mergePages:true});
  let text=extracted.text,method='PDF text',confidence=null;
  if(text.trim().length<100){
   const page=await pdf.getPage(1),viewport=page.getViewport({scale:1});
   if(viewport.height/viewport.width>2||viewport.height/viewport.width<0.5)throw new Error('Unexpected bulletin page dimensions');
   stage='render PDF';const image=await renderPageAsImage(pdf,1,{canvasImport:()=>import('@napi-rs/canvas'),width:1400});
   // Bundled English model: no runtime model download, external AI or filesystem cache.
   stage='initialize OCR';ocr=await createWorker('eng',OEM.LSTM_ONLY,{langPath:eng.langPath,gzip:true,cacheMethod:'none',errorHandler:()=>{}});
   await ocr.setParameters({tessedit_pageseg_mode:PSM.AUTO,user_defined_dpi:'240'});
   stage='recognize text';const {data}=await ocr.recognize(Buffer.from(image));
   text=data.text;confidence=data.confidence;method='PDF OCR';
   if(confidence<80)throw new Error('Bulletin OCR quality too low; manual review required');
  }
  if(text.length>18000)throw new Error('Unexpected bulletin text length');
  parentPort.postMessage({text,method,confidence});
 }catch(e){
  const known=['Weekly bulletin page count changed; manual review required','Unexpected bulletin page dimensions','Bulletin OCR quality too low; manual review required','Unexpected bulletin text length'];
  // Inputs are only public bulletin bytes; truncate errors and never include document text.
  const message=String(e.message).replace(/[\r\n\t]/g,' ').slice(0,140);
  parentPort.postMessage({error:known.includes(message)?message:`PDF reader failed to ${stage}: ${message}`.slice(0,200)});
 }
 finally{if(ocr)await ocr.terminate();}
})();
