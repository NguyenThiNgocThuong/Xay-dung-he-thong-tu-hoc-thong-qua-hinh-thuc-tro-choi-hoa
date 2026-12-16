import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SPACING } from './layout.js';

// Ô đất bo góc mềm, một geometry dùng chung cho mọi ô của khu chính và khu mở rộng (mặt trên ở y = 0.04)
export const TILE_GEO = new RoundedBoxGeometry(SPACING - 0.08, 0.08, SPACING - 0.08, 2, 0.035);
