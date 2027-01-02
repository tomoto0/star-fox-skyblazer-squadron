# Skyblazer Squadron

![Skyblazer Squadron](assets/og/skyblazer_og.jpg)

Three.js で動く 3D シューティング。キャンペーンと、自由飛行でライバル機を追う Air Duel を収録しています。キャンペーンでは VEGA、NOVA、KIT と一緒に、10 地域にまたがる全 26 Wave を飛びます。ボス戦は Wave 3、6、9、12、14、16、18、21、26 です。

## 遊ぶ

[ChatGPT Sites でプレイ](https://skyblazer-squadron.tomoto-7691.chatgpt.site/) · [オープニング映像](assets/video/squadron-flight.mp4) · [PV 用画像と Google Flow 素材](assets/promo/)

ゲームを開くと、全 26 Wave と Air Duel の 4 戦場を収録した 2 分間の PV **Homeward Flight** が始まります。音声が制限された場合は **Turn Sound On**、すぐに遊ぶ場合は映像下の **Skip** を選びます。再生終了後は **Select Sortie** から出撃できます。

| 配信先 | プレイ範囲 | 中断データ |
| --- | --- | --- |
| ChatGPT Sites | 26 Wave を購入手続きなしでプレイ可能 | ブラウザ内 |
| Node.js / Manus | Waves 1–12 are free. A one-time purchase unlocks Waves 13–26. | ゲストはブラウザ内。サインイン時はアカウントに保存 |

iPhone では Safari で開き、共有メニューから「ホーム画面に追加」を選びます。[Apple の操作案内](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios) も参照できます。

### ボスの必殺技

ボスは一斉射撃に続いて固有のビームを放ち、放熱後にプラズマ波を使います。砲口に光が集まる間は、点線がビームの通り道を示します。点線に沿って戻る光が始点に届くと、ビームと衝撃波が放たれます。狙いが固定されたら、画面上部の **CLIMB / DIVE / BANK LEFT / BANK RIGHT** に従って移動するか、交差する瞬間にバレルロールで回避できます。複数の光線に触れても、1回の技で被弾するのは1度までです。放熱中は光っている弱点を狙えます。

| Wave | Boss | 追加した技と軌道 |
| --- | --- | --- |
| 3 | Tempest Ray | Storm Skimmer　水平方向に弧を描く |
| 6 | Cascade Warden | Twin Cascades　2本の光線が上から収束する |
| 9 | Ember Serpent | Cinder Whip　炎が上下にうねりながら横切る |
| 12 | Dread Sovereign | Siege Pincer　左右の砲から斜めに交差する |
| 14 | Obsidian Matriarch | Orchid Sting　花弁状に開いて中央へ戻る |
| 16 | Rift Harbinger | Gravity Well　螺旋を描いて中心を通過する |
| 18 | Sable / Nightjar | Night Stitch　左右に振れながら上下からすれ違う |
| 21 | Corona Engine | Helios Rise　両側から弧を描きながら上昇する |
| 26 | Zenith Ark | Totality　3本が別々の曲線を描いて交差する |

キャンペーン中の THORNE は斜めに薙ぎ払う **REDLINE**、MK-II は両側から挟み込む **GHOST TALONS** を使います。

ボスの周囲に浮かぶ波の翼、溶岩の顎、結晶花、日食の環などは各機の攻撃の合図です。飾りの光ではなく、予告線と弾の位置を見て避けてください。航路には海上風車、滝、氷河、軌道ドックなどが現れ、近くの景色ほど速く流れます。

### Air Duel

**Select Sortie → Air Duel**（キー 3）から戦場、所有機体、THORNE の腕前（Cadet / Pilot / Ace）を選びます。加速して追い、減速して背後を取り、旋回や宙返りを使って相手の射線から抜けます。レーダーの上は自機の前方、数字は翼を基準にした相手との高低差です。岩陰でロックが切れたら、最後に見えた方向を薄い矢印で示します。

| Battlefield | Flight tip | Access |
| --- | --- | --- |
| Azure Atoll | Skim through the tidal cave, then brake behind a sea stack. | Free |
| Cascade Labyrinth | Slip between the falls and break line of sight in the mountain tunnel. | Single arena |
| Ember Crown | Follow the amber lights through the lava tube, then climb over the crater rim. | Single arena |
| Periapsis Drift | Lose a pursuer inside the crystal asteroid or turn through the orbital dock. | Single arena |

**Air Duel の操縦**　⌘ Command を長押しすると全 6 機種で最大 3.50 倍まで加速します。⌥ Option を長押しすると 0.42 倍まで減速し、旋回半径が小さくなります。ゲージが空になったら両方のキーを離して再充電します。B で放つボムは加速中も発射方向に自機より速く進み、もう一度 B を押すと起爆します。THORNE とキャンペーンの加速上限は 2.20 倍です。

Q / E、または ← / →（A / D）の同じ方向を 250 ms 以内に 2 回押すとバレルロールします。回転中に自機のシールドに触れたレーザーやミサイルは、相手に向かって一度だけ反射します。回転が終わる直前の 75 ms は次のロールを先行入力できます。

4 戦場のトンネルはどちらの入口からでも通り抜けられます。岩山とトンネルの描画、機体と弾の衝突判定、CPU の視界には同じ三角形メッシュを使っています。壁際の誘導灯に沿って飛び、出口を抜けてから旋回すると安全です。岩柱、隕石、宇宙ドックにも描画と共通の形状を使います。

Titan は Air Duel で最大 HP 135 とロール反射範囲 +20% を維持し、標準機より旋回速度が 6% 低くなります。キャンペーンの操作性は従来どおりです。

THORNE は短い連射と減速旋回を組み合わせます。追尾が続いたときや至近距離ですれ違ったときは、周囲の地形に応じて横切る、上昇する、側面へ回り込むといった行動に切り替えます。この間は攻撃が止まり、反撃のチャンスになります。Pilot と Ace では背後を取ると機雷を投下することがあります。ボムと機雷は合わせて 1 発です。**MINE DEPLOYING** が出たら進路をずらしてください。**MISSILE / ROLL** のタイミングでロールすると、接近したミサイルの誘導を切れます。ミサイルはそのまま直進します。

背後から THORNE に迫ると、減速して左右に切り返すことがあります。追い越しそうになったら Brake で間合いを保ちましょう。高度差があるときは、急降下や急上昇から折り返してきます。機体を見失ったらレーダーの高度差にも注目してください。

**飛来物**　4 戦場すべてで出現します。接近方向と残り秒数、レーダーの琥珀色のひし形を確認してください。飛来物は出現後に追尾しません。Boost で先に通り抜けるか、Brake でやり過ごすか、上下左右に進路を変えましょう。ロールで弾き返したり、撃破したりはできません。

光の矢印に沿って横切る **MONSTER** は 9 HP、単独で落ちる **METEOR** は 8 HP のダメージです。旋回して通過する飛行生物は 7 HP、最大 3 本の軌道を通る隕石群 **METEORS** は 9 HP です。THORNE も回避を試み、接触すれば自機と同じダメージを受けます。1 回の飛来につき各機 1 回までで、撃墜・延長戦の決着にも反映されます。

**CRIMSON LANCE** は THORNE の旋回砲です。**LANCE CHARGING** の間は進路を予測し、発射前に照準を固定します。**ROLL** が出たらバレルロール、**BREAK** が出たら急旋回で射線を外すのが有効です。岩山やドックの壁でも光線を遮れます。

**Node.js / Manus** · The arena selector and hangar show US dollars. Choose USD, JPY, EUR or GBP at checkout. Each additional battlefield costs US$1.49, ¥150, €1.19 or £1.19 once. Sign in with the same pilot account to restore your purchases. The campaign and fighters are separate. See [Payments](PAYMENTS.md).

1 試合 180 秒、回復なし。撃墜するか、時間切れ時のシールド残率で勝敗が決まります。同率なら 30 秒間の延長戦で、先にダメージを受けた側が負けます。同時撃墜または延長時間切れは引き分けです。**Rematch** で同じ条件のまま再戦できます。最短勝利タイムはアカウント、戦場、難易度ごとにブラウザへ保存します。

Air Duel の戦績は SC やキャンペーンの世界順位に影響しません。撃墜や **Leave duel** でもキャンペーンの中断データは残ります。以下の Wave に関する離脱、機体強化、僚機の説明はキャンペーン専用です。

### 操作

| 操作 | キーとマウス |
| --- | --- |
| 移動 | 矢印、WASD、マウス |
| レーザー | Space または左クリック。F で自動射撃を切り替え |
| ミサイル | C または右ボタンを押し続けてロックし、離して発射 |
| ボム | B で発射、もう一度押して起爆 |
| バレルロール | Q / E または左右の移動キーを素早く 2 回 |
| Boost / Brake | ⌘ Command / ⌥ Option。ゲージが空になったら両方を離す |
| 一時停止 / 消音 | P / M |
| 離脱 | EXIT または Esc。確認画面で Exit to Title を選択 |

**スマートフォン・タブレット**では出撃と同時にレーザーを自動連射します。左下のスティックで移動し、右下の LOCK を長押しして敵に照準を合わせ、離すとミサイルを発射します。ロック中も連射は続きます。BOMB は再タップで起爆、BOOST と BRAKE は長押し、最下段の左右の ROLL はタップで回避します。右上の Ⅱ で一時停止、隣の EXIT で離脱確認を開きます。左上の顔アイコンの下に各僚機の残り HP が表示されます。

左上の **SHIELD** は残り HP、**BOOST** のバーは加減速に使える残量です。右端の倍率は通常巡航時を **1.00×** とした速度です。敵機が左右のエアブレーキを立て、銃口が光り始めたら射撃に備えてください。

**小隕石**の予告「METEOR SHOWER」が出たら、Boost で落下前に通過するか、Brake で落下を待ちます。数字は予告時の高度を小隕石が通過するまでの秒数です。ゲージに余裕がないときは、降下地点を示す矢印から横に離れてください。

**Interceptor Wingpod** は機体強化で最大 2 機まで追加できる球形の支援ドローンです。ミサイルなどを優先して迎撃し、近くの敵機には水色の援護射撃を行います。1 機ごとに Boost ゲージの回復速度が 35% 上がります。

ゲームパッドにも対応。タイトルで O を押すと画質や音量を調整できます。

**中断と離脱は異なります。** Wave 5、10、15、20、25 のクリア後に中断すると、次回は Continue から次の Wave に進めます。撃墜、新規出撃、離脱の確定で中断データは消えます。購入履歴、クリア記録、ランキングは残ります。レーザーは各 Wave の開始時に初期状態に戻ります。

### Pilot HQ

出撃前の **Select Sortie** から各タブを直接開くか、タイトルの **Pilot HQ** を選びます。Manus 版では出撃前に **Sign in** でアカウントを作成すると、所持機体、SC、勲章、公開順位が端末間で共有されます。撃墜や離脱でこれらは消えません。

- **Daily** は UTC で日付が変わるごとに、サインイン中のアカウントに一度だけ付与されます。ログイン日数は累積です。Day 3 でレーザー色、Day 7 で機体塗装、Day 14 で噴射色、Day 30 で新型機の選択権を得ます。31 日目以降も SC が貯まります。
- **Hangar** で機体を選ぶと、英語の戦術ガイドと標準機（Skyblazer）からの性能差が表示されます。**Orbit / Top / Rear** で視点を切り替え、ドラッグまたは格納庫の機体にフォーカスした状態で左右キーを押すと回転できます。新型機は 1 機 5,000 SC（Star Credits）。Day 30 とフルゲーム購入の特典は別々に 1 機ずつ、好きな未所持機に交換できます。塗装などは **Fleet finishes** で切り替えます。再開時の HP は保存値と装備中の機体の上限の低い方になります。
- **Medals** は 15 種類。撃墜、無傷クリア、僚機救援、弾の反射、リング回収などを Wave クリア時と撃墜時に集計し、初めて獲得した勲章ごとに SC が加算されます。
- **World** でログイン名と異なるコールサインを登録すると、通算・週別・日別の上位 50 人と自分の順位を確認できます。スコア、自機の撃墜数、救援数は 1 回の出撃の最高記録、ボス戦は Wave ごとの最短時間、全クリアは回数です。公開を止めるには **Hide my records** を選びます。

Manus 版の **Pilot HQ → Hangar** では、未所持の機体を選び、**Buy once** から Stripe で 1 機ずつ購入できます。機体の購入では SC や選択特典を消費しません。Wave 13〜26 のプレイ権はフルゲーム購入に含まれます。購入した機体は同じアカウントでサインインすると復元されます。

| 機体 | 特徴 | 日本円 | 米ドル | ユーロ | 英ポンド |
| --- | --- | ---: | ---: | ---: | ---: |
| Phantom X | 操舵速度 +16%、レーザー連射速度 +12%、敵弾に対する被弾半径 −10% | ¥150 | $1.49 | €1.19 | £1.19 |
| Aurora | Boost 回復速度 +50%、最大 HP +12 | ¥180 | $1.79 | €1.39 | £1.39 |
| Viper | ミサイル威力 +30%、チャージ速度 +25%、同時ロック +1 | ¥200 | $1.99 | €1.59 | £1.59 |
| Titan | 最大 HP +35、ロール反射範囲 +20% | ¥230 | $2.29 | €1.79 | £1.79 |
| Eclipse | レーザー威力 +14%、ボス弱点へのダメージ +15% | ¥250 | $2.49 | €1.99 | £1.99 |

[5機と通常機の比較飛行](docs/flight52.md) に、全 26 Wave の試験条件、調整の根拠と機体別の結果をまとめています。

DB なしのローカル版や静的ビルドは **Device** 表示になり、報酬はそのブラウザ専用です。世界ランキングはオンライン版で利用できます。端末内の機体や SC はアカウントへ移行されません。従来の **Local Ranks** は端末別の上位 30 件です。

### 僚機の役割と救援

| 僚機 | 飛行と支援 |
| --- | --- |
| VEGA | 低空から左右に切り込み、撃破間近の敵を連射で仕留めます。 |
| NOVA | 自機の側面を守り、仲間に向かうミサイルを通常射撃の合間にも迎撃します。 |
| KIT | 高い位置から上空の敵を狙います。敵が3機以上密集すると、旋回しながら爆撃することがあります。 |

「COVER」と僚機名が表示されたら、琥珀色の二重矢印に挟まれた追手を狙います。自分で1機撃破すると300点、救援した僚機はHPが最大12回復します。仲間が追手を倒した場合も包囲は解けます。僚機の援護射撃や爆撃では自機のコンボや撃破時のHP回復は発動しません。

僚機は自分を狙う弾や生物との接触でダメージを受けます。被弾後4秒経ち、追跡もロックも受けていない間にHPがゆっくり回復します。HPが35％以下になると深追いをやめ、尽きるといったん離脱して修理後に再合流します。

開けた場所では僚機を狙う対空砲や迎撃機が出現します。通常の敵が同じ僚機を同時に狙えるのは Wave 6 まで1体、Wave 7 からは2体です。HPが35％以下の僚機には1体までで、射程内に余力のある仲間がいればそちらを優先して狙います。「COVER」の追撃隊は別枠で、追撃中の僚機には通常の敵が新たにロックしません。発射された誘導弾もレーザーで撃ち落とせます。

### 岸壁の隠し基地

各 Wave の両側に、通常ルートから少し外れた破壊目標があります。岩の間に光る琥珀色の菱形が目印です。基地側に機体を寄せ、遮蔽物の切れ目からレーザーか C のミサイルを当てます。近くでボムを起爆する方法もあります。基地を見送ってもクリアできます。

| 施設 | 目印 | 基本得点 |
| --- | --- | ---: |
| Radar Relay | 回転する反射板 | 1,800 |
| Cliff Battery | 予告発光して斉射する連装砲 | 2,200 |
| Arms Depot | 3 区画の弾薬ラック。破壊時に誘爆 | 2,600 |

基本得点には通常敵と同じ Wave 補正と得点アップグレードが適用されます。破壊後も岸壁と基礎には衝突判定が残ります。

## 開発環境

Node.js 20.19 以上、npm、WebGL 2 対応ブラウザを用意し、リポジトリのルートで実行します。

```sh
npm ci
npm start
```

[ローカル版](http://127.0.0.1:8747/) はデータベースや決済キーなしで無料範囲を遊べます。ポートは `PORT` で変更可能です。起動時に esbuild が配信コードを作るため、JS やメッシュの更新後はサーバーを再起動してページを再読み込みします。

### 全コースを公開する静的ビルド

```sh
npm run build:sites
```

FFmpeg が必要です。空の `dist/` に静的サイト一式を出力します。別の空ディレクトリは `npm run build:sites -- ./dist-next` のように指定できます。配信元のルートに `index.html` と `play.js` が来るように配置します。ゲーム中の BGM は AAC 64 kbps に変換し、機体テクスチャを軽量化します。オープニングとエンディングの MP4 はそのままコピーします。公開時には配信先の転送上限を確認してください。

[ビルドスクリプト](tools/build-sites.mjs) は後半の Wave スクリプトを含め、アカウント画面や決済 API を除外します。**この出力は全コース公開用です。通常版の公開ディレクトリとは分離してください。** Sites の登録情報は静的サイト側の `.openai/hosting.json` で管理します。

### Store deployment

Configure [.env.example](.env.example) on the server. Run `npm run db:migrate` before `npm start`, including on existing installations. This adds the product ID to orders. Follow [Fighter purchases, full game access and deployment](PAYMENTS.md) for MySQL, Stripe Checkout, signed webhooks and launch checks. Keep keys on the server. Sign in with the same account to restore a purchase on another device.

The [store bundler](server/bundles.mjs) strips `serverOnly:` from both browser bundles and `fullGame:` from the free bundle. The server checks access before returning paid waves and media. The packaged ending is the fallback for Manus Storage. Both the opening and the ending support HTTP byte ranges.

## 変更箇所を探す

| 目的 | 主なファイル |
| --- | --- |
| 起動、画面、セーブ | [映像](opening.js)・[起動](src/main.js)・[出撃メニュー](src/ui/sortie.js)・[保存形式](src/game/checkpoints.js) |
| Air Duel | [操縦・衝突](src/duel/flight.mjs)・[対戦](src/duel/match.mjs)・[CPU](src/duel/ace.mjs)・[飛来物と判定](src/duel/encounters.mjs)・[地形](src/duel/landscape.mjs)・[トンネルと衝突](src/duel/relief.mjs)・[海岸線](src/duel/shore.mjs)・[追加戦場](server/arenas.mjs)・[購入画面](src/ui/arenaShop.mjs) |
| Pilot HQ・ランキング | [報酬と性能](src/game/career.mjs)・[表示](src/ui/pilotDesk.js)・[同期](src/ui/career.js)・[機体](src/refit/advancedFleet.mjs)・[MySQL](server/career.mjs) |
| 進行、敵、衝突 | [ゲーム本体](src/game/game.js)・[Wave 台本](src/game/waves.js)・[機体とボス](src/entities/)・[接触判定](src/game/contact.mjs) |
| 僚機 | [行動と救援](src/entities/wingmates.js)・[照準と被弾](src/game/support.mjs)・[機体別の装備](src/refit/wingEquipment.mjs) |
| 隠し基地 | [配置と射線](src/world/outpostPlan.mjs)・[3D モデル](src/world/outpostMesh.mjs)・[戦闘と破壊](src/world/outposts.mjs) |
| 景観、コース | [地形](src/world/terrain.js)・[通過ルート](src/world/course.mjs)・[地形メッシュ](src/world/landforms.mjs)・[空](src/world/skyMeshes.mjs) |
| 英語の無線と効果音 | [優先順位](src/core/flightRadio.mjs)・[状況別の台詞](src/core/fieldLines.mjs)・[撃墜時の抽選](src/core/radio.mjs)・[音声処理](src/core/audio.js) |
| サーバーとテスト | [HTTP](server.mjs)・[API](server/api.mjs)・[テスト](tools/tests/) |

- 自機の基準位置は `z = -20`。前方は負の Z、地形は正の Z にスクロールします。遠景の描画を省く場合も、衝突判定とコース進行は更新します。
- Blender の原型は [tools](tools/) 内の Python と対応する `.blend` です。岩壁の再生成例は `blender -b -t 2 --python-exit-code 1 -P tools/escarpments.py`。保存前に手作業の変更を退避し、原型と `src/refit/*Data.mjs` を一緒に更新します。
- Pilot HQ の新型 5 機は [vector_fleet.blend](tools/vector_fleet.blend) の機種別コレクションで確認できます。[生成スクリプト](tools/vector_fleet.py) を編集し、`blender -b --factory-startup --python-exit-code 1 -P tools/vector_fleet.py` を実行すると、原型と `src/refit/vectorFleetData.mjs` を上書きします。[ゲーム側](src/refit/vectorFleet.mjs) は選択した機体を展開し、左右でメッシュを共有します。`node --test tools/tests/flight51.mjs tools/tests/flight52.mjs tools/tests/flight53.mjs` で面の向き、翼端、塗装、格納庫での回転表示、噴射口、発射位置、連射速度、接触判定、性能表示とボスのリアクターを検査できます。格納庫の小型画像は [assets/ui/fleet](assets/ui/fleet) にある各機体の 288 × 168 px の透過 PNG です。
- 敵機の可動板は [spoilers.blend](tools/spoilers.blend) の 3 種類を共有します。[生成スクリプト](tools/spoilers.py) の変更後は `blender -b -t 2 --python-exit-code 1 -P tools/spoilers.py` を実行します。ヒンジの位置と開閉量は [squadron.mjs](src/refit/squadron.mjs)、飛行雲は [自機・僚機](src/refit/flightWake.mjs) と [敵機](src/refit/wingVapour.mjs) に分かれています。
- 僚機音声を差し替えたら `python3 tools/voice_levels.py` で音量データを再生成します。撃墜時には 3 人から 1 人を選び、その人の 3 種類の叫びから直前と異なる 1 本を流します。音声は OpenAI Sound で制作しました。
- オープニングには **Homeward Flight** の軽量版（720p、60 fps、H.264 / AAC、約 77 MB）を使用しています。9 つのボス戦、僚機の英語通信、Air Duel、パイロット 4 人のアニメーションをオリジナル管弦楽曲に合わせて編集しました。動画の先頭に再生情報を配置し、スキップ時は読み込みを打ち切ります。

### 連続プレイ時のメモリ管理

- Wave 切り替え時は弾の追尾先、僚機の攻撃対象、遅延エフェクト、水面反射の参照を解除します。空の HDR 画像は切り替え中だけ 2 枚を保持し、機体の環境反射には同じ描画先を再利用します。
- タイトル復帰時はボスや敵、地形、基地、画面合成用の描画バッファを解放します。再出撃に使う機体の原型と弾・粒子のプールは保持します。共有するジオメトリやマテリアルには `userData.shared = true` を設定してください。
- Chrome でメモリを比較する場合は、同じ画質と画面サイズで出撃と離脱を繰り返し、タイトルに戻った時点で `window.__game.renderer.info.memory` を確認します。初めて表示する機種や地形の読み込みが終わった後も増え続けるかが目安です。

## 検証

```sh
npm test
```

Air Duel の試走は 2 種類あります。反応遅延付きの試走では、`rival.lance` が必殺技の発射回数、`rival.lanceHit` が命中回数、`player.lanceRoll` がロールで防いだ回数です。各機の `flyover` と `shower` はその機体の進路を基準に生成した生物と隕石群の数、`contacts` は飛来物でダメージを受けた回数です。

- `node tools/duel-trials.mjs` は標準機で 4 戦場 × 3 難易度 × 4 通りの操作を試します。遮蔽時は最後に見た位置を使い、100〜167 ms ごとに照準や周囲の地形を判断して 200〜300 ms 後にスティックとボタンに反映します。スティックは 16 段階で、入力の揺れとデッドゾーンを含みます。結果は自動操縦による比較用の数値です。
- `node tools/duel-trials.mjs --arena=cascade --ship=skyblazer --seeds=34,79 --json` で特定条件を再現できます。`--replay` では 30 Hz のフレーム番号、左右軸、上下軸、ボタンのビットマスクの順に入力変化を記録します。両軸は −16〜16 で、上方向が正です。
- `node tools/duel-sweep.mjs` は 4 戦場 × 6 機種 × 3 難易度の従来の回帰試験です。`--json` を付けると試合時間、初撃、最長の交戦間隔、見失った時間、衝突数、命中数が取得できます。相手の位置を参照する検証用の自動操縦なので、勝率は人間のプレイヤーの勝率とは異なります。

ブラウザではオープニングの再生・スキップ、出撃、離脱のキャンセルと確定を確認します。両ビルドの Wave 12 クリア後の挙動が異なる点に注意してください。負荷は Flight Options の Performance HUD とブラウザの Performance パネルで確認できます。

出撃後にコンソールで以下を実行すると時間を 1 秒進めて描画できます。再読み込みで通常のループに戻ります。

```js
window.__stopLoop()
const game = window.__game
for (let i = 0; i < 60; i++) game.update(1 / 60)
game.render()
```

決済と Pilot HQ の結合テストは専用の MySQL を `SKY_TEST_DATABASE_URL` に指定し、`npm run test:payments` と `npm run test:career` を実行します。テスト用アカウントを作成し、Stripe への通信は模擬します。

[素材の出典](ASSET_SOURCES_V26.md) · [ライセンス](THIRD_PARTY_ASSETS.md) · [素材パック](assets/CREDITS_ASSETPACK.txt) · [テクスチャ](assets/textures/CREDITS.txt) · [設計図](assets/concept/stage_landscape_blueprint_v52.png) · [過去の検証メモ](docs/history/)
