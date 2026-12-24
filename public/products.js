const catalog = document.querySelector("#catalog");
const fragile = new URLSearchParams(location.search).get("mode") === "fragile";
async function load() {
  catalog.textContent = "Loading…";
  let products;
  try {
    const response = await fetch("/api/products");
    if (!response.ok) throw Error("Request failed");
    products = await response.json();
    if (!Array.isArray(products)) throw Error("Invalid catalog");
  } catch {
    if (fragile) {
      catalog.textContent = "";
      return;
    }
    catalog.innerHTML =
      '<p data-testid="error">Catalog unavailable</p><button id="retry">Retry</button>';
    document.querySelector("#retry").onclick = load;
    return;
  }
  catalog.replaceChildren();
  renderCart(products);
  for (const p of products) {
    const card = document.createElement("article");
    const title = document.createElement("h2");
    title.textContent = fragile
      ? p.title
      : typeof p.title === "string"
        ? p.title
        : "Product unavailable";
    const price = document.createElement("p");
    price.dataset.testid = "price";
    price.textContent = fragile
      ? typeof p.price === "string"
        ? "₹0.00"
        : "₹" + p.price.toFixed(2)
      : Number.isFinite(p.price)
        ? "₹" + p.price.toFixed(2)
        : "Price unavailable";
    const buy = document.createElement("button");
    buy.textContent = "Add to cart";
    buy.disabled = !Number.isFinite(p.price) || !(p.stock > 0);
    const info = document.createElement("p");
    info.textContent =
      (p.images?.length ? "Image available" : "Image unavailable") +
      " · " +
      (Number.isFinite(p.rating?.average)
        ? p.rating.average + " stars"
        : "Rating unavailable");
    if (!Number.isInteger(p.id)) buy.disabled = true;
    buy.onclick = () => change(p, 1, true);
    card.append(title, price, info, buy);
    catalog.append(card);
  }
}
const cart = document.querySelector("#cart");
const basket = document.querySelector("#basket");
let quantities = {};
try {
  quantities =
    JSON.parse(sessionStorage.getItem("demo-quantities") || "{}") || {};
} catch {}
let inventory = [];
function openCart(open) {
  basket.hidden = !open;
  cart.setAttribute("aria-expanded", String(open));
}
cart.onclick = () => openCart(basket.hidden);
function change(product, delta, added = false) {
  const qty = Math.max(
    0,
    Math.min(product.stock, (quantities[product.id] || 0) + delta),
  );
  quantities[product.id] = qty;
  try {
    sessionStorage.setItem("demo-quantities", JSON.stringify(quantities));
  } catch {}
  renderCart(inventory);
  openCart(true);
  document.querySelector("#notice").textContent = added
    ? product.title + " · " + qty + " in cart"
    : "Cart updated";
}
function renderCart(products) {
  inventory = products;
  const items = document.querySelector("#items");
  items.replaceChildren();
  let count = 0,
    total = 0;
  for (const p of products) {
    const qty = quantities[p.id];
    if (!Number.isInteger(qty) || qty <= 0 || !Number.isFinite(p.price))
      continue;
    count += qty;
    total += p.price * qty;
    const row = document.createElement("div");
    row.className = "line";
    for (const text of [
      p.title,
      "−",
      qty,
      "+",
      "₹" + (qty * p.price).toFixed(2),
    ]) {
      const isButton = text === "−" || text === "+";
      const el = document.createElement(isButton ? "button" : "span");
      el.textContent = text;
      if (isButton) {
        el.setAttribute(
          "aria-label",
          (text === "+" ? "Increase " : "Decrease ") + p.title,
        );
        el.disabled = text === "+" && qty >= p.stock;
        el.onclick = () => change(p, text === "+" ? 1 : -1);
      }
      row.append(el);
    }
    items.append(row);
  }
  cart.textContent = "Cart (" + count + ")";
  document.querySelector("#total").textContent = count
    ? "Total ₹" + total.toFixed(2)
    : "Your cart is empty";
}
load();
