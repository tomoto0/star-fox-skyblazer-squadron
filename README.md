# Skyblazer Squadron

![Skyblazer Squadron](assets/og/skyblazer_og.jpg)

Three.js で動くブラウザ向けの 3D レールシューティングです。3 機の僚機と、海上から氷原、軌道上の最終戦まで全 26 Wave、10 地域を飛びます。ボスは Wave 3、6、9、12、14、16、18、21、26 に登場します。

## ローカルで遊ぶ

Node.js 20.19 以上と npm を用意し、プロジェクトのルートで実行します。

```sh
npm ci
npm start
```

[http://127.0.0.1:8747](http://127.0.0.1:8747) を WebGL 2 対応ブラウザで開きます。タイトルから通常のプレイを始めるだけなら、データベースも決済キーも不要です。ポートは `PORT` で変更できます。

起動時にサーバーが esbuild でゲームを組み立て、配信用に圧縮します。**JavaScript やメッシュを変更したらサーバーを再起動**して、ブラウザを再読み込みしてください。HTML を直接開くと API を利用できません。

## 操作と進行

| 操作 | キーボード・マウス |
| --- | --- |
| 飛行 | 矢印キー、WASD、マウス移動 |
| レーザー | Space または左クリック。F で自動射撃を切り替え |
| ロックオンミサイル | C または右ボタンを押し続け、照準を合わせて離す |
| ボム | B で発射、もう一度押して起爆 |
| バレルロール | Q / E、または左右の矢印キーか A / D を素早く 2 回 |
| 加速・減速 | ⌘ Command で Boost、⌥ Option で Brake。共通ゲージが空になったら両方を離す |
| 一時停止・消音 | P または Esc で一時停止、M で消音 |

タッチ端末では画面上のスティックとボタンを使います。ゲームパッドにも対応しています。タイトルで O を押すと **Flight Options** が開きます。動作が重い場合は **Performance HUD** で FPS を確認し、**Graphics Quality** を調整してください。

Wave 5、10、15、20、25 のクリア後に中断すると、次回は **Continue** で次の Wave から再開できます。撃墜されるか新規に開始すると中断データは失われ、Wave 1 からの再出撃になります。レーザー強化は Wave ごとにリセットされます。

地上砲のオレンジ色の予告線が横に開いたら、上昇か下降で回避します。敵機のピンク色の予告線は縦に着弾するので、左右に抜けましょう。どちらも予告開始時の位置を狙います。建物や岩を翼端だけがかすめたときは、火花と音で接触を知らせます。機体中央の衝突とトンネル内の接触にはダメージがあります。

## Full game access

Waves 1–12 are free. After the Wave 12 boss, the game saves your progress before the next upgrade. Sign in or create an account to unlock Waves 13–26 with a one-time purchase. Sign in with the same account on another device to restore access. A defeat resets your run, but you keep your purchase.

See [Full game access and deployment](PAYMENTS.md) for pricing, Stripe Checkout, verified webhooks, database setup and launch checks.

## 変更する場所

| 目的 | 入口 |
| --- | --- |
| ゲームループ、状態遷移、当たり判定 | [main.js](src/main.js)、[game.js](src/game/game.js) |
| 出現時刻、ボス、僚機の行動 | [waves.js](src/game/waves.js)、[entities](src/entities/) |
| 地形、通過可能な空間、トンネルの描画 | [course.mjs](src/world/course.mjs)、[courseMesh.mjs](src/world/courseMesh.mjs)、[terrain.js](src/world/terrain.js) |
| 機体・兵器の組み立て、材質 | [refit](src/refit/)、[shipFactory.js](src/entities/shipFactory.js) |
| 効果音、無線 | [audio.js](src/core/audio.js)、[radio.mjs](src/core/radio.mjs) |
| 配信、アカウント、セーブ | [server.mjs](server.mjs)、[server](server/) |

自機の基準位置は `z = -20` です。前方は負の Z、地形は正の Z へスクロールします。装飾を追加するときは飛行経路と衝突形状を別々に確認してください。特にトンネル入口では、開口部を外接ボックスで塞がないようにします。

[配信設定](server/bundles.mjs) は `fullGame:` ブロックを無料版から、`serverOnly:` ブロックを両方のブラウザ版から除外します。新しい有料 Wave を追加するときは、関連素材のサーバー側のアクセス制御も確認してください。

## 制作と検証

- [tools](tools/) の Blender 用 Python と `.blend` が立体モデルの制作データです。[meshbench.py](tools/meshbench.py) を使うスクリプトは、シーンを保存し直してから `src/refit/*Data.mjs` を生成します。[機体・基地・トンネルの部品集](tools/precision.blend) を再生成する場合は、手作業の変更を退避してから `blender -b -t 2 --python-exit-code 1 -P tools/precision.py` を実行します。生成ファイルを直接編集せず、元のスクリプト、シーン、生成結果を一緒に管理します。
- [吸気口・回転翼・アンテナ](tools/turbine.blend) の再生成には `blender -b -t 2 --python-exit-code 1 -P tools/turbine.py` を使います。設備の動きは [alloy.mjs](src/refit/alloy.mjs)、白波や噴流などの自然表現は [flow.mjs](src/world/flow.mjs) でゲーム内時間に同期します。
- 収録音声を入れ替えたときは ffmpeg を用意し、`python3 tools/voice_levels.py` で音量データを再生成します。
- `npm test` で通常の回帰テストを実行します。決済と保存の結合テストには **テスト専用** MySQL を使います。`SKY_TEST_DATABASE_URL` をその接続先に設定し、`npm run test:payments` を実行してください。Stripe への通信は模擬されます。
- ブラウザで出撃してから開発者コンソールで次のコードを実行すると、1 秒ずつ進めて描画を確認できます。通常のループに戻るにはページを再読み込みします。

```js
window.__stopLoop()
const game = window.__game
function advance() {
  for (let i = 0; i < 60; i++) game.update(1 / 60)
  game.render()
}
advance()
```

## 公開前に

[環境変数の一覧](.env.example) を参照し、ホストのサーバー環境に値を設定します。`.env.example` は自動で読み込まれません。公開先の HTTPS オリジンを `PUBLIC_ORIGIN` に設定し、`DATABASE_URL` を確認して `npm run db:migrate` を実行します。Stripe の秘密鍵と署名用シークレットはサーバーだけに設定します。Manus Storage を使う場合は `MANUS_API_URL` と `MANUS_API_KEY` を追加します。エンディング動画は `/api/media` が HTTP Range に対応し、同梱版も利用できます。

## 資料

- [コース設計図](assets/concept/stage_landscape_blueprint_v52.png) ・ [景観の指針](assets/concept/environment_art_direction_v49.png) ・ [防空基地のデザイン](assets/concept/aa_interceptor_bases_v53.png)
- [過去の検証記録と調整メモ](docs/history/) は当時の仕様を記録しています。古いファイルパスはプロジェクトルートが基準です。
- [素材の出典](ASSET_SOURCES_V26.md) ・ [第三者素材とライセンス](THIRD_PARTY_ASSETS.md) ・ [素材パック](assets/CREDITS_ASSETPACK.txt) ・ [テクスチャ](assets/textures/CREDITS.txt)
