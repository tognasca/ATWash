import {preview} from 'vite';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const server=await preview({preview:{host:'127.0.0.1',port:4182,strictPort:true,proxy:{'/api':'http://127.0.0.1:15098'}}});
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.ATWASH_TEST_CHROME});
 const page=await browser.newPage({viewport:{width:360,height:800}});
 page.on('pageerror',e=>console.error(e.message));
 page.setDefaultTimeout(15000);
 await page.goto('http://127.0.0.1:4182/app');
 await page.fill('input[type=email]','integration@atwash.test');
 await page.fill('input[type=password]','IntegrationOnlyPassword2026!');
 await page.press('input[type=password]','Enter');
 await page.locator('.heroScan').waitFor();
 for(const width of [360,800,1280]){
  await page.setViewportSize({width,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('Central',width,await page.locator('.central h2').innerText());
 }
 await page.setViewportSize({width:360,height:800});
 for(const [label,target] of [['Escanear','.reader'],['Consultar','input[placeholder=ABC1D23]'],['Novo','.aw-customer'],['Comandas','.aw-orders-section'],['Receber','.aw-orders-section'],['Clientes','.aw-customer']]){
  await page.locator('.central button').filter({hasText:label}).first().click();
  await page.locator(target).first().waitFor();
  if(label==='Consultar'){
   await page.fill(target,'ABC1D23');
   await page.getByText('Pesquisar placa',{exact:true}).click();
   await page.locator('.aw-cart-customer').waitFor({state:'attached'});
  }
  console.log('PASS',label);
  await page.locator('.deskNav button').first().click();
 }
}finally{await browser?.close();await server.close()}
