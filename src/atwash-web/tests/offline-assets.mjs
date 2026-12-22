import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';

const server=await preview({preview:{host:'127.0.0.1',port:4178,strictPort:true}});
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.ATWASH_TEST_CHROME});
 const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:4178/app');
 await page.waitForFunction(()=>navigator.serviceWorker?.controller!=null,null,{timeout:15000}).catch(async()=>{
  await page.reload();
  await page.waitForFunction(()=>navigator.serviceWorker?.controller!=null);
 });
 await context.setOffline(true);
 await page.reload();
 await page.locator('.washActions button').click();
 await page.locator('input[type=email]').waitFor({timeout:8000});
 for(const width of [360,800]){
  await page.setViewportSize({width,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('Login offline',width);
 }
 for(const file of ['worker.min.js','eng.traineddata.gz','tesseract-core-lstm.wasm.js']){
  const size=await page.evaluate(async name=>{
   const response=await fetch('/ocr/'+name);
   return response.ok?(await response.arrayBuffer()).byteLength:0;
  },file);
  assert.ok(size>10000);
  console.log(file,size);
 }
}finally{
 await browser?.close();
 await server.close();
}
