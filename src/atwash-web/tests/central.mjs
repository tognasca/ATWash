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
 await page.locator('.washActions button').click();
 await page.locator('.washBack').click();
 await page.locator('.washActions button').click();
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
  const board=['Comandas','Receber'].includes(label);
  assert.equal(await page.locator('.aw-orders-section').count(),Number(board));
  assert.equal(await page.locator('.aw-customer').count(),Number(!board));
  assert.equal(await page.locator('.aw-catalog,#aw-cart').count(),0);
  if(label==='Receber'){
   assert.equal(await page.locator('.aw-order-filters,.aw-order-employee').count(),0);
   await page.locator('.aw-order-actions button').first().click();
   await page.locator('.payment-panel').waitFor();
   await page.locator('.aw-payment-overlay').click({position:{x:1,y:1}});
  }
  if(label==='Consultar'){
   await page.fill(target,'ABC1D23');
   await page.getByText('Pesquisar placa',{exact:true}).click();
   await page.locator('.aw-catalog').waitFor();
   await page.locator('button.aw-service-card').first().click();
   await page.locator('.aw-mobile-cart').click();
   const response=page.waitForResponse(r=>r.url().endsWith('/api/orders')&&r.request().method()==='POST');
   await page.locator('.aw-checkout').click();
   assert.equal((await response).status(),201);
   await page.locator('.aw-cart h3').filter({hasText:'#'}).waitFor();
  }
  if(label==='Novo'){
   await page.fill('.flowPlate input','XXX1234');
   await page.locator('.flowPlate button').click();
   await page.locator('.aw-new-person').click();
   await page.locator('.aw-easy-form').waitFor();
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('PASS',label,await page.evaluate(()=>document.documentElement.scrollWidth));
  await page.locator('.deskNav button').first().click();
 }
 await page.locator('.deskNav button:visible').last().click();
 await page.locator('.central button').filter({hasText:'Administra'}).click();
 const menu=page.locator('.admin-layout > .flowMenu select');
 for(const tab of ['services','products','employees','suppliers','recipes','finance','settings']){
  await menu.selectOption(tab);
  await page.waitForSelector('.admin-content h2');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log(tab,await page.evaluate(()=>document.documentElement.scrollWidth));
 }
}finally{await browser?.close();await server.close()}
