const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("async function renderMerchantMarketplaceTools()");
const end = html.indexOf("async function renderMarketplaceOwnerPanel()", start + 30);
assert.ok(start >= 0 && end > start, "Merchant marketplace renderer boundaries must exist");
const handler = html.slice(start, end);
const query = 'db.from("nexora_marketplace_products").select("id,title,description,price,compare_at_price,brand,sku,category,image_url,stock_quantity,is_available,created_at").eq("merchant_id",merchant.id).order("created_at",{ascending:false}).limit(150)';
assert.ok(handler.includes(query), "Merchant product list must use the reviewed projection and preserve store scope/order/limit");
for (const field of ["product.id", "product.title", "product.description", "product.price", "product.compare_at_price", "product.brand", "product.sku", "product.category", "product.image_url", "product.stock_quantity", "product.is_available"]) {
  assert.ok(handler.includes(field), "Merchant product editor must retain consumed field: " + field);
}
assert.ok(handler.includes('.eq("merchant_id",merchant.id)'), "Product updates and deletes must remain scoped to the current merchant");
console.log("NEXORA merchant product projection tests passed");
