import http from './http.js';

// Trả về { categories, items (kèm owned), limits }
export const listShopItems = () => http.get('/shop/items').then((r) => r.data);
// Trả về { purchaseId, owned, total, user }
export const buyItem = (itemId, quantity = 1) => http.post('/shop/purchases', { itemId, quantity }).then((r) => r.data); 
export const getInventory = (category) =>
  http.get('/users/me/inventory', { params: category ? { category } : {} }).then((r) => r.data.items);
