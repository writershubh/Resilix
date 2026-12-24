const {test, expect}=require('@playwright/test');
test("Catalog handles price is null", async ({page})=>{
 await page.route('**/api/products',async route=>{
  const f={"id":"price-null","label":"price is null","family":"Data","field":"price","kind":"null"};
  if(f.kind==='abort')return route.abort('failed');
  if(f.kind==='http')return route.fulfill({status:500,body:'Unavailable'});
  const response=await route.fetch(); const data=await response.json();
  if(f.kind==='delay')await new Promise(r=>setTimeout(r,3000));
  if(f.kind==='null')data[0][f.field]=null;
  if(f.kind==='omit')delete data[0][f.field];
  if(f.kind==='type')data[0][f.field]='invalid';
  if(f.kind==='empty')data[0][f.field]=[];
  await route.fulfill({response,json:data});
 });
 await page.goto('/products?mode=robust');
 await expect(page.locator('#catalog article').first()).toBeVisible();
await expect(page.getByText('Price unavailable')).toBeVisible(); await expect(page.getByRole('button',{name:'Add to cart'}).first()).toBeDisabled();
});
