// 頭と服の見た目。着るマスが空なら、始めに選んだ、ぼろぼろの格好が見える。
import { WORN, type Slot } from './items.ts'

export interface Outfit { hat: number; wear: number }
// 始めに選べる格好。モデルの部品の名前 (Hat_○○ と Wear_○○)。同じ番号が1組
export const HATS = ['Bandana', 'Bucket', 'Straw', 'Cap', 'Knit', 'Hardhat', 'Backcap', 'Turban', 'Hood', 'Deckcap', 'Surgeon', 'Pompom', 'Moto', 'Patrol', 'Fedora', 'Neckflap']
export const WEARS = ['Castaway', 'Fisher', 'Farmer', 'Courier', 'Logger', 'Builder', 'Mechanic', 'Nomad', 'Hoodie', 'Sailor', 'Medic', 'Climber', 'Rider', 'Soldier', 'Clerk', 'Scout']
export const LOOKS = 16      // 格好の数。通信では4ビット

// ほかの人から見える物の番号。LOOKS より下は始めの格好、上は着ている物 (LOOKS + 物の番号)
export function seen({ hat, wear }: Outfit, bag: Slot[]): Outfit {
  const [head, body] = bag.slice(-WORN.length)
  return { hat: head ? LOOKS + head.item : hat, wear: body ? LOOKS + body.item : wear }
}
