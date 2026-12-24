// Separate consumer process. Only read the verified loopback endpoint.
const http = require("node:http");
function inventory(base) {
  return http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.url === "/inventory") {
      try {
        const r = await fetch(base + "/api/products", {
          signal: AbortSignal.timeout(3000),
          redirect: "error",
        });
        if (!r.ok) throw Error();
        const products = await r.json();
        res.setHeader("Content-Type", "application/json");
        return res.end(
          JSON.stringify(
            products.map((p) => ({
              label: p.title,
              units: p.stock,
              value: (p.stock * p.price).toFixed(2),
              score: p.rating.average,
            })),
          ),
        );
      } catch {
        res.writeHead(503);
        return res.end();
      }
    }
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    res.end(`<!doctype html><html lang="en"><title>Stockroom</title><style>body{margin:6vw auto;max-width:800px;padding:12px;font:16px system-ui;color:#10373b}table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:12px;border-bottom:1px solid #bad6d2}th{background:#e0f4ef}</style>
 <main><h1>Stockroom</h1><p role="status">Checking inventory…</p><table><thead><tr><th>Item</th><th>Units</th><th>Value (INR)</th><th>Rating</th></tr></thead><tbody></tbody></table></main>
 <script>async function update(){
 const body=document.querySelector("tbody"),status=document.querySelector("p");
 try{const r=await fetch("/inventory");if(!r.ok)throw Error();
 const items=await r.json();body.replaceChildren();
 for(const item of items){const row=body.insertRow();for(const key of ["label","units","value","score"])row.insertCell().textContent=item[key]}
 status.textContent="Verified catalog";
 }catch{body.replaceChildren();status.textContent="Inventory paused"}
 finally{setTimeout(update,1500)}
 }update()</script></html>`);
  });
}
if (require.main === module)
  inventory("http://127.0.0.1:3000").listen(3101, "127.0.0.1", () =>
    console.log("Stockroom http://127.0.0.1:3101"),
  );
module.exports = { inventory };
