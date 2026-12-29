# NewKinoWorld

PCとスマホのブラウザで動くサバイバルFPS。返事は日本語で短く。**毎回読むのはこのファイルだけ。**

## いま (毎回直す)

- 段階: 2
- 次: 段階2の仕上げ。**施設は勝手に置かない**
- 言われるまで作らない: 人の体、持つ手、足音、銃声
- 待ち: 脂のモデル、PC計測
- 遊ぶ所 (自動更新): https://saikinobot72.github.io/NewKinoWorld/

## どこを読むか (要る節だけ)

| 知りたいこと | 読み方 |
|---|---|
| 今の段階ですること | `sed -n '/^### 段階2/,/^### 段階3/p' docs/3_ROADMAP.md` |
| 技術の決定 | `grep -n '^##' docs/2_DECISIONS.md` で節を選ぶ。マスと建築は2.7 |
| 遊びの決まりと数字 | `grep -n '^##' docs/1_PLAN.md` で節を選ぶ |
| 画面と操作 | `docs/4_UI.md` |
| モデルの名前と大きさ | `grep -h 名前 ../modelsouko/projects/*/MODELS.md`。ほかの文書は開かない |

## 置き場 (増やしたら1行足す)

| 場所 | 中身 |
|---|---|
| `docs/` | 企画書4つ。**新しい文書は作らない** |
| `packages/` | 本番。`shared` = 決まりと通信、`server`、`client` (保存は `keep.ts`) |
| `content/` | 遊びの表。`models` モデル、`island` 島と置く物、`body`、`weapons`、`tools`、`items` 物、`recipes` 作り方、`stations` 施設、`loot` 漁る物、`gather` 採れる物、`damage` 適正 |
| `assets/` | 変換ずみのモデルと島 |
| `lab/` | 段階0。PCを測り終えたら消す |
| `tools/` | `save.mjs` = 検査、コミット、push。`npm run browser` = ブラウザで試す。`models.mjs` = 変換 (`npm run models`)、`island.mjs` = 島 (`npm run island`) |

## 決まり

- 1回の作業は1項目。終わったら「いま」を**書き換え**、`save.mjs` で保存する:
  `node tools/save.mjs <<'E'` に続けてコミットの文、最後に `E`
- 1項目が終わるか話題が変わったら、保存して「ここで `/clear` できます」と伝える。
- 記録は書かず、古い行を直す。
- 終わった段階は `3_ROADMAP.md` で「✅ と1行」に縮める。
- `save.mjs` の上限に当たったら、**上限を上げずに**縮めるか分ける。
- 1ファイル1役。先頭に役目を1行。使い捨ては scratchpad。
- 画面: 白い線だけ、説明は出さない。物は全部50cmのマスにそろえる。PCとスマホの両方で動いて「できた」。
- **新しいモデルを使う前に、伝えて返事を待つ。** 今ある物と比べて案も。**使用感と品物は削らない**。角は変換が取る。銃と道具は聞いてから。
- 公開なので合言葉と鍵を入れない。
