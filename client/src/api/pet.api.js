import http from './http.js';

export const getPet = () => http.get('/pet').then((r) => r.data.pet);
// data = { name?, species? }
export const updatePet = (data) => http.patch('/pet', data).then((r) => r.data.pet);
// petId: bé trong bộ sưu tập (bỏ trống là bé đang mang theo). Trả về { gained, item, petId, petName, carried, pet }
export const feedPet = (itemId, petId = null) => http.post('/pet/feed', { itemId, petId }).then((r) => r.data);
// itemId = null để tháo phụ kiện
// Đeo thêm (wear = true, trả { pet, replaced: tên các món cùng chỗ bị thay ra}) hoặc tháo một món (wear = false); itemId null: tháo hết
export const equipAccessory = (itemId, wear = true) => http.post('/pet/equip', { itemId, wear }).then((r) => r.data);
// Trả về { reward, label, pet, user }
export const claimMilestone = (level) => http.post(`/pet/milestones/${level}/claim`).then((r) => r.data);
// Đặt chậu hoa itemId vào chỗ `spot` trên sân (null = cất chậu). Trả về { replaced, pet } (pet.decor = chậu đang đặt)
export const setDecor = (spot, itemId) => http.put(`/pet/decor/${spot}`, { itemId }).then((r) => r.data);
// Đổi phong cảnh sân đã sở hữu (mua ở cửa hàng) -> { pet }
export const setYardTheme = (theme) => http.put('/pet/theme', { theme }).then((r) => r.data);
// Đổi mẫu nhà / giếng / đài nước đã sở hữu: slot = house | well | fountain -> { pet }
export const setLandmark = (slot, variant) => http.put(`/pet/landmark/${slot}`, { variant }).then((r) => r.data);
