const query = new URLSearchParams(location.search);
const fragile = query.get("mode") === "fragile";
const journey = query.get("journey");
const out = document.querySelector("output");
const section = document.querySelector("section");
document.querySelector("h1").textContent = journey;
function done(message) {
  out.textContent = message;
  out.dataset.ready = "yes";
}
if (journey === "cart") {
  fetch("/api/cart")
    .then((r) => r.json())
    .then((cart) => {
      section.textContent = "Wireless Headphones × 2 · ₹1,499 each";
      const total = fragile
        ? cart.total
        : cart.items.reduce((sum, i) => sum + i.price * i.qty, 0);
      done("Total ₹" + total);
    });
}
if (journey === "checkout") {
  section.innerHTML = "<button>Place order</button>";
  out.textContent = "Ready to pay";
  const button = section.firstElementChild;
  button.onclick = async () => {
    if (!fragile) button.disabled = true;
    const response = await fetch("/api/checkout", { method: "POST" });
    done(response.ok || fragile ? "Order confirmed" : "Order failed · Retry");
    if (!response.ok) button.disabled = false;
  };
}
if (journey === "search") {
  section.innerHTML = '<input aria-label="Search">';
  const input = section.firstElementChild;
  let latest = 0,
    completed = 0;
  input.oninput = async () => {
    const sequence = ++latest;
    const result = await fetch(
      "/api/search?q=" + encodeURIComponent(input.value),
    ).then((r) => r.json());
    if (fragile || sequence === latest) out.textContent = result.name;
    if (++completed === 2) out.dataset.ready = "yes";
  };
}
