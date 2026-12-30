// 端末に残す小さい物。残せない所でも遊べる。
export const load = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null } }
export const store = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 開いている間だけ */ } }
