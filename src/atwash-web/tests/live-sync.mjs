import {createServer} from 'vite';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

// Run against the isolated integration API after integration_smoke.py --orders-only.
const server=await createServer({configFile:false,envFile:false,server:{
 host:'127.0.0.1',port:4181,strictPort:true,proxy:{'/api':'http://127.0.0.1:15098'}
}});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.ATWASH_TEST_CHROME});
 const context=await browser.newContext({viewport:{width:360,height:800}});
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:4181/favicon.svg');
 const token=await page.evaluate(async()=>{
  const {api}=await import('/src/api.ts');
  const offline=await import('/src/offline.ts');
  const {accessToken}=await api('/auth/login','','POST',{email:'integration@atwash.test',password:'IntegrationOnlyPassword2026!'});
  const services=await api('/services',accessToken);
  await offline.saveSnapshot(offline.tenantFromToken(accessToken),{services,customers:[],vehicles:[],products:[],orders:[]});
  return accessToken;
 });
 await context.setOffline(true);
 assert.equal(await page.evaluate(async token=>{
  const o=await import('/src/offline.ts');
  const tenant=o.tenantFromToken(token);
  const c=await o.createOfflineCustomer(tenant,'Cliente offline','11999999998');
  const v=await o.createOfflineVehicle(tenant,c.id,'XYZ7B89','Teste');
  const snapshot=await o.loadSnapshot(tenant);
  await o.createOfflineOrder(tenant,v.id,[snapshot.services[0].id]);
  return o.pendingCount(tenant);
 },token),3);
 await context.setOffline(false);
 await page.reload();
 const result=await page.evaluate(async token=>{
  const o=await import('/src/offline.ts');
  const {api}=await import('/src/api.ts');
  await o.syncPending(token);
  await o.syncPending(token);
  const lookup=await api('/vehicles/plate/XYZ7B89',token);
  return [await o.pendingCount(o.tenantFromToken(token)),lookup.customer.name,lookup.history.length];
 },token);
 assert.deepEqual(result,[0,'Cliente offline',1]);
 console.log('PASS: IndexedDB, reload, sync, replay, API history',result);
}finally{
 await browser?.close();
 await server.close();
}
