// 減るHPの式。人も、木と岩も、建てる物も、全部これを通す。適正の表は content/damage.json。
import table from '#content/damage.json' with { type: 'json' }

const FIT: Record<string, Record<string, number>> = table.fit
// 武器の kind から、出血であとから減る割合
export const BLEED: Record<string, number> = table.bleed

// 基礎 × 適正 × 残りの掛け算 (急所、弱まり)。target = 当たった物 (flesh、wood、rock、建てた物の段階)
export const damage = ({ damage, kind }: { damage: number; kind: string }, target: string, ...more: number[]) => more.reduce((d, m) => d * m, damage * (FIT[kind]?.[target] ?? 0))
