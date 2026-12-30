import http from './http.js';

// Chợ nông sản: market = { produce: [{ ...vật phẩm, quantity, sellPrice }] }
export const getMarket = () => http.get('/market').then((r) => r.data.market);
// Bán nông sản -> { coins, name, quantity, reward, market, user }
export const sellProduce = (itemId, quantity) => http.post('/market/sell', { itemId, quantity }).then((r) => r.data);
