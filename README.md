# STAR FOX — SKYBLAZER SQUADRON

**STAR FOX — SKYBLAZER SQUADRON** は、ブラウザだけで動作する Three.js 製の3Dレールシューティングです。プレイヤーは戦闘機を操縦し、独立AIの僚機とともに、海・峡谷・火山・砂漠を横断するWave形式のキャンペーンを戦います。プロシージャル地形、3D敵機、地上防空施設、ボス戦、分岐ルート、ローカルランキング、WebAudioによるBGM・効果音を備えています。

![Stage landscape art direction](assets/concept/stage_landscape_blueprint_v52.png)

> **ローカル実行向けのゲームプロジェクトです。** ビルド工程は不要です。付属のNode.jsサーバーがゲームとエンディング動画を配信します。

## 主な特徴

| 領域 | 内容 |
|---|---|
| 戦闘 | 通常射撃、チャージ／ロックオン、スマートボム、バレルロール、ブースト、ブレーキ、弱点を持つボス戦。 |
| 僚機 | VEGA、NOVA、KITが独自の飛行・交戦AIで支援し、敵に狙われると救援対象になる。 |
| 敵 | 空中ドローン、戦闘機、CC0航空機素材を統合したSky Talon、地上砲台、戦車、水上艦、ボスを収録。 |
| 対空基地 | **Aegis AA Interceptor Base** がユーザー機と僚機を追尾し、発光センサーと回転レーダーで攻撃予兆を示す。 |
| 景観 | Azure Sea、Cascade Gorge、Ember Canyon、Dune Seaの4ゾーンに、海食岩、滝、苔、玄武岩、溶岩、風食アーチ、遠景フォグを配置。 |
| 演出 | Waveバナー、無線会話、コンボ、ポートレートHUD、撃墜VFX、BGM、効果音、ローカルランキング。 |

## 動作要件と起動方法

**Node.js 18以降**と最新のデスクトップまたはモバイルブラウザを推奨します。依存関係は`package-lock.json`に固定されています。

```bash
# リポジトリ取得後
cd STAR_FOX
npm ci

# ゲームサーバーを起動
node server.mjs
```

起動後、ブラウザで <http://127.0.0.1:8747> を開いてください。ポートを変える場合は、環境変数を設定します。

```bash
PORT=4173 node server.mjs
```

`file://`から`index.html`を直接開く方式は、ES Modulesおよびアセット読み込みのためサポートしていません。動画の部分配信には付属の`server.mjs`を使用してください。`npm test`で戦闘バランス、衝突、3Dモデル、動画配信を検証できます。

## Flight 11 の仕様

- レーザーは上級ルートを含め、毎Waveレベル1で開始します。オーバードライブは終了し、選択した機体改修とレーザーの強化上限は残ります。
- 自機・僚機の撃破数に加算される敵1機につき1回抽選し、当選時はアイテムを1個落とします。ドロップ率はWave 1の30%から毎Wave 1ポイントずつ下がり、Wave 13で18%、Wave 16で15%になります。敵種と編隊全滅は中身に影響します。固定配置のアイテムと全滅時の得点は独立しています。
- 通常敵の再装填速度を1.20〜1.36倍にし、連射数、偏差射撃、僚機の狙い方を調整しました。ボスとライバルの攻撃タイマーは従来どおりです。
- タイトルにiPhoneのホーム画面への追加手順を英語で表示します。初期設定は音声オンです。最初の操作で音声を有効化し、保存済みのミュートと音量を優先します。

### 分岐する岩稜と飛行ルート

通常Waveでは、海食岩、滝のある峡谷、火山の岩峰、砂岩の台地がコースを二つに分けます。画面に **SPLIT RIDGE** と表示されたら、方向キーやタッチ操作で上下左右に進路を合わせます。分岐ごとに左右が入れ替わります。

| 進路 | 得点 | ブースト回復 |
|---|---:|---:|
| 金色の低空ゲート | 450 | 30 |
| 水色の高空ゲート | 200 | 15 |
| 岩峰の上を越える | 0 | 0 |

ボーナスは各分岐で1回、ブーストは最大100です。リング列は一つの進路に収め、岩と重なるアイテムは近くのゲート側に移動します。ボスのいる6つのWaveには分岐を配置しません。

### 3Dモデルと動作確認

- Blenderの編集用データは `tools/flight_hardware.blend`、ゲーム用モデルは `assets/models/flight_hardware.glb` です。`tools/flight_hardware.py` から両方を生成できます。自機・僚機の尾翼は操縦に、敵機の照準器は発射予兆に、ボスの回転機構は弱点の損傷に連動します。最終ボスの外周が開き、熱源が橙色になったら特殊攻撃に備えてください。
- 自機は半径2.3、Z座標は−20で固定です。追尾カメラは通常時に機体の後方30、上方4.8、垂直視野角65度です。岩峰の中心は地形の曲線に沿って移動し、金色と水色のゲートは中心から左右に45と46離れています。岩峰は最高88、飛行上限は峡谷と火山で118、海と砂漠で124です。
- 岩と当たり判定は同じ断面から生成します。ブースト中もゲート面を横切った位置で得点を判定します。`npm test` で全ゾーンの通路幅、二重加点の防止、メッシュ、爆発の再利用を検証できます。ブラウザでは通常・ブースト飛行で両方のルートと上空を試し、Wave 16で特殊攻撃の予兆が終わると外周が閉じることを確認します。

## エンディングと動画配信

Wave 16のボス撃破演出中に動画を先読みし、クリア記録を保存してから全画面で再生します。音声付きで自動再生できない場合は **Tap for sound**、無音でも再生できない場合は **Tap to play** を押してください。ブラウザが自動で全画面に切り替えられない場合は、表示領域いっぱいに映像を収めます。対応端末では全画面ボタンも使えます。

再生開始から1.2秒後に **Skip** が有効になります。続けて0.4〜3秒以内に **Confirm skip** を押すとデブリーフへ移ります。Escキーとゲームパッドのポーズボタンも同じ操作です。動画を読めない場合や、画面を開いたまま再生が12秒間停止した場合も、結果画面に進みます。

`GET /api/media` はMP4を返します。単一の有効なバイト範囲には206、範囲外には416を返し、HEADにも対応します。サーバーの配信元は次のコマンドで確認できます。

```bash
curl -sS -D - -o /dev/null -H 'Range: bytes=0-1' http://127.0.0.1:8747/api/media
```

ManusのWebプロジェクトでサーバーに`MANUS_API_URL`と`MANUS_API_KEY`が設定されていると、起動時にファイル内容から決まるキーの存在を調べ、未登録時に同梱MP4を署名付きPUTで登録します。署名付きGETのURLはサーバー内だけで更新します。レスポンスの`X-Media-Source`はManus配信時に`manus`、未設定時、登録中、配信元の障害時には`bundled`です。実環境とは独立して、テストは署名とストレージを模擬します。

## 操作方法

| 操作 | キーボード | ポインタ／タッチ |
|---|---|---|
| 移動 | `WASD` または矢印キー | マウス移動またはタッチ操作 |
| 通常射撃 | `Space` | 左クリック／タップ長押し |
| チャージ／ロックオン | `C` | 右クリック長押し後に離す |
| バレルロール | `Q` / `E`、または `⌘ + ← / →` | 画面操作に対応 |
| ブースト／ブレーキ | `Shift` / `Ctrl` | 画面操作に対応 |
| スマートボム | `B` | 画面操作に対応 |
| ポーズ／ミュート | `P` / `M` | 画面UI |
| タイトルの決定 | `Enter` | クリック／タップ |

## キャンペーンとゾーン

| Wave | ゾーン | 主な景観・敵対要素 |
|---|---|---|
| 1–3 | Azure Sea | 青緑の海、海食岩、沿岸滝、海上敵、水際の対空基地。 |
| 4–6 | Cascade Gorge | 層状崖、滝、苔の岩棚、峡谷壁の対空基地。 |
| 7–9 | Ember Canyon | 暗い玄武岩、分岐する溶岩流、火山アーチ、地上防空基地、Sky Talon。 |
| 10–12 | Dune Sea | 風食メサ、乾いた水脈、石アーチ、砂漠の対空基地。 |
| 13–14 | Afterburner | Ember Canyonを舞台にした高難度の敵軍再侵攻。 |
| 15–16 | Rift Citadel | Dune Seaで展開する最終局面。 |

## プロジェクト構成

```text
STAR_FOX/
├── index.html                  # ゲーム画面とUI要素
├── css/                        # HUD・メニュー・モバイル向けスタイル
├── src/
│   ├── game/                   # Game本体、Waveスクリプト、ボス・進行管理
│   ├── entities/               # プレイヤー、僚機、敵、3D機体ファクトリー
│   ├── world/                  # 地形、空、景観プロップ、ゾーンパレット
│   ├── core/                   # 入力、音声、ユーティリティ、ランキング
│   └── ui/                     # HUD・画面UI
├── assets/
│   ├── audio/                  # BGM・効果音
│   ├── video/                  # 提供されたエンディングMP4
│   ├── models/                 # GLB／glTF形式の機体・景観モデル
│   ├── textures/               # 地形・機体テクスチャ
│   ├── skyboxes/               # ゾーン背景
│   ├── particles/              # 爆発・発射・煙などのVFXアセット
│   ├── ui/                     # ポートレート・UIアセット
│   └── concept/                # アートディレクション資料
├── server.mjs                  # ゲームサーバーと /api/media のルーティング
├── server/ending-media.mjs     # Manus Storage とバイト範囲の配信
├── THIRD_PARTY_ASSETS.md       # 第三者アセットの出所・変換・ライセンス記録
└── V*_QA.md                    # 各改善の設計・回帰テスト記録
```

## アセットとライセンス

このリポジトリにはゲーム実行に必要な**画像、GLB／glTFモデル、テクスチャ、HDRI、BGM、効果音、UI、コンセプト資料**を含めています。画像・音声・3D素材の詳細な出所、変換手順、ライセンス根拠は`THIRD_PARTY_ASSETS.md`、`ASSET_SOURCES_V26.md`、`assets/CREDITS_ASSETPACK.txt`、`assets/textures/CREDITS.txt`を参照してください。

| 素材の種別 | 主な出所 | 記録先 |
|---|---|---|
| 環境テクスチャ・HDRI | Poly Haven（CC0） | `assets/textures/CREDITS.txt`、`assets/CREDITS_ASSETPACK.txt` |
| パーティクル・宇宙施設モデル | Kenney（CC0） | `assets/CREDITS_ASSETPACK.txt` |
| 宇宙船モデル | Quaternius（CC0） | `assets/CREDITS_ASSETPACK.txt` |
| Sky Talon航空機 | iPoly3D／OpenGameArt（CC0）、GLB変換済み | `THIRD_PARTY_ASSETS.md` |
| 音声 | プロジェクト同梱アセットおよびコード生成音声 | `ASSET_SOURCES_V26.md`、`assets/audio/` |

配布元の生アーカイブ（`.zip`）およびUnity向けサンプルパッケージは、ゲーム実行時に参照されず、リポジトリ容量の肥大化を避けるためGit管理から除外しています。展開済みで実行に必要なアセットはすべて`assets/`以下に収録しています。

## 開発と検証

```bash
# ES Moduleの構文確認例
for f in src/*.js src/core/*.js src/entities/*.js src/game/*.js src/ui/*.js src/world/*.js; do
  cp "$f" "/tmp/check.mjs" && node --check /tmp/check.mjs
done
```

主要な変更では、各ゾーンの描画、中央飛行回廊、僚機標的選択、モバイル幅、アセット配信を回帰確認しています。直近の詳細は以下を参照してください。

| 記録 | 内容 |
|---|---|
| `V51_SKY_TALON_INTEGRATION_QA.md` | CC0航空機モデルの敵機統合。 |
| `V52_STAGE_LANDSCAPE_QA.md` | 4ゾーンの景観・水・地形・アーチ・遠景の統一。 |
| `V53_AA_INTERCEPTOR_BASE_QA.md` | 地対空迎撃基地、僚機標的、Wave配置、モバイル検証。 |

## 環境変数

`.env.example`は`PUBLIC_ORIGIN`、`PORT`、任意のManus接続設定のテンプレートです。環境変数をNode.jsプロセスに渡してください。`--env-file`に対応したNode.jsでは`node --env-file=.env server.mjs`も使えます。実際の`.env`やAPIキーはGit管理に含めないでください。

## 参照先

[Poly Haven](https://polyhaven.com) ・ [Kenney](https://kenney.nl) ・ [Quaternius](https://quaternius.com) ・ [OpenGameArt — Lowpoly light plane](https://opengameart.org/content/lowpoly-light-plane)
