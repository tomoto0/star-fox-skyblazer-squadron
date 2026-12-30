# STAR FOX — SKYBLAZER SQUADRON

**STAR FOX — SKYBLAZER SQUADRON** は、ブラウザだけで動作する Three.js 製の3Dレールシューティングです。プレイヤーは戦闘機を操縦し、独立AIの僚機とともに、海から氷原、熱帯のカルデラを経て日食の軌道まで、10ゾーンを横断する全26 Waveのキャンペーンを戦います。プロシージャル地形、3D敵機、地上防空施設、ボス戦、分岐ルート、ローカルランキング、WebAudioによるBGM・効果音を備えています。

![Stage landscape art direction](assets/concept/stage_landscape_blueprint_v52.png)

> **Play Waves 1–12 for free, including the Wave 12 boss.** A single purchase unlocks Waves 13–26 for your account. The Node server builds both editions at startup. The free campaign works without a database or Stripe.

## 主な特徴

| 領域 | 内容 |
|---|---|
| 戦闘 | 通常射撃、チャージ／ロックオン、スマートボム、バレルロール、ブースト、ブレーキ、弱点を持つボス戦。 |
| 僚機 | VEGA、NOVA、KITが独自の飛行・交戦AIで支援し、敵に狙われると救援対象になる。 |
| 敵 | 空中ドローン、戦闘機、可動翼端を備えたSky Talon、地上砲台、戦車、水上艦、ボスを収録。 |
| 対空基地 | **Aegis AA Interceptor Base** がユーザー機と僚機を追尾し、発光センサーと回転レーダーで攻撃予兆を示す。 |
| 景観 | 水上の天然アーチ、段状の峡谷、柱状節理、氷塔、小惑星帯など。噴出口や落石の予告を読み、上下左右に回避する。 |
| 演出 | Waveバナー、無線会話、コンボ、ポートレートHUD、撃墜VFX、BGM、効果音、ローカルランキング。 |

## 動作要件と起動方法

**Node.js 20.19以降**と最新のデスクトップまたはモバイルブラウザを推奨します。依存関係は`package-lock.json`に固定されています。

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

## Flight 38 · Shorelines, ice fronts and volcanic rivers

- Coastal shelves break into shingle. Some waterfalls hit a mossy ledge, spray outward and drop a second time. Lava splits around black ridges and follows the cliff face down to the caldera.
- Eroded arches span the rockfall sites. The dunes share heights across section boundaries. Calving ice, pressure ridges and cratered asteroids break up repeating silhouettes. Distant sections omit small fragments.
- The observation deck and two parked utility craft have new hulls and lights. Their proportions preserve the previous footprints.
- Open `tools/landforms.blend` to inspect the twelve Blender models. Save manual edits separately. Running `blender -b -t 2 --python-exit-code 1 -P tools/landforms.py` rebuilds both the scene and `src/refit/landformsData.mjs`. Restart the Node server to load the new bundle.
- Run `node --test tools/tests/flight38.mjs` to check model geometry, arch clearance, tile seams, flow coordinates, ice detail and facility dimensions.

## Flight 37 · Moving weapons, landmarks and low passes

- The thirteen aircraft types deploy individual gun covers or sensor housings before firing. Each clone has its own animation weight and shares the geometry for both poses.
- Nine bosses open cooling vanes on their moving weapon mounts. Electric arcs follow the same muzzle as the shot, including the core fallback. The warning lines, shot timing, damage and collision volumes use the existing combat rules.
- Look for a coastal light, a mossy aqueduct, volcanic vents, sandstone sun gates, glacial spires and an orbital array. Each is part of its section's scenery mesh and stays outside the flight path.
- Low passes leave separate trails on each side. The wake changes with the surface, speed and altitude. Surfacing animals and wrecks can throw up a crown of spray. The trails and splashes share one reusable mesh.
- Open `tools/skyworks.blend` to inspect the sixteen Blender parts. Save manual edits separately. Running `blender -b -t 2 --python-exit-code 1 -P tools/skyworks.py` rebuilds that file and `src/refit/skyworksData.mjs`. Restart the server to reload the bundle.
- Run `node --test tools/tests/flight37.mjs` to check the meshes, firing points, scenery placement and wake continuity.

## Flight 36 · Squadron, ground defences and tunnel entrances

- Six hinged exhaust petals and the armoured leading edges follow each aircraft's original controls and wing profile. The four silhouettes use split dorsal fins, swept sensor blades, a segmented radome with outboard engines, or twin ramjets. The optional interceptor pods have their own hulls and rotating scanner rings.
- Seven ground platforms and two stationary batteries carry new armour, sights and open muzzle sleeves. Static details share the mesh of the part they move with. Hangars, control rooms, reactors, radar towers and the offshore station use the same system for service doors, extraction fans, hoists and piping.
- Gate actuators move with their corresponding section. Vent panels follow bends in the wall. Cave spires use the existing tapered collision probes and leave a 24-unit lane above the centre of the roof.
- The 30 source parts are in `tools/flightworks.blend`. Run `blender -b -t 2 --python-exit-code 1 -P tools/flightworks.py` from the project root to rebuild the library and `src/refit/flightworksData.mjs`. Save manual edits separately before regenerating. Restart the Node server after rebuilding.
- Run `node --test tools/tests/flight36.mjs tools/tests/course.mjs` to check mesh integrity, wing fit, moving nozzle clearance, base geometry reuse, gate relief and flight paths.

## Flight 35 · Sculpted airframes, wildlife and geology

- The nine bosses carry recessed bearings, cowlings and hydraulic drives. The Warden's paired 14-panel radar dishes turn with the original rooftop yoke. Thirteen enemy aircraft use optical sensors and intake fittings on their close-range meshes.
- Six Blender models add overlapping scales, wing tendons, branching fins, flight feathers, claws and articulated tentacles. The movement of each animal still drives its collision probes. Wingmen now predict where the animal will cross their own flight path.
- Eroded peaks and basalt columns share the terrain batches. A vent can light up the tips of a crystal cluster. Two impact-scarred rocks form the orbital belt. Rolling waves, surface foam, flowing crust, growing cloud towers and moving weather systems on planets use the game's procedural materials.
- Open `tools/armature.blend`, `tools/wildlife.blend` and `tools/outcrops.blend` to inspect the source geometry. The matching Python files are authoritative. Running `blender -b -t 2 --python-exit-code 1 -P tools/armature.py` from the project root rebuilds its Blender file and packed data. Substitute `wildlife.py` or `outcrops.py` for the other two sets. Save manual sculpt edits separately before regenerating.
- Restart the Node server to rebuild both client bundles. Run `node --test tools/tests/flight35.mjs` to check geometry, antenna symmetry, muzzle clearance, cloud profiles, wingman avoidance and asset availability by edition.

## Flight 34 · Wildlife crossings and boss breakups

- Watch the approach marker and bank around breaching sailfish and lava wyrms. Change altitude to dodge a crestwing or a frostveil. Give the void eye room for its trailing tendrils. All five species are unarmed obstacles. They ignore weapons and locks and give no kill, item or score. Each encounter can damage each pilot once.
- There are 43 crossings across the 26 routes. Ordinary stages have two and boss approaches have one. Flight speed controls the crossing time. Fins, wings and tentacles keep moving during braking. The same deformation drives the model and the swept contact points.
- Terns flap and coast in loose formations. Wind bends tree trunks, branches and leaves from the roots up. Water and lava jets split into curved streams with droplets and drifting mist.
- Boss weak points erupt in sequence. Hull charges converge on a reactor blast with two shock fronts and a final scatter of burning fuel. The three new sounds in `assets/audio/flight/collapse-34.wav` were generated with OpenAI Sound and mixed for the Web Audio effects bus.
- Inspect the six models in `tools/wildlife.blend`. Run `blender -b -t 2 -P tools/wildlife.py` to regenerate the models, packed meshes and tentacle paths. Run `node --test tools/tests/flight34.mjs` to verify the crossings, animation data, sound cuts and destruction sequence.

## Flight 33 · Interceptors, ground armour and radar

- Thirteen aircraft use shared hulls with individual moving parts. Wingtips hinge at the outer spars, lift fans spin inside stationary ducts and the sights flash independently. Close passes reveal extra seams and fasteners. The distant silhouettes retain their weapon cues.
- Seven ground vehicles and two fixed batteries have modelled turrets, optics, recoil slides and muzzle sockets. Shot origins follow the guns, including when a tank banks. The existing hit radii, health and damage values are unchanged.
- Base radars have 72 curved panels, rear braces and a feed at the focus. The elevation pivots move with the reflector while the base stays fixed.
- Open `tools/battalion.blend` to inspect ten individual parts. Run `blender -b -t 2 -P tools/battalion.py` to regenerate the Blender file and `src/refit/battalionData.mjs`. The game loads these meshes directly without Blender. Run `node --test tools/tests/flight33.mjs` to check geometry, shared buffers, aiming, recoil and radar movement.

## Flight 32 · Airframes, field supplies and guided rounds

- The player, VEGA, NOVA, KIT and Thorne have articulated flight controls, new intakes, adjustable brake panels and machined engine hardware. Fixed plates are batched per assembly. The ailerons hinge along each wing's sweep. Thorne now points the nose along the flight path and opens the dorsal brakes while charging the railgun.
- The induction gate has a separate rotating power bus. The prismatic finale still changes just the live tracks and light. The three supply symbols keep facing the approaching pilot as the containment rings rotate. Pickup radii and rewards are unchanged.
- The proximity mine has six axial lenses, eight diagonal feelers and two independent tracks. Four types of guided round use different hulls and fins. Pooled rounds share geometry, clear the sensor offsets on reuse and emit exhaust from the aft nozzle. Damage, speed and collision volumes are unchanged.
- Open `tools/flightkit.blend` to inspect the seven aircraft parts. The runtime reads packed triangles from `src/refit/flightkitData.mjs`. Run `blender -b -t 2 -P tools/flightkit.py` to rebuild both from the generator. The script reopens the saved file before exporting. Run `node --test tools/tests/flight32.mjs` for the mesh and hinge checks.

## Flight 31 · Boss machinery, living coastlines and wreckage

- All nine bosses have machined frames, articulated gun collars and moving rings around the existing weak points. The emitter pivots, damage radii and attack timings are unchanged. Repeated parts share geometry and each rigid assembly uses one draw call.
- Nearby shorelines carry breaking foam, folded grass blades, exposed roots and hanging vines. Cliff strata, waterfall strands, river currents, waves and cooling lava move with their terrain. Fine vegetation and shoreline details share the terrain's distance cutoff.
- Radar feeds rotate with the dish. Hangars, control blocks, power towers and tunnels have service platforms, cooling hardware, trusses and cable trays. The course checks cast rays along the centre and four offset paths through each passage.
- Eight separately modelled fragments replace the old debris shapes. Hull type chooses the parts. Paint, heat, spin and drag vary by fragment. The game reuses the existing 96 slots. Open `tools/salvage.blend` to inspect the meshes. Running `blender -b -t 2 -P tools/salvage.py` rebuilds the Blender scene and `src/refit/salvageData.mjs` from the procedural source.

## Flight 30 · Impacts and airframe breakup

- The 45 regular enemy types use eight damage profiles. A glancing hit on a wing sheds sparks, a damaged turbine trails fire through its roll, a ruptured capacitor discharges and an ammunition load can detonate in stages. The visual contact point follows the shot within the existing assisted hit volume.
- Both rival variants use their actual impact positions. Each of the nine bosses breaks apart at its weak-point sockets before the core detonates. Staged bursts stop when paused and clear with the wave.
- The first large fragment can strike the surface. Water, rock, ice and lava have distinct responses. No floor impact is emitted in orbit. A fixed pool of curved particle trails and a shared set of wing, armour, compressor and pipe meshes limit the cost of a chain reaction.
- `assets/audio/flight/damage-30.wav` contains nine original, edited OpenAI Sound effects in one mono 32 kHz PCM bank. The cue offsets live in `src/core/damageAudio.mjs`. Distance, direction, armour, shot angle and hull type shape the mix. Existing impact samples and synthesis provide a fallback during loading. The radio, music and volume controls remain separate.
- `npm test` checks the enemy roster, contact placement, particle reuse, surface crossings, cue boundaries and audio limits.

## Flight 29 · Landscapes, aircraft and audio

- On High and Balanced, nearby landforms reflect in the sea and rivers. Lower quality settings retain the analytic water shader. Smoke, windblown spray, lava and dust share the scrolling terrain coordinates.
- The canyon banks, glacial crevasses, dune plateaus, vegetation and tunnel interiors use the same flight corridor as before. The combat effects use different debris palettes over ice, in orbit and near the ground.
- The Drone, Lancer and Ray use two recessed turbine intakes. Open `tools/fan.blend` in Blender to inspect the mesh. Running `blender -b -P tools/fan.py` regenerates the Blender file and `src/refit/fanData.mjs` from the procedural design.
- The mixer adjusts each pilot clip individually and makes room for speech during explosions. Run `python3 tools/voice_levels.py` with FFmpeg installed after changing the squad MP3 files. It writes the gain table without re-encoding the recordings.
- Purchase instructions, form feedback and Stripe Checkout use English, including when the device language is Japanese. Currency selection remains independent of the display language.

## Flight 28 · Full game access

- Defeat the Wave 12 boss to save your score and loadout before the next upgrade. Sign in or create an account, choose US$5, ¥500, €4 or £4, then confirm immediate delivery and continue to Stripe Checkout. You pay once. There is no subscription.
- If you already own the full game, choose your upgrade and start Wave 13. On another device, use **SIGN IN** on the title screen with the same account to restore your purchase and checkpoint. See the [Manus and Stripe setup guide](PAYMENTS.md).

### 戦闘の調整

- 敵編隊の直前に補給や通信が入っても、追加の奇襲を重ねません。レール弾は予告時の位置に照準を固定します。Wave 21と26は特殊攻撃の予告時間と反撃時間を延ばしました。
- 弾が岩やトンネルに当たった時点までの移動量を使い、自機と僚機の被弾、迎撃を判定します。NOVAは遮蔽物と僚機の移動を見て、間に合う射線だけを使います。

## Flight 27 のミサイルと景観

- **BoostとBrake**　共有ゲージの自然回復を毎秒9から8に変更しました。強化や補給がない場合、空から満タンまで12.5秒です。加減速の強さと消費量は従来どおりです。
- **Cミサイル**　Cを押したまま照準を敵に重ね、離すと発射します。飛び出した主翼が開き、誘導中は尾部から煙と噴射炎が伸びます。爆風は半径24から27、基礎威力は4.5から5に上がりました。強化倍率とマルチロックは引き続き有効です。
- **Bボム**　もう一度Bを押すと手動起爆できます。火球の周りに時間差で炎が立ち、破片と煙が広がります。自機の爆発音を強め、味方の音量、ボムの威力と攻撃範囲は維持しました。
- **地上の景色**　広葉樹と針葉樹で小枝や葉の形を変え、地面の凹凸に沿って雑草と苔を配置しました。滝は細い水筋に分かれ、落下地点で水しぶきが立ちます。岩には白亜岩、片麻岩、凝灰岩、角礫岩を加え、15種類の形状を使い分けます。
- **空と施設**　積乱雲、レンズ雲、雲列が空域ごとに変わります。惑星の夜側の街明かり、渦、環の影、氷の割れ目を調整しました。対空基地の装甲と通風口、回転レーダーの反射板と支持材、格納庫の扉、トンネル内の配管や排水溝も立体化しました。

ミサイルの編集用モデルは `tools/kestrel.blend` です。`tools/kestrel.py` をBlenderで実行すると、モデルを再生成し、保存したファイルを開き直して `src/refit/kestrelData.mjs` に書き出します。再生成すると編集用モデルも上書きされます。プレイ時はBlender不要です。

## Flight 26 の地形と空

BoostとBrakeが共有するゲージの自然回復を毎秒14から9に変更しました。強化なしで空から満タンまで約11.1秒です。消費量、加減速、補給の量は従来どおりです。

- 海岸、渓谷、火山、砂漠で、岩の割れ方や斜面の削れ方を11種類の形状から選びます。岩肌の粒や亀裂は地形と一緒に流れ、分岐の衝突範囲も岩の断面から計算します。
- 草地と樹冠に枝葉や花穂を追加しました。Wave 22の水際には湿った岩棚と扇状に開く葉があり、滝の着水点ではしぶきが弧を描きます。
- Wave 7や24では、火口からの噴石と、溶岩流の表面で速度の違う岩盤が割れる様子を見られます。格納庫やレーダー塔には観測窓、手すりや誘導灯を加えました。
- 山は三層の尾根に雪と陰影を重ねました。環のある惑星は自転軸と環の面を合わせ、地表に環の影が落ちます。Wave 25と26では、星の色や密度、星雲の暗い筋が場所によって変わります。
- 遠くの草やしぶきは描画範囲から外し、近づくと同じメッシュの細部を描きます。基地の固定部品は材質ごとにまとめ、レーダーなどの可動部は独立させています。

## Flight 25 の特殊攻撃と氷壁での飛行

全9体のボスが従来の弾幕とプラズマ波を交互に放ちます。破線が出た瞬間に狙いが固定されるので、点灯した線から離れましょう。発射後はブーストで到達が早まり、ブレーキで遅くなります。波が自機を通過する瞬間にロールしても回避できます。攻撃後は緑色のリングが点灯した弱点を狙ってください。

| Wave | 特殊攻撃 | 回避のコツ |
|---|---|---|
| 3 | REEF BREAKER | 横に広がる波を上昇か下降でかわす。 |
| 6 | FLOODGATE | 縦に並ぶ3本の間に横移動する。 |
| 9 | LAVA FANG | 蛇行する炎の山より高く飛ぶ。 |
| 12 | IRON LADDER | 傾いた3段の光線の間に高度を合わせる。 |
| 14 | THORN CROWN | 花びらの交点を離れ、外側に抜ける。 |
| 16 | RIFT SPIRAL | 渦巻きの隣り合う線の隙間に入る。 |
| 18 | RAZOR X | 斜めの2本が交わる位置から真横に離れる。 |
| 21 | SOLAR FLARE | 2本の弧が重なる中央を上下にかわす。 |
| 26 | BLACK SUN | 十字と外周の切れ目を合わせて斜めに抜ける。 |

- Wave 19の氷壁では、VEGAが下の棚に押し上げられてすぐ上の氷に当たることがありました。全僚機が重なる氷をひと続きの岸壁として扱い、進入前から旋回するようにしました。通路の入口では上下と左右の合成速度も調整します。
- ドローン、ランサー、レイの胴体と翼を作り直しました。機種ごとに異なる翼断面、吸気口、風防と尾翼を既存の可動部に合わせています。
- 岩壁の張り出し、つる、樹冠、つらら、金属トンネルの補強材、滝つぼと岸の泡を追加しました。装飾は区画ごとにまとめて描画し、プレイヤーが通れる範囲は維持しています。

## Flight 24 の編隊飛行と対空戦

- **トンネルと分岐**　岩の入口に地層と立体的な誘導灯を加えました。通り過ぎた入口はカメラを遮らないように描画します。噴出口や落石をリングや橋と前後に離し、回避してから開口部に進入できるようにしました。
- **僚機**　VEGA、NOVA、KITが分岐や橋の手前から別々の進路をとります。傾いた翼端と機首も障害物の回避に使います。NOVAはブースト中や減速中も横切る誘導弾の進路を予測して迎撃します。自機のシールドが30%を切って赤くなると、道中でも自機を狙う誘導弾や分裂前の砲弾を迎撃します。
- **対空砲と着弾**　連装砲と四連装砲の砲身が上下に動き、発射した砲身が後退します。岩、氷、金属などに応じて破片が飛び散ります。自機・僚機・敵の弾、チャージ弾、ボムの軌跡を調べ、遠くの支柱やリングの縁でのすり抜けを抑えました。
- **敵の攻め方**　大型艦は上空を通過します。護衛機の時間差攻撃を見て船底へ抜けてください。自機の近くに弾が集中すると次の射撃までの間隔が広がります。終盤の開けた区間では側面からの追撃に注意してください。
- **ボスの反撃機会**　全9戦で特殊攻撃の後に狙える弱点を緑色の分割リングで示します。Wave 14の ECLIPSE BLOOM 後は2.20秒、Wave 26の PENUMBRA 後は2.12秒が狙い目です。

`npm test`には分岐の通過、翼端の接触、遠距離の遮蔽、交差する誘導弾の迎撃、対空砲の動きと着弾時の破片、弱点の表示を確認するテストが含まれます。

## Flight 23 の出撃ルールと風景

**1回の出撃で使える自機は1機です。** シールドを失って撃墜されると出撃終了です。**RESTART WAVE 1** またはEnterでスコアと装備を初期化し、Wave 1から出撃します。撃墜されずにプレイを中断した場合の再開方法は[チェックポイント](#チェックポイント)を参照してください。

| Wave | 景観の変更 |
|---|---|
| 1〜6 | 岩棚の広葉樹・針葉樹、草地とつる、海岸の波、崖の縁から広がる滝と白い水しぶき。 |
| 7〜9、13〜14 | 火口と斜面が連続する火山、風でたなびく噴煙、流れる溶岩と冷えた岩盤の亀裂。 |
| 10〜12、15〜16 | 風向きで形の変わる砂丘の稜線、侵食で張り出した砂岩と地層。 |
| 17〜21 | Waveごとに輪郭の違う氷壁、雪庇、流氷、氷床の割れ目とオーロラ。 |
| 22〜24 | 密林の岩棚と滝、赤い砂岩の台地、柱状節理と溶岩の海。 |
| 25〜26 | 隕石のくぼみや隆起した縁、惑星の雲と極地、日食の影と光冠。 |

雲と惑星には複数の形状や質感を使い、峡谷の上り口では地形と衝突判定に同じ断面を使います。樹木・草・水しぶきなどの小物は区画単位でまとめて描画します。

## Flight 22 の回避と反撃

- 自機の近くを通る迫撃弾、ブーメラン弾、分裂後の破片、高速ボルトは、予測通過位置に照準とは別の橙色のマークが出ます。赤に変わるまでに進路を変えるか、ロールで弾き返してください。加減速で予測位置も変わります。
- 分裂時に回避時間を確保できない近距離のクラスター弾は、撃ち落とせる単発のまま飛びます。曲射弾の軌道は経過時間から計算します。
- ロール終了前の75ミリ秒に左右を再入力すると、次のロールを1回だけ予約できます。分岐でもトンネルと同じように横方向の勢いを抑えます。
- リングの支柱を開口部の外へ移し、通過時の目印に橙色の帯を加えました。高速移動中の支柱や敵機との接触はフレーム間の軌跡でも判定します。橋の下側に触れると下へ押し戻されます。
- 分岐では敵の次弾が少し遅くなり、敵機は進路の外へ上昇します。開けた峡谷では頭上にも離脱します。
- Wave 9の潜航時間を短縮しました。Wave 16と21では特殊攻撃後に弱点を狙う時間を延ばし、ボスの次の通常射撃と増援を放熱後にずらしました。Wave 18の第2形態は十字砲火の後、最初に狙った横軸に3発を追加します。斜めに抜けたらすぐに中央へ戻らないのがコツです。

## Flight 21 の速度調整と無線

**⌘ Command** を押すと巡航の最大2.20倍まで加速し、**⌥ Option** を押すと0.42倍まで減速します。通常敵に加え、ボス戦でも相手との距離が変わります。敵機が自分から旋回・離脱することもあります。

- 共有ゲージは毎秒、加速時に30、減速時に23消費します。残量ゼロで即座に巡航へ戻ります。**RELEASE** が出たら加減速の入力を一度すべて離してから押し直してください。満タンになる前でも再使用できます。
- 自然回復の速度はFlight 27で再調整しました。強化による倍率、ゲート通過やリング連続取得による補給は従来どおりです。
- Wave 2の54秒ごろ、VEGAがバレルロールで敵弾を弾く方法を教えます。キーボード、タッチ、ゲームパッドの操作に合わせて英語音声と字幕が変わります。
- 前方に空中の敵が7機以上集まると、KITが「Too many enemies!」と警告します。僚機の救援や操作案内を優先し、編隊が散った後や、直近2 Waveで流した警告は繰り返しません。
- 海面は空と太陽の色を反射し、岩礁の周囲に砕け波が立ちます。峡谷の外側では岩の高さごとに形状と接触範囲が変わります。基地の回転レーダーと対空砲台は複数のステージに登場します。

## Flight 20 の新コースと自然の罠

Corona Engineを倒すと装備を選んで次の空域に入ります。自然の罠は通常敵の射撃とは独立しています。危険な場所には2本の弧が現れ、効果音と画面上部の矢印が回避を促します。接近中はゲートの案内から罠の表示に切り替わります。水色の **CLEAR** が出たら進路を保って通過します。判定は飛行距離に連動するため、早めにブレーキを使うと進路を決める時間が増えます。

| Wave | コース | 操縦のポイント |
|---|---|---|
| 22 | Steam Gardens | 間欠泉の水柱は左右または上に逃げる。滝に挟まれた緑のアーチは低い順に上下を切り返す。 |
| 23 | Pendulum Rise | 岩橋の下では落下点の左右へ抜ける。通過したら機首をすぐに谷底に向け、次の折り返しに備える。 |
| 24 | Cinder Stair | マグマは上空まで届く。左右の噴出口の間を通り、赤い岩棚で一気に上昇する。 |
| 25 | Periapsis Run | 隕石の本体と斜めの尾を見分けて回避する。楕円軌道で動くゲートは少し先の位置を狙う。 |
| 26 | Shadow Spindle | 螺旋トンネルの先でZenith Arkに挑む。両翼の青い反応炉を壊して中央を狙う。PENUMBRAの照準が止まったら斜めへ抜け、十字砲火が終わるまで軸に戻らない。 |

- 間欠泉、崩落岩、マグマ、隕石の直撃で失うHPは順に12、17、19、18。同じ罠には1機につき1回だけ当たります。僚機は通過前に横へ避け、通過後に再びゲートへ整列します。序盤の一部のコースでも小型の罠が登場します。通常敵は、罠の通過と着弾が重なると見込まれるときに高速レール弾の発射を控えます。
- **Kestrel** は急降下しながら翼を畳んで連射します。**Scarab** は左右の装甲を開き、2方向から射線を交差させます。**Nautilus** は回転する翼から螺旋弾を放ち、直射で追撃します。
- 新曲 **Canopy** はWave 22〜23、**Umbra** はWave 24〜26で流れます。最終ボス登場時もUmbraが続きます。
- 罠の軌道と連続衝突判定は `src/world/hazardPath.mjs`、警告と描画は `src/world/hazards.mjs`、景観は `src/world/frontier.mjs`、新型機は `src/refit/frontierFleet.mjs` にあります。再現テストは `node --test tools/tests/frontier.mjs` で実行できます。

## Flight 19 の氷原エリアと僚機の助言

Wave 16で要塞を撃破した後、オーロラの下に残る動力源を追います。

| Wave | コース | 攻略の手がかり |
|---|---|---|
| 17 | Blue Fault | 氷の峡谷で水色のラインに沿って上昇し、右から左へ切り返す。 |
| 18 | Scissor Pass | 左右にずれるゲートの先でSableのNightjarと交戦する。左右の青い砲座を壊し、十字砲火を斜めに抜けて、減速した機体の中央を狙う。 |
| 19 | Glass Helix | 氷のトンネル内で高度を変えながら旋回する。曲がり始める前に減速すると照準を合わせやすい。 |
| 20 | Tidal Locks | 4つのゲートがそれぞれ8の字に動く。次の開口部の移動方向を読み、機体が抜けてから切り返す。 |
| 21 | Solar Chimney | 上昇トンネルを抜け、Corona Engineの回転する青い中継器を破壊する。金色のコアが露出すると楕円軌道を動く。絞り羽根が閉じている間は回避に集中する。再突入の予告方向を確かめ、最後の3連射は上下に回避する。 |

- 赤い **Skate** は旋回しながら翼を開き、左右から時間差で撃ちます。双発の **Weaver** は減速してから、傾きの違う扇状の弾を2回放ちます。
- **⌘ Command** で加速、**⌥ Option** で減速します。⌘を押しながら左右に動いてもロールは発動しません。ロールはQ/Eまたは左右の矢印キーやA/Dの2度押しで行います。macOSの予約ショートカットと重なる場合は、矢印キーとマウス射撃を使えます。
- 英語の無線を22本追加しました。直進したまま被弾したとき、加速中に衝突したとき、壁に続けてぶつかったときには僚機が注意します。ボスの装甲にレーザーを当て続けると、今狙える弱点を教えます。雑談、戦果報告、通常の敵機の発見報告には抽選を入れ、救援、チュートリアル、特殊攻撃の警告を優先します。
- `tools/polar_hardware.py` をBlenderのバックグラウンドモードで実行すると翼・機首・風防・絞り羽根のメッシュを再出力できます。編集用の `tools/polar_hardware.blend` と生成済みメッシュを同梱しています。ゲームの起動にBlenderは不要です。

## チェックポイント

Wave 5・10・15・20・25のクリア時にボーナスを加算して自動保存します。リザルトに **CHECKPOINT SAVED** と次のWave番号が表示されます。ゲームを再度開くかタイトルに戻り、Enterまたはタップで **SELECT SORTIE** を開きます。初回はそのままWave 1が始まります。

| クリアしたWave | 再開地点 |
|---|---|
| 5 | Wave 6 · Needle Eye |
| 10 | Wave 11 · Sun Locks |
| 12 (awaiting payment) | Upgrade selection before Wave 13 |
| 15 | Wave 16 · Crown Ascent |
| 20 | Wave 21 · Solar Chimney |
| 25 | Wave 26 · Shadow Spindle |

- **CONTINUE** は中断した出撃の最新の有効な記録から再開します。クリア前にゲームを閉じるか、ポーズからタイトルに戻ったときに利用できます。最初の保存はWave 5クリア時です。
- **NEW GAME** で新しい出撃を始めると、中断中の記録は消えます。クリア特典の **AFTERBURNER+** もWave 1から始まり、初期装備にボム5発、貫通、プラズマ強化が付きます。
- 撃墜時と最終ボス撃破時に両モードの全チェックポイントを無効にします。ランキング、設定、クリア特典は引き継ぎます。
- 再開時には得点、累積戦績、HP、ブースト、ボム、装備、リングによる最大HP増加、僚機のHPと修理待ちを引き継ぎます。従来の記録も自機1機で再開します。敵と地形はWave冒頭から始まり、レーザーはレベル1に戻ります。

Guests save progress in this browser’s `localStorage`. After sign-in, `PilotSaves` in `src/ui/access.js` stores the latest valid checkpoint on the server. If your account already has a save at Wave 12 or beyond when you sign in at the gate, that save takes priority.

`src/game/checkpoints.js` validates the save format and numeric fields. The server checks the account, purchase and revision. Stale updates from another device return HTTP 409. Defeat or a new flight clears your checkpoint. Your purchase stays with your account. If a save fails, the server keeps the last successful save.

## Flight 17 の無線の間隔

戦闘中は字幕が消えてから次のセリフまで、少なくとも1.2秒空きます。救援要請は待ち列の先頭に入り、画面の警告はすぐに表示されます。Wave 1と2の操作案内16本は、救援が重なった場合も順番に流れます。

撃破報告や雑談は前の通信が終わってから11〜17秒、Wave 1と2では14〜20秒控えます。その後も機会ごとに抽選します。操作案内やボス戦の警告が迫っているときは、入りきらない報告を省きます。最終ボス撃破後の短い掛け合いだけは、ムービー開始に合わせて字幕の間隔を0.25秒にしています。

## Flight 16 の僚機無線

VEGA、NOVA、KITに各28本、合計84本の英語音声を追加しました。通常の10コースに各3本、ボスのいる6コースに各5本の専用無線があります。残り24本はシールド低下と回復、壁への接触、敵弾の反射、5機連続撃破、オーバードライブ、僚機救援後の返答、僚機の損傷に応じて3人が使い分けます。

- Wave 1と2は操作ガイドが優先です。コースを無傷で正確に抜けると、僚機が操縦を褒めたり、緊張が解けて冗談を言ったりします。
- Wave 9と16のボス登場時には僚機同士の掛け合いがあります。攻撃予告、弱点が開く瞬間、最終段階への移行はボスの状態に合わせて知らせます。
- 救援が必要なときは、まず画面に警告が出ます。追手が残っていれば本人が無線で助けを求め、救出後は別の僚機が応じることがあります。退避中の僚機や、危険が過ぎた場面の警告は再生対象から外します。

新規の台本と音声の長さは `src/core/flightLines.mjs`、再生条件と優先順位は `src/core/flightRadio.mjs` にあります。`npm test` で無線の発火条件、字幕とファイルの対応、重複防止を確認できます。

## Flight 15 の操作無線と終盤の攻略

Wave 1では7本、Wave 2では9本の操作無線が入ります。VEGA、NOVA、KITの名前の横に、使用中のキーボード、タッチ操作、ゲームパッドに合わせたヒントが出ます。救援要請が重なったときは、そのあとに操作案内が続きます。

| 操作 | キーボード | タッチ | ゲームパッド |
|---|---|---|---|
| 操縦 | WASDか矢印 | 左スティックをドラッグ | 左スティック |
| レーザー連射 | Space | FIRE | AかRT |
| ロックオン | Cを押して離す | LOCKを押して離す | XかLTを押して離す |
| 敵弾を反射 | ←か→を同じ方向に2回、またはQかE | 左右のROLL | LBかRB |
| 減速と加速 | ⌥ Optionで減速、⌘ Commandで加速 | BRAKE、BOOST | L3かR3で減速、Yで加速 |
| ボムの発射と起爆 | B、もう一度B | BOMBを2回 | B、もう一度B |

VEGAの「Our lasers are magnetic!」は照準補助のヒントです。弱点を正面に捉えて連射を続けると、少し外した弾も目標へ曲がります。壁越しには攻撃できません。狭い通路でロールするときは、機体が横に流れる距離を抑えています。

- **Wave 14**　黒曜石の亀裂が光る二つのゲートは、別々の位相で楕円を描きます。左上のゲートを抜けたら右下へ。ボスの特殊攻撃は発射の1.38秒前から予告されます。
- **Wave 15**　らせん状の光の帯に沿って上昇し、右へ回って出口へ降下します。再進入時には旋回方向も変わります。空母の護衛と挟撃隊が続くのでボムを残しておきましょう。
- **Wave 16**　金色の壁にある上向きの矢印を追い、最後の坂を登ります。ボス戦では通常射撃と輪状弾の間隔が開きます。特殊攻撃の予告は発射の1.34秒前です。放熱中に弱点を狙いましょう。

## Flight 14 のボス戦

ボスの装備が発光すると、発射の1.14〜1.57秒前にボス名の下に技名と回避のヒントが出ます。点線は直進弾の予測射線です。予告開始時の自機の位置が基準なので、線が見えてから移動し、遅れて来る追尾弾にロールを残しましょう。発射後は **VENTING** が反撃の合図です。放熱中は通常レーザーの弱点ダメージが1.75倍になります。放熱時間はWave 16が2.25秒、Wave 21が2.15秒で、その他のボスは1.9秒です。

| Wave | ボスと可動装備 | 特殊攻撃と回避のコツ |
|---|---|---|
| 3 | TEMPEST RAY・左右の水中翼 | **TIDAL FAN** は横に広がるので、上昇か降下で抜ける。後半は両端の魚雷に注意。 |
| 6 | CASCADE WARDEN・双発の水車 | **SLUICE LOCK** は縦の弾列が2回。片側に寄り、次の列を見て横へ抜ける。 |
| 9 | EMBER SERPENT・頭部の可動ひれ | **MAGMA BREATH** は口元から左右へ薙ぎ払う。高さを変え、折り返しの弾列を横切る。 |
| 12 | DREAD SOVEREIGN・左右各4門の電磁砲 | **BATTERY SWEEP** は両舷から時間差で発射する。最初の列を越えたら高度を変える。 |
| 14 | OBSIDIAN MATRIARCH・結晶を埋め込んだ鉤爪 | **ECLIPSE BLOOM** は内側と外側で弾の角度がずれる。斜めに抜けて次の列をかわす。 |
| 16 | RIFT HARBINGER・回転する外輪と装甲板 | **RIFT COLLAPSE** は二重の弾幕。両方の輪が途切れている方向が出口で、次の攻撃では90度回る。 |

ボス戦では僚機が前後の間隔を縮めます。VEGAとKITは左右から弱点を狙い、NOVAは撃ち落とせる誘導弾の迎撃を優先します。大型ボスの装甲に届く前から、正面に捉えた弱点へ照準補助が働きます。初期レーザーでも弱点を狙えば十分なダメージを与えられます。

## Flight 13 の飛行コース

画面上部の矢印に沿って機体を上下左右に動かし、水色の枠の中央を通ります。◎は次の枠と機体がほぼ揃った合図です。横の数字は通過した枠の数と区間の総数です。急な切り返しは手前でブレーキを使い、出口が見えたら加速します。

枠を通ると1か所100点です。区間内の枠をすべて通り、新しい通路の壁や隔壁に接触せずに抜けると **CLEAN RUN** でさらに300点とブースト20を獲得します。同じ障害物をこすり続けても衝突ダメージは1回です。外側を迂回できる区間では、ボーナスを見送って敵機との交戦を優先することもできます。

| Wave | 区間 | 最初の進入時の攻略 |
|---|---|---|
| 1 | Reef Arches | 海上の石門を左、右、左の順に低く抜ける。 |
| 2 | Tidal Tube | トンネルの右上に沿い、後半で左下に降りる。 |
| 3 | Breakwater | 防波堤に沿って段階的に上昇し、海上のボス戦に入る。 |
| 4 | Switchback | 川沿いの狭いS字峡谷で、右に振った直後に左へ切り返す。 |
| 5 | Cascade Vault | 岩窟の天井を避けて水面近くまで降下し、右上の出口へ向かう。 |
| 6 | Needle Eye | 上下に揺れる左下の石門を通り、右上の開口部の動きに合わせて上昇する。 |
| 7 | Lava Steps | 溶岩の段差を越え、いったん降りてからもう一度上昇する。 |
| 8 | Kiln Slalom | 上下する隔壁を左、右、左とかわす。中央の高い開口部から最後の左下へ早めに降りる。 |
| 9 | Fang Pass | 高い岩棚の右側から、左下の谷底へ降りる。 |
| 10 | Wind Cut | 風食峡谷の高い右岸をかすめ、左下へ旋回する。 |
| 11 | Sun Locks | 上下に動く三つのゲートを見ながら、進入速度と高度を合わせる。 |
| 12 | Buried Vault | 砂岩トンネルの高い入口から左下へ潜る。 |
| 13 | Blast Doors | 左右に動く隔壁を抜けながら、高度を上、下、上と変える。 |
| 14 | Obsidian Cut | 楕円を描いて移動する二つのゲートを追い、左上から右下へ切り返して交差射撃をかわす。 |
| 15 | Rift Spiral | 左壁に沿って上昇し、上部から右へ回って低い出口を抜ける。 |
| 16 | Crown Ascent | 左右に曲がる上りトンネルを抜けて、Rift Harbingerと交戦する。 |

通常Waveでは飛行区間の間に戦闘空域と岩稜の分岐が入り、再登場する飛行区間では左右や高度が変化します。ボスWaveの専用区間は戦闘前の1回です。ボスとライバルの出現時には専用区間を終了します。

### 峡谷・トンネルでの交戦と無線

- 峡谷では岩の層や滝、溶岩が流れる岩棚を目印にできます。トンネルでは発光する誘導灯と次の開口部を見てください。出入口が同じ高さでも、途中で天井が低くなったり、床がせり上がったりします。
- 迎撃隊は入口までの距離に応じて順に出現します。Waveごとに機種と間隔が変わり、左右に散開したり、谷底から急上昇したり、らせん状に接近したりします。敵機を追って急旋回する前に、次の枠の位置を確認してください。
- VEGA、NOVA、KITは狭い区間で前後に間隔を取り、翼端と機首が壁に触れないよう進路を選びます。射線が壁で遮られている間は射撃を控え、開けた空域ではそれぞれの哨戒に戻ります。
- 3人の英語無線は操作案内16項目の機器別収録を含めて全224本です。各Waveの進入時には攻略のヒントを、戦闘中は援護や救援、復帰の状況を字幕と声で知らせます。無線中はBGMと効果音が小さくなり、ポーズ中は声も止まります。

### 戦闘とアイテム

- 自機と僚機のレーザー、敵弾は1フレームの移動経路で壁との接触を判定します。通常の飛行敵と自機の接触は胴体を基準に判定し、かすった場合のダメージを抑えています。
- レーザーは上級ルートを含め、毎Waveレベル1で開始します。オーバードライブは終了し、選択した機体改修とレーザーの強化上限は残ります。
- 自機・僚機の撃破数に加算される敵1機につき1回抽選し、当選時はアイテムを1個落とします。ドロップ率はWave 1の30%から毎Wave 1ポイントずつ下がり、Wave 13で18%、Wave 16以降は15%です。敵種と編隊全滅は中身に影響します。固定配置のアイテムと全滅時の得点は独立しています。
- 通常敵の再装填速度は開けた場所で1.20〜1.36倍です。狭い通路ではそこから14%下がります。通路の出口で増援と待ち伏せが重ならないよう出現間隔を調整し、至近距離からの追撃を抑えています。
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

- `src/world/course.mjs` に全26 Waveの経路、可動ゲート、判定、得点を定義しています。`src/world/courseMesh.mjs` は同じ断面から岩壁、天井、支柱、発光レールを生成します。僚機とリング列もこの経路を参照します。
- `npm test` は通常、ブースト、ブレーキの各速度で計180通りの通過を検証します。ブラウザで確認するときは、Wave 11と13でゲートが動いても誘導灯がずれないこと、Wave 15で曲がり角の向こうの敵がロック対象から外れることを確認します。

- Blenderの編集用データは `tools/flight_hardware.blend`、ゲーム用モデルは `assets/models/flight_hardware.glb` です。`tools/flight_hardware.py` から両方を生成できます。自機・僚機の尾翼は操縦に、敵機の照準器は発射予兆に、ボスの回転機構は弱点の損傷に連動します。最終ボスの外周が開き、熱源が橙色になったら特殊攻撃に備えてください。
- 自機は半径2.3、Z座標は−20で固定です。追尾カメラは通常時に機体の後方30、上方4.8、垂直視野角65度です。岩峰の中心は地形の曲線に沿って移動し、金色と水色のゲートは中心から左右に45と46離れています。岩峰は最高88、飛行上限は峡谷と火山で118、海と砂漠で124です。
- 岩と当たり判定は同じ断面から生成します。ブースト中もゲート面を横切った位置で得点を判定します。`npm test` で全ゾーンの通路幅、二重加点の防止、メッシュ、爆発の再利用を検証できます。ブラウザでは通常・ブースト飛行で両方のルートと上空を試し、Wave 16で特殊攻撃の予兆が終わると外周が閉じることを確認します。

## エンディングと動画配信

最終Wave 26でZenith Arkを撃破したときだけ、撃破演出中に動画を先読みし、クリア記録を保存してから全画面で再生します。音声付きで自動再生できない場合は **Tap for sound**、無音でも再生できない場合は **Tap to play** を押してください。ブラウザが自動で全画面に切り替えられない場合は、表示領域いっぱいに映像を収めます。対応端末では全画面ボタンも使えます。

再生開始から1.2秒後に **Skip** が有効になります。続けて0.4〜3秒以内に **Confirm skip** を押すとデブリーフへ移ります。Escキーとゲームパッドのポーズボタンも同じ操作です。動画を読めない場合や、画面を開いたまま再生が12秒間停止した場合も、結果画面に進みます。

With a purchased session, `GET /api/media` accepts a single byte range and returns HTTP 206, or 416 for an invalid range. HEAD is supported. Guests receive 401 and accounts without a purchase receive 403. The bundled fallback has the same restrictions.

ManusのWebプロジェクトでサーバーに`MANUS_API_URL`と`MANUS_API_KEY`が設定されていると、動画の初回リクエスト時にファイル内容から決まるキーの存在を調べ、未登録時に同梱MP4を署名付きPUTで登録します。署名付きGETのURLはサーバー内だけで更新します。レスポンスの`X-Media-Source`はManus配信時に`manus`、未設定時、登録中、配信元の障害時には`bundled`です。実環境とは独立して、テストは署名とストレージを模擬します。

## 操作方法

| 操作 | キーボード | ポインタ／タッチ |
|---|---|---|
| 移動 | `WASD` または矢印キー | マウス移動またはタッチ操作 |
| 通常射撃 | `Space` | 左クリック／タップ長押し |
| ロックオンミサイル | `C` | 右クリック長押し後に離す |
| バレルロール | `Q` / `E`、または左右の矢印キーかA/Dを2回押す | 画面操作に対応 |
| ブースト／ブレーキ | `⌘ Command` / `⌥ Option` | 画面操作に対応 |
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
| 15–16 | Rift Citadel | Dune Seaの要塞を攻め、動力源を追跡。 |
| 17–21 | Aurora Shelf | 氷の峡谷、可動ゲート、Sableとの空戦、Corona Engineとの戦闘。 |
| 22 | Verdant Caldera | 熱帯雨林の樹冠、滝と間欠泉、Kestrelの急降下。 |
| 23 | Ochre Cathedrals | 地層の露出した峡谷、岩橋からの落石、Scarabの挟撃。 |
| 24 | Sulfur Sea | マグマの噴流、六角柱状の玄武岩、溶岩流。 |
| 25 | Periapsis | 惑星を背にした小惑星帯、隕石と可動ゲート、Nautilusの螺旋弾。 |
| 26 | Eclipse Terminus | 日食とコロナ、軌道上でのZenith Arkとの最終決戦。 |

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
| 僚機の英語無線 | OpenAI Soundで生成した3人分の声に無線風の音響処理を適用 | `src/core/radio.mjs`、`assets/audio/squad/` |
| その他の音声 | プロジェクト同梱アセットおよびコード生成音声 | `ASSET_SOURCES_V26.md`、`assets/audio/` |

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
