import http from './http.js';

// garden = { level, water: { amount, capacity }, size, zones, plants, seeds }
export const getGarden = () => http.get('/garden').then((r) => r.data.garden);
export const plantSeed = (data) => http.post('/garden/plants', data).then((r) => r.data);
export const removePlant = (id) => http.delete(`/garden/plants/${id}`).then((r) => r.data.garden);
// Tưới một cây (plantId) hoặc mọi cây cần nước (bỏ trống); trả về { result, garden }
export const waterPlants = (plantId = null) => http.post('/garden/water', plantId ? { plantId } : {}).then((r) => r.data);
// Thu hoạch cây đã ra hoa; trả về { reward, coins, garden }
export const harvestPlant = (id) => http.post(`/garden/plants/${id}/harvest`).then((r) => r.data);
// Thu hoạch mọi cây ra hoa: { count, coins, reward, garden }
export const harvestAll = () => http.post('/garden/harvest').then((r) => r.data);
// Gieo hàng loạt: { itemId, slots: [{ zone, x, y }] } -> { planted, skipped, limited, garden }
export const plantMany = (data) => http.post('/garden/plants/batch', data).then((r) => r.data);
// Dời cây sang ô khác -> garden
export const movePlant = (id, slot) => http.put(`/garden/plants/${id}/move`, slot).then((r) => r.data.garden);

// Công trình trang trí (garden_decor): đặt từ kho { itemId, zone, x, y } -> { name, garden }
export const placeDecor = (data) => http.post('/garden/decors', data).then((r) => r.data);
// Dời công trình sang chỗ khác { zone, x, y } -> garden
export const moveDecor = (id, slot) => http.put(`/garden/decors/${id}/move`, slot).then((r) => r.data.garden);
// Cất công trình về kho -> { name, garden }
export const removeDecor = (id) => http.delete(`/garden/decors/${id}`).then((r) => r.data);
// Đổi phong cảnh đã sở hữu -> garden
export const setTheme = (theme) => http.put('/garden/theme', { theme }).then((r) => r.data.garden);
