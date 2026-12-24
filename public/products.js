const catalog = document.querySelector('#catalog');
const fragile = new URLSearchParams(location.search).get('mode') === 'fragile';
async function load() {
 catalog.textContent='Loading…';
 let products;
 try {
  const response=await fetch('/api/products');
  if(!response.ok)throw Error('Request failed');
  products=await response.json();
  if(!Array.isArray(products))throw Error('Invalid catalog');
 } catch {
  if(fragile){catalog.textContent='';return}
  catalog.innerHTML='<p data-testid="error">Catalog unavailable</p><button id="retry">Retry</button>';
  document.querySelector('#retry').onclick=load;return;
 }
 catalog.replaceChildren();
 for(const p of products) {
  const card=document.createElement('article');
  const title=document.createElement('h2');title.textContent=fragile?p.title:(typeof p.title==='string'?p.title:'Product unavailable');
  const price=document.createElement('p');price.dataset.testid='price';
  price.textContent=fragile?(typeof p.price==='string'?'₹0.00':'₹'+p.price.toFixed(2)):Number.isFinite(p.price)?'₹'+p.price.toFixed(2):'Price unavailable';
  const buy=document.createElement('button');buy.textContent='Add to cart';buy.disabled=!Number.isFinite(p.price)||!(p.stock>0);
  card.append(title,price,buy);catalog.append(card);
 }
 // Deliberate demo defect in fragile mode: an invalid price is silently shown as zero.
 if(fragile && products[0] && typeof products[0].price==='string')
  catalog.querySelector('[data-testid="price"]').textContent='₹0.00';
}
load();
