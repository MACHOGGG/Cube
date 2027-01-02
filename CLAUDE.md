# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## ⚠️ 先读这一条：推送 = 上线

`claude/fangtang-game-web-app-xbecza` **就是 Vercel 的生产分支**。推上去几十秒后
play-slides.com 就变了，没有预发环境，没有中间确认。所以：

> **第 20 推（2026-10-03）之后**：CI 多了一个 `promote` job——`check` 和 `browser` 两条都绿了，
> 它才把这一次提交快进到 `production` 分支。玩家在 Vercel 把 Branch Tracking 改成 `production`
> **之后**，推这个分支就不再直接上线（线上永远是最近一次 CI 全绿的那一版）；**改之前仍然是
> 推送 = 上线**。改没改，看 Vercel 项目 Settings → Environments → Production。
>
> **10-09 方案 7-0 起**：promote 推 `production` 用玩家建的 **`PROMOTE_TOKEN`**（仓库 Actions 的
> Secrets 里，细粒度令牌，一年有效；原先用自带的 `GITHUB_TOKEN`，凡是这一推改过 `ci.yml` 就被
> GitHub 拒）。没填就 promote 当场红、写明「玩家尚未设置 PROMOTE_TOKEN」，不退回去用旧令牌。
> **切 Branch Tracking 的顺序不能反**：promote 先真绿一次（`production` 确实收到了那一推），再去
> Vercel 改——反过来的话，线上会停在一个没被这套流程验过的旧提交上。
> **promote 第一次真绿是 2026-10-09，提交 `da9c2b0`**（玩家给令牌补上写权限之后，重跑那一次 CI 的
> promote，`production` 从 `7d38483` 快进到它；下一推 `20391e1` 改了 `ci.yml`，它自己的 promote 也绿）。
>
> - **紧急上线**：GitHub → Actions → CI → Run workflow，分支选开发分支，勾 `skip_browser`。浏览器那
>   一批整条跳过，`check` 绿了就推。只在等不了浏览器那一批的时候用。
> - **线上已经是坏版本**：不经过 CI，到 Vercel 项目的 Deployments 里对上一个好的生产部署点
>   **Instant Rollback**，一键退回（Hobby 档只能退到上一个生产部署）。退回之后 Vercel 会暂停把新的
>   生产部署自动挂上域名，修好之后要在 Vercel 里撤销那次回滚或手动 Promote（以 Vercel 文档为准）。

- 推之前把相关的门跑完（见下面《检查门》）。
- `vercel.json` 是**按 schema 校验**的：多一个它不认识的顶层字段（比如想写个
  `"//comment"` 当注释）会让**整份配置作废**，部署直接失败，报
  "Configuration error: couldn't load a valid project configuration"。JSON 里
  不要写注释。
- 构建脚本用到的东西必须是 `package.json` 里**声明过**的依赖。搭 vite 的便车
  （靠 npm 把传递依赖平铺到 node_modules 顶层）在本地能跑，在 Vercel 上按
  lockfile 装的时候会掉。

## 这是什么

「Slides」（方糖）——一个滑动拼色块的解谜游戏。一份 `src/` 出三个端：

| 端 | 入口 | 说明 |
| --- | --- | --- |
| 网页 / iOS | `index.html` + `src/` | play-slides.com，Capacitor 打包成 iOS app |
| 小红书小工具 | `xhs/` | 复用 `src/`，但**必须跑在 Chrome 61 上**，有一整套降级层 |
| 微信小游戏 | `wxgame/` | 独立骨架，只做方块和小球，暂停中 |

另有两样**不属于 Slides 的**静态页，**主菜单上都没有入口，只能自己输入网址**（站长 2026-12-27 撤了《更多游戏》那一栏；都见下面
《更多游戏》那两节）：

- `public/jigsaw/`（play-slides.com/jigsaw/）——**2026-12-27 起是 JigDrop（暂名）网页模拟**，站长要做成 App 的一款关卡制拼图，
  几个文件 + 每章一份 JSON（12-29 起第 2 版，十二章各十关）；
- `public/jigsaw-old/index.html`（/jigsaw-old/）——原来 /jigsaw/ 上那张拼图测试页，原样挪过来存着。

## 命令

```bash
npm run dev          # vite 开发服务器（不带 api/）
npm run build        # tsc -b && vite build && 法务静态页（build-legal：现在只有隐私政策一张）&& dist/version.json（build-version：构建哈希 + 更新说明编号）
npm run typecheck    # 只验类型。**管不到 `xhs/`**——那一端走 xhs/tsconfig.json
npx tsc -p xhs/tsconfig.json   # 小红书端的类型（npm run build:xhs 开头也跑它）

# 网页端要跑 api/ 的时候（多人小屋、兑换码、登录都要）
node scripts/dev-server.mjs 8815 dist    # 内置 api/ + 内存版 store
node scripts/check-<名字>.mjs http://localhost:8815/

# 小红书端
npm run preview:xhs
npm run check:xhs:all   # 先 npm run build、build:xhs、出预览页，再串六道门：vsweb story oldkernel oldcss pickup submit
```

**大更新**（玩家看得见的新东西）同一推把 `src/changelog.ts` 的 `RELEASE` 加一，并在 `CHANGELOG` 里写这一号的
四语一句（简繁 ≤12 字、英 ≤40、法 ≤48，`check-new-version` 量）；改 bug、动样式不加。`build-version.mjs` 把它和构建
哈希写进 `/version.json`，还开着旧页面的人据此在主菜单看到「有新版本」那张卡。

**小红书产物是提交进仓库的**（`public/xhs/` 整个目录和 `xhs/slides-minitool.zip`，`npm run build:xhs` 出）。zip 每
出一次字节都不同，app.js 是一行几十万字的压缩代码，所以两条分支各自出过包、合并时这两样**一定冲突**，手工合并合不出
对的东西。**冲突时不要手工合并**：随便取一边（`git checkout --ours -- public/xhs xhs/slides-minitool.zip`），合完源码
之后重新 `npm run build:xhs`，把 `public/xhs/` 和 zip 整份提交。CI『小红书产物必须能由源码重现』会拦下没重出的那一份。

`scripts/dev-server.mjs` 自己设 `ALLOW_MEMORY_STORE=1`，所以小屋和兑换码活在
这个进程的内存里，进程一关就没了。它还种四张测试兑换码：`TESTMONTH` /
`TESTYEAR` / `TESTHALF` / `TESTLIFE`。

## 检查门（`scripts/check-*.mjs`）

没有 npm test，也没有测试框架。**这些门就是这个项目的测试**，每个门盯着一件
具体的、真出过的事故。写完改动挑相关的跑，别全跑（全跑要一小时以上）。

数目这里不写：它一直在涨，写下来的那个数过几天就是错的（这儿原先写着 137，2026-10-08
数的时候已经 185 了）。要用就当场数：`ls scripts/check-*.mjs | wc -l`，小红书那一版专用的
另在 `ls xhs/check-*.mjs`。

三类，跑法不同：

```bash
# ① 独立跑，什么都不用起
node scripts/check-scoring.mjs /tmp/scoring.mjs     # 先 esbuild 打包被测模块，见 ci.yml
node scripts/check-css-fallbacks.mjs                # 注意：它收目录，不收 URL

# ② 直接跑 api/ 那几个模块，不用起服务器（脚本自己设 ALLOW_MEMORY_STORE）
node scripts/check-entitlement.mjs

# ③ 要 dev-server（多数还要 Chromium）
node scripts/dev-server.mjs 8816 dist &
node scripts/check-multiplayer.mjs http://localhost:8816/
```

**门里交卷，明细用 `scripts/lib/fakeRun.mjs` 拼**（10-11 A-3 起）：服务器对每一局对一遍账，只填
`{ shapeId, totalScore }` 几位的局一律当成缺字段的旧客户端、不上榜——量榜的门会在一张空榜上「全绿」或者
红一片。`fillRun(mode, score, 门自己写的那几位)` 拼一份对得上账的，门写的盖在上面。`scripts/lib/boardFacts.mjs`
从棋盘源码推出 N / d / Lmax / par 和老虎机、无限反转的上界，给 `check-scores-guard` 对服务器那张手抄表。

CI（`.github/workflows/ci.yml`）是**并行的 `check` 和 `browser`**（外加两条都绿之后才跑的 `promote`，见文件头）：

- `check` —— 第 ①② 类里跑得快的那一批。这一条的节奏不许被拖慢（等得久的检查最后
  一定会被人跳过）。
  **里头有一步要起 dev-server**（「注册 → 登录 → 终身授予」，端口 8993），它不开浏览
  器，所以留在这一条里。⚠️ 起完之后那句探活要探 **/**，不要探某个接口：原先探的是
  `/api/slots`，而那个接口随名额一起删了（E39），于是 `curl -sf` 永远 404、循环空等 30
  秒、后面那句硬探必败——**整步在跑到被测的那个门之前就红了，而它红了一个多月没人发现**。
- `browser` —— 装 Chromium、起 dev-server 的那一批（主菜单那几屏、棋子在不在底板里、
  两扇窗的三态、结算弹窗、电脑端那几页……，**连小红书的 `check-oldcss` 和 `check-oldkernel`**）。
  数目在涨，**别在这儿抄名单**：清单、每一道为什么在那儿、分在哪一片，都在
  **`scripts/ci-browser.mjs`**（10-09 方案 7-0 起；原先写在 ci.yml 一步一道，串着跑六七十分钟）。
  ci.yml 里它是一个**矩阵**，十二片并行（10-15 补充 S10 起多了一片 f，10-18 补充 T3 起又多了一片 g，10-31 方案推12 起又多了一片 h，推15 起又多了一片 i，12-29 JigDrop 第 8–12 章起又多了一片 j），十五分钟上下；一片里的门全跑完再报哪几道红，不再一道红
  了后面全跳过。每一道都是真的拦下过回归的。
  一门一台服务器、一人一个端口，起完问 `/` 等它真的起来（盲等固定秒数在 CI 上会出偶发红，
  而偶发红最后一定会被人加 `continue-on-error`），跑完按 PID 关掉。
  **本地跑**：`npm run build` 之后 `node scripts/ci-browser.mjs <片名|all> [关键字]`，
  `--list` 看每片几道、多久。**加一道门**：在 GATES 里加一项（自己的端口、`secs` 先估一个），
  `--list` 看哪片最轻就放哪片；片名、端口、矩阵对不对得上，`check-ci-browser` 在 check 那一条里先验。

要等真实超时的（`check-room-total` 那种 sleep 95 秒的）仍然只在本地手跑。

**`scripts/check-residue-live.mjs` 要的是 `npx vite` 的开发服务器，不是 `dist`**，所以它也
只能手跑（CI 里那几道浏览器门起的都是 `node scripts/dev-server.mjs … dist`）。它手摆一副残
局，量「该结算的真的结算了、该活的没被掐掉」——手摆那个入口藏在 `import.meta.env.DEV` 后
面，正式包里整段被摇掉（见 `src/engine/devDeal.ts`：一个能手摆盘面的入口在线上等于一个作
弊器，而排行榜是真的）。

```bash
npx vite --port 8951 --strictPort &
node scripts/check-residue-live.mjs http://localhost:8951/
```

**`scripts/check-erosion-live.mjs` 同理**（10-09 补充方案 6-3）：手摆两副方块，再用 `slides.devErosion`
让这一局开局先扣掉几段（同样藏在 `import.meta.env.DEV` 后面，engine/devDeal.ts），直接从「再翻两枚
就到 1 枚」「再翻一枚就到 1×3」开始滑一步，量「降级那一下全盘重找」：解锁 1×1 后场上色块数 = 0、现成
的 1×3 当场结算、分数一枚 +2。同一台 vite 服务器就能跑（`node scripts/check-erosion-live.mjs
http://localhost:8951/`）。

**`scripts/bot-selfcheck.mjs` 是自检机器人，也只在本地手跑。** 它真开一局、真滑，用
一步贪心（要看第二层）一直打到这一局自己收场，只读屏幕上有的东西（每一枚的位置 / 面 /
颜色、HUD 那一块画着几枚、分数、结算页写了什么）——**不认几何、不靠 data-id**：线是从
画面上按「垂距在半个格子之内」取的，所以换一副新棋盘进来它一个字都不用改（`data-id`
只有方块挂，别的五副都没有，靠它学置换的那一版在小球上全程瞎走）。

```bash
node scripts/dev-server.mjs 8971 dist &
node scripts/bot-selfcheck.mjs http://localhost:8971/                     # 抽检：两副各两局
node scripts/bot-selfcheck.mjs http://localhost:8971/ --soak              # 方案那一档：每副 20 局
node scripts/bot-selfcheck.mjs http://localhost:8971/ --boards=经典小球 --runs=1 --budget=200
BOT_DEBUG=1 …    # 每一手印一行；BOT_DEBUG2=1 印「以为要得分、实际没得」的那几格
```

硬断言（这个数在涨，照文件头读）：结束时盘上不该还摆着一个得分组（H1）、不该卡死
（H2）、段数只减不增（降级那一拍除外，H3）、炸弹拆一枚就 +2 分并熄一段（H4）、图案块画
的枚数对得上累计翻面数（H5）、降级那一下真的冒了那句话而且摆得下（H6）、图案到了 1 枚之后
盘上一枚色块都不剩（H8，10-09 补充方案 6-3）、**每隔 8 手量一
次「每一枚都还在底板里」和「按哪一枚就抓到哪一枚」（H7）**——后面这一条是第 6 推「消除之
后剩下的部分整体放大」带来的：放大是算出来的，而拖拽那头量的是「落点换算成行列」，两头有
一处没跟上，屏幕上就是「这游戏点不准」，而且不报任何错。**「图案真的降到 1 枚」只在
`--soak` 断言**：阶梯第一级就有三十几段，降一级要先翻掉三十几枚，而机器人每十步左右才
翻一枚、还很看开局那副牌——同样 300 步，有一局降到 1 枚，有一局一级都没降。骑在边界上
的断言就是偶发红。一步约 0.48 秒（它自己开 reduced-motion），六副打满一个多小时，所以
不进 CI。

**CI 之外那一批要开浏览器的没有脚本串起来**（CI 里那一批是 `node scripts/ci-browser.mjs all`），
全靠手跑（例如 `check-coach-anim`：教学呼吸灯在浏览器里实际生效的动画名、减弱动态效果时的静止光晕；`check-flip-batch`）。CI 里那一批也值得推之前先在本地跑相关的那一道——比如改了主菜单的摆位、图标尺寸、
style.css 里任何一条 `.mode-axis` 的规则，**或者 `src/engine/axisMotion.ts` / `modeAxis.ts`
里任何一个跟手感有关的数**，先跑这一道（它在 CI 的 i 片里，等 CI 告诉你要十几分钟；11-01 推15A 加了触屏慢拖那一节，从 b 片挪过去）：

```bash
node scripts/dev-server.mjs 8958 dist &
node scripts/check-mode-axis.mjs http://localhost:8958/
```

（`engine/axisMotion.ts` 那几个纯函数另有一道不开浏览器的门，已经在 CI 里：
`npx esbuild src/engine/axisMotion.ts --bundle --format=esm --outfile=/tmp/axismotion.mjs`
＋ `check-axis-motion.mjs`。它量的是「帧率无关」——同一段真实时间，30Hz 和
120Hz 要追到同一处。那种毛病不白屏也不报错，只是每台机器手感不一样。）

**轴上那几十个手感数字可以在运行时覆盖**，不用重新构建：

```js
localStorage['slides.axisTune'] = '{"gain":1.2,"slowK":0.5}'   // 刷新生效
```

键名和调参模拟台导出的那份 JSON 完全一致（见 `src/engine/axisTune.ts` 里那张表，每个
键都有上下界）。**`slides.axisTune` 是 dev 调参用的，发版不依赖它**：正式包里没有这个
键，每个值都回默认常量，行为和写死一个字不差。玩家在模拟台上调定一组值之后，那份
JSON 原样贴进来就能在真机上复核。

它第 9 节量的是「每张图多大、有没有溢出格子、有没有歪」，并且把十三张卡的尺寸
打成一张表随门输出——炸弹那张被撑开的 bug 玩家报过两轮、修好过一次、又回来过，
从前一直没有门守着。

**已知例外（待修，站长 2026-10-31 定）**：`check-end-design` ⑤ 横屏「头一局」（头一回出综合得分、带「综合得分是怎么来的」
那一句）有 8 组装不下——812×375 英法、740×360 四种语言、667×375 英法，差 8–27px。推14 给那一句加了九折那半句，多折一行；
剩色块的那一局已经不讲那一句（留到下一局，`gameController.ts` 的 `teachTotal`），剩下这 8 组门里记在 `KNOWN_SQUEEZE`，照量、
只报不判。修好（缩那一句、或者横屏结算窗改版，等站长定）之后从 `KNOWN_SQUEEZE` 里拿掉、删这一段。

**已知例外（待修，站长 2026-11-01 定）**：`check-coach-budget` ①「每一段 coach-search ≤ 8ms（CPU 降速 6 倍）」建门那一跑就过不了
——800 来段里十来段超，最长 19.9–21.0ms，中位 3.4ms，三成是某一次搜索的头一段（开头准备那一步在头一次让出之前），另外几段在
搜索中间、原因没查实（回收内存，还是个别盘面特别贵）。门线没动、照量，只报不判（那一行打「待修」）；② 每一步多久亮灯照判。
查清、修好之后把那一行换回判红，删这一段。

**跑门时的五个坑**（都真的坑过人）：

- **兑换码在一个 dev-server 进程里只能用一次。** 两个都要兑码的门跑在同一台
  服务器上，第二个会莫名其妙红。**一个门一台新服务器。**
- **`check-room-total` 故意 sleep 95 秒**（`ABSENT_MS` 是 90 秒，等不满进不了
  被测的那条路）。它不是卡住了。
- **绝对不要用 `pkill -f`** 去关 dev-server——它会连 Bash 工具自己的 shell 一起
  杀掉（exit 144）。用 python 起进程再 `terminate()`，或者换个端口。
- **门里预设 `slides_tutorial_seen` 会把头一局那块教学条整个关掉。** 不是 bug：
  `engine/firstPlay.ts` 的 `firstTimeIn` 先问 `playedBefore`，而方块/小球那两条认的
  正是这把**旧钥匙**（那段分镜动画从前是进这个玩法的必经之路，看过就等于打开过）。
  预设它本来是为了跳过分镜，可分镜从 2026-09 起就不自动弹了（main.ts 的 showGame），
  于是这个预设如今只剩副作用：它悄悄关掉被测的那样东西，而屏幕上什么都不报。要验头
  一局那条路（教学条、右栏、`has-coach`），**什么键都别预设**。
- **改完 `xhs/src/baseline.css` 只跑 `npm run build:xhs`，`xhs/preview.html`
  不会跟着重出。** 它由 `node xhs/preview.mjs` 单独生成，而且在 .gitignore
  里，所以工作区里躺着的是**上一次**那一份——打开一看「改动没生效」，其实
  `dist/app.js` 里早就有了。**改完 CSS 要看效果，跑 `npm run preview:xhs`**
  （出包和出预览两步已经串在一条脚本里）。
  **门这一头已经不用操心了**：`check-oldkernel` / `check-oldcss` / `check-story` /
  `check-vsweb` / `check-pickup` 五道开头各调一次 `xhs/ensurePreview.mjs`——预览页比 `src/`、
  `xhs/src/`、两个生成脚本里任何一样旧，就自己重出一次（约 5 秒）并打印一行。
  自动重出而不是报错退出：这个文件从不提交，门自己保证它是新的没有副作用。
  （`check-profile` 还没接，它连自己的 npm 脚本都没有——手跑它之前先
  `npm run preview:xhs`。）
  （`check:xhs` / `check:vsweb` / `check:story` 也已经串好，不用补；`check-pickup`
  串在 `check:xhs:all` 里，单跑它不用先出包（它自己调 ensurePreview）；单跑
  `build:xhs` 和 `check:submit` 没有串，`check-profile` 连自己的 npm 脚本都
  没有——手跑它之前先 `npm run preview:xhs`。）

Playwright 的浏览器在 `/opt/pw-browsers/chromium`（`executablePath` 要写这个），
不要跑 `playwright install`。

**这个路径写死在一百多个脚本里**（门约 100 道，数会涨，要用当场 `grep -rl /opt/pw-browsers scripts xhs tools | wc -l`），而它只在开发容器里成立。GitHub 的 runner 上
`playwright install` 装到 `~/.cache/ms-playwright/…`，所以 `browser` 那一条 CI **从建起来
那天到 2026-10-01 一直整条红**：第一道门 1 秒就
`Failed to launch chromium because executable doesn't exist`，后面二十来道全被跳过——一条
跑不起来的流水线看着像在守着，其实一行代码都没验过。现在 ci.yml 里有一步把那个路径做出来
（装完之后 `ln -s` 到 `playwright` 自己报的 `executablePath()`，再真启一次确认），所以两边
都认。要彻底不依赖它，得抽一个 `scripts/pwChromium.mjs`（现在还没有这个文件）让这些脚本 import 它——还没做。

## 架构：需要读好几个文件才看得出来的那些

### 六副棋盘，一个循环

`src/shapes/` 下六个玩法文件（`square` `squareDiamond` `circle` `circleHex`
`circleSeven` `triangle`）各自导出一个 `create<X>Game()` 工厂，全部实现
`src/shapes/types.ts` 里同一份 `ShapeGameOpts` 契约；同一个目录里还有 `registry.ts`（下一节那张
查表）。**`src/engine/gameController.ts` 是唯一那个游戏循环**，六副棋盘共用它。
（原先是八副：《侵蚀阶梯》v1.2 PR-6 删了原《三角》整块大三角和 V 形三角两副。）

所以「加一个玩法」多半**不是写新游戏**，而是给 `ShapeGameOpts` 传个选项：
`timeLimitSec`（计时）、`bomb`（炸弹）、`targets`（老虎机换得分图案）、
`flip`（无限反转）、`practice`（原是小屋等待页的练习盘，2026-10 拿掉了；目前无调用者，待删）、`coach`（头一局的教学条）。

### 家族和规则：棋盘自己声明，一处查表

每副棋盘在自己的 `card` 里声明两位（`ShapeCardMeta`，**必填**——少填一副
`npm run typecheck` 当场编译不过）：

- **`family`** —— 长得像哪一族（`square` / `circle` / `triangle`）。老虎机挑图案、
  教学配图按它。
- **`ruleShape`** —— 规则按哪一套讲（多一个 `squareDiamond`）。《怎么玩》第 4 条按它。

查表在 `src/shapes/registry.ts`：`cardOf(id)`（**查不到就抛**，给我们自己的 id 用）、
`cardOrNull(id)`（给服务器发来的 mode、存档里的旧 id 用，查不到回 undefined）、
`familyFromName(name)`（小屋那一局的 mode 在老虎机那一档就是族名本身）。
**表由 `main.ts` 调 `registerCards` 注册**，不是 registry 自己 import 六个工厂——六副
棋盘都 import `gameShell`，而 gameShell 要用 `cardOf`，反过来 import 就成环，那张表会
在第一次被查的时候还是空的。

**从前这件事是猜出来的，而且猜错不报错。** 四处各按 id 前缀猜一遍
（`familyOf` / `rulesShapeOf` / `tutorialFamilyOf` / `slotFamilyOf`，另有
`tipShape` 和 `homeIcons.ts` 的 `gameIcon` 两处），对不认识的 id 给出**三种不同的静默
默认值**（`'square'` / `null` / `'triangle'`）：下一副新棋盘只要 id 不以 square /
circle / triangle 开头，就会在三个地方被分进三个不同的家族——老虎机转错族的图案、
《怎么玩》念错那一条、教学配图配错一族，三样各错各的，屏幕上看不出是同一个原因。
（`gameIcon` 有意留着猜：它收的是服务器发来的 mode，猜错只影响摆哪张图标，而且必须
容得下脏数据。）

**两个陷阱还在，只是不再咬人：**

- `main.ts` 里 `const triangleBigGame = createTriangleGame()`——两个三角文件在
  2026-09 对调过内容，`shapes/triangle.ts` 里画的是六边蜂窝、card id 是 `triangleBig`，
  **文件名和 id 对不上**（另一副三角 PR-6 删了，只剩这一副）。认 id，不认文件名。现在家族
  由棋盘自己说，和「两个 id 恰好都以 triangle 开头」这个巧合无关。
- **家族 ≠ 规则**：`squareDiamond` 长得是方块（`family: 'square'`），消行行为却像小球/
  三角——最少 3 个、原地留空位（`ruleShape: 'squareDiamond'`）。这两位在那个文件里
  故意不一样，旁边写着为什么。

门：`scripts/check-shape-registry.mjs`（读源码、不打包，已在 CI 里）——钉住那张表、
钉住菱形方块那一对故意的不同，并且不许那四处再回去按前缀猜。

### 权益：三种身份，一处判定

「这个人是不是 Slides 天才」有三条来路，判定只写一遍：

- **`api/_entitlement.js`** —— `resolveEntitlement()`（登录/解锁都走它）和
  `isGenius()`（开小屋、看排行榜都问它）。
  - 内部码：权益记在我们自己的库里（`account.until`）。
  - 刷卡订阅：**本地不存到期日**，每次去问 Creem。
  - 商店收据：**目前一律不信**（还没接苹果/谷歌的收据校验，商店版也没上线）。
- **铁律：邮箱地址本身不是证据。** 它印在收据上，谁都知道得到。每条会放行的路
  都要先拿令牌证明「这个邮箱是打请求这个人的」。
- 客户端那份缓存在 `src/engine/subscription.ts`，`isGenius()` 是同步的、可以在
  渲染里调。
- **「登着」和「是天才」是两件事，别拿一个当另一个。** 订阅过期的人照样是他自
  己账号的主人（云端战绩、别人寄给他的内部码都在里面），照样该登得进来、改得
  了密码、兑得了码——只是没有权限而已。所以入口问的是 `signedInEmail()`，能不
  能玩才问 `isGenius()`。这两个混用过一次，代价是玩家进不去自己的账号。

### 邮箱 = 账号身份，所以换邮箱是搬家

账号存在 `acct:<邮箱>` 底下，云端战绩（`stats:` `runs:`）和排行榜上的**成员名**
也都是这个地址。所以 `api/email.js` 的换邮箱要把这几样一起挪：账号 → 战绩 →
每一张他上过的榜（`scores.js` 的 `renameScoreOwner`，钥匙归谁谁搬）。两条规矩：

- **码寄给新地址**，不是现在这个——谁收得到，那个地址就是谁的。少了这一步，打
  错一个字母就把自己关在门外，还能把账号停在别人的地址上。
- **先在新地址写齐，最后才拆旧地址。** 中间摔了，他的东西在两个地址底下各有一
  份（多一份，不好看，但一分没丢）；反过来先删就可能什么都不剩。

### 卖价：先问在哪个柜台

`src/engine/channel.ts` 的 `salesChannel()` 读 `window.Capacitor` 判断
web / ios / android。`src/engine/pricing.ts` 的 `plans()` **只返回一份价目表，
从不返回两份**——网页端看不到人民币价，App 端看不到美元价。任何要印价格的地方
都从这儿走。

**当前只有网页端的两个美元价是实施了的**（US$1.99/月、US$4.99/年，Creem 收
款）。商店渠道还没上线，法务文本里**不要写任何未实施的定价**。

### 竞赛屋：同一间小屋的两个档

`api/room.js` 一间屋开出来的那一刻定死两样，之后都跟着这间屋走（不跟着常数走）：

- **`meta.seats`** —— 几把椅子。普通屋 8（`OPEN_SEATS`），竞赛屋 **21**
  （`CONTEST_SEATS`）。问的地方只有 `seatsFor()` 一处；请求里塞 `seats` 不管用。
  21 而不是 20：玩家拍的板是「要 20 名选手（连主持人 21 人）」——主持人不参赛，但
  座位就是身份（`s:0…s:N-1` 原子占位），他也要占一把。`ROOM_CAPACITY` 跟着到 21，
  不抬它 `seatsFor` 会把 21 夹回去。
- **`meta.contest`** —— 开屋的人**不参赛**（玩家 2026-09：「上限 20 人、发起人不
  参加游戏单独看到实时榜单情况」）。判定只写一遍：`isSpectator(meta, playerId)`。
- 屏幕上那个「几/几」由服务器算好送来（`playersIn` / `playerSeats`）：**竞赛屋数的
  是选手，不是椅子**。照椅子数会写成「21/21」，而那行小字写的是「最多 20 人」——两个
  数对不上就是「意料之外的界面」。

「主持人不参赛」听着像界面规矩，其实是服务端三件事，少一件就出事：

- **这一局不等他**（`roundOver` 跳过他）。他那台设备坐在实时榜单上，永远不会交
  卷——算进去的话，屋里所有人交完卷都要干等满 `ABSENT_MS`（90 秒）。
- **账上不能有他**（两处记账循环都跳过他）。榜单那台设备每次轮询都「交一次卷」
  （客户端的 sitOut），不拦的话那些 0 分会一局一局记进 `total`/`rounds`，最后那张
  竞赛排名图上多一个打了十局全是 0 的人。
- **两个人才算一场比赛**（开局那道门槛问 `playerCount`，不是 `seatCount`）。

客户端那一半：`#mpContest` 那颗键 → `createRoom(…, contest)` → 主持人那台设备在
`ui/multiplayer.ts` 的轮询里被拦在「开棋盘」之前，改坐到 `sideline` 那一屏
（和中途进来的人同一张脸），榜上藏掉他自己（`showWaitPanel` 的 `hideId`），
那张要发出去的卡也不列他（`ui/roomCard.ts` 的 `onCard`）。

**二十名选手的榜单差点摆不下。** `.mp-wait-rows` 上那句 `flex:1 + overflow-y:auto` 只在
外面那一层有高度上限时才生效，而 `.overlay` 是横向弹性盒——八个人看不出来，二十个
人时榜单盒子长到 1322px 塞在 844px 的屏幕里，整块被挤出去（顶边 −138，滚都滚不回
去）。修在 `style.css` 的 `.overlay--wait .mp-wait-stage`。门：
`check-room-contest.mjs`（纯 node，在 CI 里）＋ `check-room-contest-ui.mjs`（要开
浏览器，手跑）。

### 共享状态：只有真的必须共享的才存

`api/_store.js` —— Redis over REST（Upstash 或 Vercel KV，同一套协议）。

- 存的是：**账号**（`acct:<邮箱>`、免邮箱账号的 `acct:hdl:<sha256>`、兑了码还没绑邮箱的寄存处
  `acct:code:<码>`）和那份管理用的名单；**小屋**；**战绩与排行榜**（`stats:` `runs:`、各张榜 `lb:*`、
  每日榜、昵称表 `lbnames` 和昵称索引）；**内部码**（`code:<码>`）；**验证码的票**；还有限速计数
  和几把短命的锁。**刷卡订阅的到期日不存**：每次去问 Creem，所以不存在第二份会走样的副本。
- **小屋存成 Redis hash，一个玩家一个 field**，绝不是一个 JSON blob——八个人
  同时报分，读-改-写整份文档会丢掉大部分。
- 没有真 Redis 也没有 `ALLOW_MEMORY_STORE=1` 时，接口回「这个功能还没开」，
  而不是半通半不通地撑着。

### 更多游戏：JigDrop 网页模拟（`public/jigsaw/`，2026-12-27）

站长要做成手机 App 的一款**关卡制边缘契合拼图**（名字暂定 JigDrop，未定）。这一阶段在 /jigsaw/ 上做一份和成品效果一样的模拟：测每一关
的解谜设计、低成本改界面和流程。**2026-12-31 起是第 3 版关卡**（《JigDrop_关卡设计_第3版》；第 1、2 版作废。站长要的标准：照信息量一片片拼，不能拼出大半才发现拼不上）：十六章各 10 关（A–J）——第一章三角 4 片、第二章三角连成一列（5–9 格）、第三章方块 2×2、第四章方块连成一列（竖着，
5–8 格）、第五章大三角 1-3-5、第六章大三角 1-3-5 加一个小球、第七章方块 3×3、第八章 3×3 加小球、第九章方块 4×4、第十章 4×4 加小球、第十一章
十字形（每行 2-2-6-2-2，14 格，格子编号「行-列」、列号按 6 格宽的整体网格数）、第十二章十字形加小球、第十三章正六边形（六个三角）、第十四章大三角加两个小球、第十五章 3×3 加两个小球、第十六章十字形加两个小球。
**今日**（站长 12-31）：另有 160 关，每天一关、不收费，照**浏览者设备的当地日期**零点换。清单里 `today = {dir, count, start}`，`start`（2026-12-31）是第 1 天，160 天后从头循环；
一天一份 `chapters/today/N.json`，只下载当天那份。代码里当成章号 `'today'`、只有一关的章，关的名字是日期（`#/p/today/2026-12-31`，记录、盘面的钥匙 `today-日期`），小框和骰子显示月、日
（`ch.tag` / `ch.die`）；别的日子的网址自动换成今天（`?dev=1` 可以看任意一天）。改 `start` 会让所有人的题目错位，别动。
**换关卡数据时把 `store.js` 的 `VER` 加一**：旧盘面不认，过关记录留着。**付费**：站长 12-29 定「第七章起就预设是付费
章节，但内容现在可以点开玩」——清单里 `paywall` 记成第 7 章 A 关、`enforce: false`，网页模拟里不锁（交来的《设计要求总览》写「第 1–8 章免费、第 9 章起
付费」，以站长这句为准）；做成 App 时：点付费章跳出购买界面，没买也能进去看每章第一关的内容、但不能玩（那时候再实现）。**先放哪一片都行**（站长 12-28，门 ⑬ ⑭ 守着，别加「先放起始片」那种限制）。**交付说明（怎么加一章、开发者模式）在仓库根的《JigDrop上手指南.md》**。

- **文件**：`index.html`（外壳）· `style.css` · `js/engine.js`（几何、契合判定、求解；**纯计算、不碰 DOM**，门在 node 里直接
  import 它）· `js/main.js`（三屏和流程：首页、信息页、游戏页）· `js/dev.js`（`?dev=1` 才载入）· `js/store.js`（本机存档，钥匙 `jigdrop.v1`、操作记录
  `jigdrop.devlog`）· `js/i18n.js`（四种语言）· `chapters/index.json`（章节清单、付费墙占位）· `chapters/chapterN.json`（每章数据，
  关卡设计交付的原样拷进来；今日的只留页面和门用得到的几样）· `fonts/`（Comic Neue Bold，OFL；Chalkboard SE 是苹果系统字体不能随附，别的系统退到它）。
  不经过 `src/`、不走 vite 打包（`public/` 原样拷）、不碰 Slides 的任何钥匙（只在头一回猜语言时读一下 `slides_lang`）。
- **数据驱动**：板写在每一关里（`level.board`，引擎给每关建自己的 board；`Game` 用 `this.B` / `this.canon`）；片 = 顺时针的边 + 整片轮廓
  `outline`（尖朝上 / 正放、y 向上、边长 1）。`engine.splitOutline` 在片的顶点处把轮廓切成每条边那一段（挨着圆弧凹的角数据削掉了 0.0087，
  所以认顶点留 0.02 的余量，`VERTEX_TOL`）。方块片另有「削掉的角」：S 形边挨着圆弧凹的那个角，轮廓在两条曲线的交点（离顶点 0.117）
  拐过去、不经过顶点——0.02 以内找不到就在 `CUT_TOL`（0.15）以内找，那一点记成前一条边的 `curve.cutEnd`、后一条边的 `curve.cutStart`；画整片时
  不补回顶点（补回去是一根尖刺），描单条边（红线）用 `engine.edgePath` 从交点起笔。门 ①c4 量这几个角只在方块片上、只在 S 形挨圆弧凹那里。`rotation = r` 是「格子第 i 条边放片的第 (i+r) mod n 条边」。契合规则只在 `engine.mates()`
  一处，种类由数据推（`classify`：标了凸 / 凹 → 配对；没标、边是弯的 → S 形自配；没标、边是直的 → 直边，不和任何边契合）。
  **板上不再标起点边**（第 2 版删了 `start_edges`、黑线、白虚线）：直边不和任何边契合，自然只能朝外；直边压在接缝上就是对不上，照常亮红线。
  **过关 = 放满 + 每条接缝契合**（`engine.isComplete`），不和答案逐格比——没固定片的两关（1-B、3-B，`accepts_whole_board_turn`）整块转过也算。
  没有提示（站长 12-27 拿掉了；v2 修改说明写「提示按钮逻辑不变」，和这条对不上，等站长定；`hint_order` 数据里有，代码不用）。
  小球（第六、八、十、十二章每关一颗，第九章有几关有一颗，第十四到十六章每关两颗：`BALL` 黄 `#FFC400`、`BALL2` 红 `#D32F2F`，可以互换，不一定都用上；`is_ball`，三角上三条、方块上四条边都是圆弧凸，画出来是外接圆）：只有一颗时颜色固定 `#D37738`（`BALL_COLOR`；站长 2026-12-30 定，原先是红色 `#E53935`），点了不转，放的时候替它对齐。开局每片随机转到一个放得进某一格的角度
  （`engine.placeableAngles`）。板面高是宽的两倍以上就换成「板在左、手牌区在右」（`layout()` 的 `col`；待定）。
  颜色每次打开一关从 17 种里随机发，一关里不重复（`dealColors`：先用差得最开的前 13 种，不够再从后 4 种补；两颗小球的关不发 0、2 号，和红、黄球太近。站长 12-31：「尽量比较明显的用颜色就能区分」）。只有三套：默认、色盲友善、莫兰迪，**每套颜色数要一样多**；
  「糖果」12-30 去掉了，存档里的配色序号 1 空着（回到默认），莫兰迪仍是 2，别往前挪。直边：一道淡黄色实线、不加光（站长 12-27：白光不行，「光芒看起来奇怪就是普通的边」）。
  固定片里面一圈白虚线。**布局**（v2 修改说明第五节）：`.game` 不裁（不写 `overflow: hidden`，原先带圆弧的片伸出去被切成直线）；板面按
  `engine.reachBox`（这一关每片每种凸起摆在每条外边上最远到哪）缩，先照设计图摆，出界就缩、只往里推到刚好放得下（不整块居中）；手牌区每格
  按片的外接圆排；拖着的片 z-index 45，在最上层。门 ⑱ 每一关 × 两种屏幕量这几样。十字形一行 6 格，402 宽的屏幕上每格最大约 58（宽度到头），
  360 × 640 上 47（高度到头）；门对它放宽成「宽度允许的最大」/「≥ 44」。十字形的白底有四个往里拐的角，`drawBoard` 那几个圆角反着画（sweep 0）。
- **尺寸照设计图**（站长的 UI 1.0，iPhone 17 Pro 402 × 874；**首页 12-29 换成 UI 2.0**）：一律写设计图像素 × `--u`（屏幕宽 / 402，电脑上
  封顶 1）；数字和字母用 SVG 文字画，基线照设计图的 tspan。颜色用设计稿里的 Display P3 原值、十六进制垫底（`style.css` 开头）；十六章的章节色（`--c1`…`--c16`，今日 `--ctoday`）和片一样只写十六进制。游戏页屏幕矮时按段等比例压。
- **首页（UI 2.0，12-29）**：UI 1.0 的章节页并进了首页——点章节条就地展开这一章的十格（骰子点 1–9、第十格一颗大点；做完 = 章节色底
  + 白点，没做完 = 白底 + 章节色点），再点收起，几章可以同时展开；`#/c/N` = 首页、把第 N 章展开（从一关退出来回到这里，被底栏挡住就
  滚过去）。章节条四种样子：做完整条章节色 + 用时牌（十关最佳用时之和）、做了一部分白条 + 一段章节色（宽 = 圆角 + 其余 × 做完几关 / 十，
  设计图第 2、3 章对得上）、没做灰条、没内容 / 付费深灰条（付费现在不锁，所以眼下没有深灰条）。圆角是 Sketch 的平滑圆角，CSS 画不出，用 `rrPath()` 照设计图那条曲线生成，大小统一成 12（12-30；门 ③f
  逐点比）。标题「JigDrop」用 Isometra（站长定的；不是系统字体、仓库里没有字体文件，没装的设备退到 Chalkboard SE）。站长 12-29 又定了三条：
  底下三颗圆点钉在屏幕底边，列表在它上面滚、上面一段渐变淡没（不一刀切断）；点三颗圆点往下滑一屏；下面没有更多了圆点藏起来。展开 / 收起有
  动画（FLIP + 回弹，十格依次弹出 / 缩回，三角展开朝上、收起朝下），减弱动态效果时不动。设计图上没对齐的按等间距、居中收了（条与条一律隔
  12.37、i 键右边和章节条对齐、骰子点收回正中）。
- **站长 12-27 定了的**：点一下顺时针转——三角 **60°**（`engine.rotStep`；同一天先说 120°、又改回 60°），别的 360°÷边数；第一次玩
  跳「点击旋转拼图」，一辈子一次（`settings.tipRotate`）。**放片只有对、错两种，放的时候不替玩家转**：屏幕上什么角度就按什么角度放
  （`engine.rAt` 只认整角度，对不上回 -1）；角度不对 / 格子有片 / 和**已经放好的**邻居有一条边对不上 → 片在落点停 650 毫秒再落回原处，
  场上已有那一片对不上的边亮红线 3 秒（新放上的不亮；照 /jigsaw-old/ 的 HOLD_MS、CLASH_MS），不算一步。所以板面上永远没有对不上的接缝，填满就是拼对。没有提示键。
  色盲友好不加字母。暂停菜单底下那颗键叫「继续」（设计图上写的「返回」就是继续）。结算界面那颗叫「菜单」。过关的小烟花照 /jigsaw-old/ 的
  `fireworks()` 原样搬：头一回过关放，过过的关比最佳用时（毫秒）快才放（`game.celebrated`），减弱动态效果时不放。
- **站长 12-30 定的（信息页、暂停、再次挑战，照确认过的效果图）**：信息页 = 三幅图示各一个词 + 一句话，配色三套一行直接点选
  （色盲那一套仍是 `settings.cb`，和暂停菜单那颗是同一个；别的记 `settings.palette`）。暂停菜单 `.ov.pause.menu`：骰子 + 用时、一排三颗
  `.ptile`、底下「继续」，弹性盒居中（不用 `data-y`）。游戏页上方
  `.lvbar` = 章节数字 + 骰子；**再次挑战**（`game.rec` 有值）才多出现在的用时和 ★ 最优，`tick()` 每整秒写一次，停表时不占定时器。首页点已经
  过了的一关先出 `askReplay()` 弹窗，点了才进（门里点做完的格子要再点 `#aGo`）；「下一关」直接进。「色盲友善」是站长定的字。
- **站长 12-30 定的（圆角、结算、两处动画）**：全页圆角统一 12（CSS 用 `--r`，SVG 画的用 `rrPath(…, RE)`，`RE = 12 / 0.789`），带字、带图案的键
  都不再是圆的，**只有游戏里的「暂停」键还是圆的**。结算 `.ov.win` 和暂停菜单同一套（骰子 + 绿色用时、「重开 / 菜单」、「下一关」），不管板是什么
  形状都是同一版、同一位置（屏幕中下部，`placeWin()`）；拼好的板留在上面，放不下就整块缩小（`.settled`）。结算时骰子从左往右填成章节色、
  填到哪颗点子哪颗变白（`dieFill()`）；回首页那一章的进度从原来的关数长到现在的（`grown` / `growBar()`，只改一条路径，不锁操作）。
  减弱动态效果时两样都不动。拼好的板不闪光（原先整块亮一下，站长 12-30 去掉），小烟花照旧。门 ㉔。
- **2027-01-01 首页换成站长自己改的那份设计**（下面 12-30 的排版 B、标题条、灰条、三角、用时牌都作废）：标志 + Piece + 蓝色「今日」条 + 354 × 50
  的章节条，右边是板形小图标（`boardMark`，照 `level.kind` 和小球数画）；说明键和圆点钉在屏幕底边；名字、章号、「今日」用随附的 Fraunces 子集
  （`fonts/Fraunces-Bold-subset.woff2`，只有用得到的字，加新字要重出）。网页 `<title>` 也是 Piece，存档钥匙照旧 `jigdrop.v1`。
- **开场动画**（2027-01-01，`js/splash.js`）：打开首页时放 1.2 秒，标志居中、174 见方，四片从原来的间距一起合上；首页在底下照常加载。只有 `#/` 放
  （直接进某一章、某一关不放），减弱动态效果时不放。合上那一下**只响一声** `toggle`，随后 `chime`（站长定的，别叠别的声音）。声音在 `js/sound.js`：
  Cuelume 0.2.2 的合成办法，只搬了用得到的配方；网页没点过不许出声，所以网页版多半静音。门 ⑩c2 ⑩c3。
- **音效（站长 2027-01-01 定）**：全在 `js/sound.js` 的 `SFX`（8 种，哪件事响哪一声、多响）。按键的声音在 main.js 末尾一个统一的 click 监听里，不在每颗键上各写一遍；
  游戏里的在 `drop` / `reject` / `win` / `move`。**旋转、拿起、退回、撤销、恢复、长按、集体放下、暂停和暂停菜单不响**，别加回来（他嫌多）。开关 `settings.sound`，默认开。门 ㉘（单跑：`sound`）。
- **站长 12-30 选的首页排版（B）**：标题条加高到 80（JigDrop 50 号）、下面居中一条白色「今日」（`#todayBtn`，232 × 46，四语 `today`），章节条从
  `LIST_Y` 开始。「今日」12-31 做好了（见上），过了当天那一关就换成底色，再点先弹记录。上下留白由 `.home` 的 `--top` / `--bot` 定，**安全区只算一次**（原先设计图的 53 / 59 已含状态栏和底部横条，App 里又加了一遍，
  首页顶上空一大块、列表结束得太高）；三颗圆点离底 16（App 里 28）。门 ③a–③w。
- **长按多选、一起拖（站长 2027-01-01 要回来的）**：/jigsaw-old/ 有，12-27 换成这一页时没带过来。板上的片长按 450 毫秒（`PICK_MS`）选中 / 取消，有选中时点别的片也是
  加 / 减，拖其中一片整组走（`game.picked`、`dropGroup`）；整组算一步，任何一步之后选中都放掉（`after()`）。一片也没选中时，点、拖和原来一个样。门 ㉗（单跑：第三个参数 `group`）。
- **先按理解做、等站长定的**（代码里都标「（待定）」）：「保存」= 存下来**并回首页、这一章展开着**（「继续」是回到游戏，一关里只剩它能出去）；板上的片
  点一下退回手牌区（照 /jigsaw-old/ 站长 12-25 定的）；信息页左上角加了返回键；章节什么时候
  算「没解锁」（设计图上第 5–9 章深灰，现在每章 A 关都能玩，只有没内容 / 付费的是深灰）；没解锁的关卡格长得和能玩的一样（设计图如此），点了
  抖一下、说「还没解锁」；点暂停浮层空白处也继续；没内容的章节
  点了说「制作中」（现在十六章都有内容）；付费墙只有占位（清单里 `paywall` 第 7 章 A 关、`enforce: false` 不锁；改成 true 就照旧锁成深灰、开发者面板
  能「假装已购买」）。
- **付费示意（站长 2027-01-02）**：`js/paydemo.js`，章节列表最底下多出第 17 章，点开是 App 那个购买窗口的样子（第 7–16 章、US$2.99），不收钱、不记存档。不在清单里、
  **只在网页测试端**：有 `window.Capacitor` 就不取这个文件，App 打包也不带。真加第 17 章时把 `DEMO` 往后挪，窗口改了跟着 `jigsaw-app/web/shop.js` 改。门 ③x–③x5。
- **主菜单上没有入口**（站长 12-27 撤了《更多游戏》那一栏），只能自己输入 /jigsaw/ 进来；JigDrop 首页**没有回 Slides 的返回键**（它将来是
  一个单独的 App）。
- 门：`scripts/check-jigdrop.mjs`，第三个参数 `1` / `2` / `3` / `4` 只跑四份里的一份，CI 里是四道：第一份（全部关卡数据、首页、第一到三章，本地约 2 分半）
  在 h 片，第二份（第四到七章、第 1–7 章布局，约 3 分）在 b 片，第三份（第八到十二章、第 8–12 章布局，约 4 分 45 秒）和第四份（第十三到十六章、今日，约 2 分 45 秒；后面再加 `days` 就量今日全部 160 关的布局）在 j 片（12-29 加的第十二片：
  原来一道 261 秒，十二章一道要十分钟上下，放哪一片都过 15 分钟那条线）。真机（iPhone Safari、Android Chrome）还没试。

### 更多游戏：原来那张拼图（`public/jigsaw-old/`，2026-12；12-27 起从 /jigsaw/ 挪过来存着）

**下面这一节说的是原来那张页**，路径一律换成 `/jigsaw-old/`（门 `check-jigsaw` 已经跟着改了；第 ③ 节量「主菜单上没有入口、主程序里不链到 /jigsaw」）。

另一个会话做好、照《交接说明：拼图游戏接入 play-slides.com》交来的一款拼图（9 片 / 16 片；站长 2026-12-25 又加了「9 片新」「16 片新」
两套和两套三角形「三角 4 片」「三角 9 片」）。它是**一张独立的静态页**：vite 把 `public/` 原样拷进 `dist/`，不经过 `src/`、不走 main.ts、不存档、不上榜、不发统计。

- **主菜单上没有入口**（站长 2026-12-27：「删除进入 /jigsaw/ 的窗口，让它变成一个只能通过单独输入才能进入的子网页」）。12-23 到
  12-27 主菜单第 5 步最后有过一栏《更多游戏》（`src/ui/moreGames.ts`、`src/assets/more-games/jigsaw-menu.svg`、`STAGE_OF.jigsaw`），
  整推撤掉了，主菜单回到 13 张。`check-jigsaw` ③ 守着：打出来的主程序（`dist/index.html` 和 `dist/assets/*.js`）里不许出现
  `/jigsaw`，第 5 步手机、电脑上都没有那张卡；④ 量直接输入网址照样进得来、左上角那颗返回键（`href="/"`）回得去。要重新挂入口，
  先问站长，再改 ③。

- **原来那两套的规则和形状一律不改**（交接说明 3.4）：内嵌的 25 张形状图 `IMG`（S 形边修过，换回原始切片规则就和图对不上）、
  `PAL`（每套颜色数 9 / 16）、`EDGES` 那两张表、`mate()` `fits()` `check()`。`check-jigsaw` 第 ① 节把这几段从页面脚本里逐段拿
  出来，和交来的那一份**逐字节**比（SHA-256 记在门里的 `ORIG`）；`edgeAt()` 只许换「用哪张表」那一处（`S.k`，见门里的
  `ORIG_EDGEAT`）。改一个字符就红（反证过：`mate` 里 `&&` 换成 `||`）。界面、手势、新两套随便改；这几段要动，先问站长，再
  同步改门里的哈希。
- **站长 12-25 那一次**（六套都有）：拼图区里点一下 = 顺时针转 90°（三角 60°）；棋盘上已经放好的那一片点一下 = 退回拼图区
  （一度做成「棋盘上也是转」，站长当天改回来了：「点一下已经放好的，撤回到下方，而不是转动」）；放进格子一律靠拖，拖出棋盘回
  拼图区；放不进时对不上的那几条边亮呼吸红灯（`.clash`，三下约三秒；减弱动态效果时静止）；工具栏只
  剩撤销 / 恢复两颗图标（放、取回、挪、转都是一步，放不进那一下不算；撤销过才有得恢复，撤销之后又动了恢复就作废；
  Ctrl/⌘+Z、Ctrl/⌘+Shift+Z、Ctrl+Y）。原来的「向左转 / 向右转」和「先选中、再点格子」拿掉了（键盘还留着：Enter 选中、再
  Enter 转，空格上 Enter 放，Delete 取回）。
- **新两套的拼图片是现画的**（`pieceSVG`）：照站长那两张边表（`EDGES['9n']` `EDGES['16n']`，片号 = 拼好时的位置），每条边按
  形状记号取一段轮廓，凹 = 凸翻过来——对称的形状翻过来和原来重合、波浪点对称，所以相邻两条边一笔一画相同。尺寸照站长两张图量
  的；直边画一道黑色粗线（拼好之后朝上那一边）。`check-jigsaw` ⑥n 把拼好的棋盘一张张叠起来数像素（不许叠、里面不许有缝），
  ①i–①l 拿门里照抄的那两张中文表和页面比、整盘搜一遍（各只有一种拼法，连整盘转三次共 4 种）。
- **两套三角形**（`SETS` 里 `tri: true`，`EDGES['t4']` `EDGES['t9']`）：棋盘是一个大三角，第 r 行 2r−1 格，单数格尖朝上、双数格
  尖朝下；格子编号接着往下数（4 格 / 9 格，所以 `S.n` 是行数、格子数仍是 n×n）。边表照站长原文：▲ 三条边是左、右、底，▼ 是
  上、右、左（顺时针，从站长两张图上认的）；`X1`… 是干扰片（按 ▲ 画），哪一种拼法都用不上，拼完留在拼图区。判定还是那一个
  `mate()`，邻居换成三角格的（`triSides`）；尖的方向和格子不一样放不进（`aims`）。凸凹是方块那一套的一半左右（`TRI_U`
  `TRI_V`）。门：①m–①p（照抄的中文表、连干扰片一起搜：各 3 种 = 唯一解加整盘转两次）、⑥o–⑥q（拼完、叠图数像素）、⑫。
  叠图之前先把直边那道黑线从图里拿掉——它描在边上、圆头伸出拐角，压到隔壁那一片（量过：三角 4 片在 190px 边长时 18 个像素）。
- 接入时定下来的几样（交接说明里留给这一头填的空，站长没填，理由在那一页开头的注释）：网址
  `/jigsaw/` 而不是举例的 `/puzzle/`（puzzle 在这个仓库里是步步为营）；四种语言跟网站同一把
  `slides_lang`；明暗跟网站（`slides_theme_paint`，不跟系统）；不从 Google 拉字体（隐私政策那句「不点接受就不往 Google 发任何
  东西」）；`light-dark()` 拿掉、`color-mix()` / `backdrop-filter` 垫了老写法。那一页只读这两把钥匙，什么都不写。
- **只有网页端**：小红书那一版跳不到这张页面，这一页的字也全写在页面自己里面（不进 `i18n.ts`，否则得重出一遍小红书产物）。
- `scripts/dev-server.mjs` 从这一推起认目录（`/jigsaw/` → `jigsaw/index.html`），和 Vercel 一样。
- **还没做的验收**：交接说明第八节第 7 条要在 iPhone Safari 和 Android Chrome 真机上各试一次（Android 上特别看长按一次选中、
  再长按一次取消；12-25 起还要看手指按住拼图区那一片拖进格子、页面不跟着滚，三角那两套的小三角在手机上点不点得准）。门只在 Chromium 里模拟过（`check-jigsaw`
  ⑦q–⑦w），真机要站长自己试。

### 文案：四种语言，两处底稿

- **`src/i18n.ts`** —— 界面上所有的字，四种语言（`en` `fr` `zhHans` `zhHant`）。
  新增一句就要四种都写。
- **`src/legal.ts`** —— 法务文档的**唯一底稿**。`LEGAL` 里五份（定价/条款/退款/隐私/联系）
  都还在，可**对外只发 `LEGAL_ORDER` 里那几份——2026-10 起只有隐私政策**（付费撤了，另外三份没有
  对象；文本留着等重开售卖）。`scripts/build-legal.mjs`（跟在 `npm run build` 后面自动跑）按
  `LEGAL_ORDER` 出静态页，现在就是一张 `dist/privacy.html`；应用里那个弹窗读的也是它。
  **改条款只改 legal.ts**，别去改生成出来的 html。
  - **改了法务文本，`LEGAL_UPDATED` 跟着改**，然后
    `npx esbuild src/legal.ts --bundle --format=esm --outfile=/tmp/legal.mjs && node scripts/check-legal-stamp.mjs /tmp/legal.mjs --write`
    把新的「哈希 + 日期」记进 `scripts/legal-stamp.json` 一起提交。CI 里那道门不许「文本变了、日期没变」
    （同一天里第二次改除外），`--write` 也只在日期改过之后才肯写。
  - `only: 'web' | 'store'` 把只对某一个柜台成立的条款挡在另一个柜台外面。
  - 联系邮箱是 `CONTACT_EMAIL` 一个常量，全站引它。

法务文本里的每一句都是**对代码实际行为的陈述**（存了哪些字段、哪些布局免费）。
支付审核把「网站陈述与实际不符」直接归为 false information，比缺一份文档严重。
改代码改到这些行为时，**回来同步这些文档**（对外发的那一份尤其）。

**还要留意「将来时」。** 《价格与订阅》里有一条写了很久的「**订阅开放后**，由
Creem 作为记录商户……」——同一页别处全是现在时，只有它是条件句。订阅早就在卖
了，这句话于是成了假话，而 Creem 的审核原样把它引了回来：「still described as
not on sale yet」。写条款的时候，凡是「等 X 之后就会……」的句式，都要问一句
「X 已经发生了没有」。

## 服务端 `api/`

Vercel serverless functions，纯 `.js`（不过 tsc）。`_` 开头的是共用模块：

| 文件 | 管什么 |
| --- | --- |
| `_creem.js` | Creem REST 调用、`send()` / `readBody()` |
| `_store.js` | Redis over REST + 内存兜底（`hgetall` / `hmget` / 有序集合 / `withLock`……） |
| `_accounts.js` | 账号结构、scrypt 密码、多设备令牌（`issueToken` / `dropToken`）、锁定计数 |
| `_entitlement.js` | 谁是天才（见上）；`identify()` 认人 |
| `_ratelimit.js` | `tooMany(bucket, id, limit, windowS)` + `callerId(req)` |
| `_mail.js` | 走 Resend 发信；`compose()` 定了「按界面语言写 + 英文永远附一份」 |
| `_codes.js` | 铸内部码（现在只有发码页 `mint.js` 在铸；年付赠码 10-09 起不铸了） |
| `_nickname.js` | 昵称：一个账号一个、全站唯一（`lbnames` 和昵称索引） |
| `_badwords.js` | 昵称 / 小屋名字不许用的词 |
| `_commonpairs.js` | 免邮箱账号注册时拒收的常见第一串 |
| `_seedcode.js` | 种子码 / 每日挑战，服务器那一份（和 `src/engine/seedCode.ts` 同一套算法） |
| `_maxscore.js` | 一局分数的上限（十亿，排行榜和小屋共用）；排行榜交卷时对的那一遍账 `vetRun`（10-11 A-3：每副棋盘的 N / d / Lmax / par、按玩法分档的上界——手抄的，`check-scores-guard` 当场从源码推一遍对上） |
| `_redact.js` | 日志里不写邮箱，写一枚短指纹；`errorName` 从第三方回包里只取错误名（10-15 S7） |
| `_admin.js` | 管理令牌比对（`ADMIN_TOKEN_MIN` / `adminToken` / `adminRefused`），`mint`、`scores` 共用 |
| `_unlock_legacy.js` | **不是模块**：原来的 `api/unlock.js`（《忘记密码》，第 20 推起回 410），10-09 起挪到这儿腾出一个函数名额；别处注释拿它当范本引，别 import 它 |

面向外的：`signin`（邮箱 + 六位验证码的注册 / 登录；登出时作废这台设备的令牌）、
`handle`（免邮箱账号的注册 / 登录；凭第一串重设第二串那一支 10-09 起回 410）、
`subscription`（查权益）、`passcode`（两支都关了：刷卡开账号那一支第 20 推起、内部码绑邮箱那一支 10-11 方案 A-2 起都回 410，代码原样留着等重开售卖；别的请求一律 400——这个函数现在不做事，只占一个名额）、
`email`（换邮箱 / 免邮箱账号绑定邮箱，见上）、`redeem`（兑内部码）、`checkout` / `portal`（Creem）、
`room`（小屋）、`scores`（战绩与排行榜）、`mint`（批量发码，`ADMIN_TOKEN` 保护）。
Vercel Hobby 档最多十二个函数，现在用了十一个。

## 约定

- **注释解释「为什么」，而且经常点名那次事故。** 这个仓库的注释密度和风格是刻意
  的——很多注释写着「原先这儿是 X，于是玩家会遇到 Y」。新写的代码照这个来。
- **提交信息用中文，写正文。** 用 `git commit -F <文件>`，别用 `-m`。正文说清
  「改了什么」和「原先为什么是错的」。
- **不要做没被要求的改动。** 觉得顺手改了更好，先问。
- **有一处卡住，先做后面无关的**，别停下来等。
- **回复用中文。**

### 站点原则（产品侧，玩家定的）

- 少文字——必须有字的地方除外。
- 不要出现意料之外的界面。
- 不要让玩家出现意料之外的疏漏操作。

## 上线后要手动做的事（存在线上库里，仓库里看不出做没做）

推上去之后，有几件事要站长在 `/mint.html#token=…` 上点一次。做完在这里记下日期和回包里的数字。

- 10-14 方案 P4 上线之后：《重建榜单》一次，四个勾都不勾；点之前和点之后各《量一下》截一次图。《量一下》里「超过上界的行数」「0 分行数」都是 0 才算做完。
- 同一时候：只勾《建立昵称索引》再点一次（按新的清洗规则重新认那些带看不见字符的老名字）。可以重复点，结果一样。《量一下》里「没清洗过的昵称」是 0 才算做完。
- 推14（ero2）上线之后，promote 一绿**马上**在 `/mint.html#token=…` 上做：① 先《量一下》截一次图；② 只勾《全部清空》，点《重建榜单》（会弹「确定清空所有排行榜吗？」，点确定）。断在半路就再按一次，从断开的地方接着算。这一下同时删掉今天和昨天的今日榜、旧总榜 `lb:total` / `lb:total:mode`（回包里 `dailyCleared`、`totalDropped` 为 true）；③ 再**只勾**《建立昵称索引》点一次（重名的按「最高分记录最高」的那个账号留；可以重复点，结果一样）；④ 再《量一下》截一次图：36 张榜各自的行数应当是 0，或者只剩上线之后新交的几行；「超过上界的行数」「0 分行数」都是 0；⑤ 在这一行后面记下日期和两次《量一下》的数字。风险：② 之前榜上还挂着 ero1 的旧分，和新分混排——所以尽快点。「全部清空」对 36 张榜是可逆的（存档、每人的 best 不动；不过 ero1 的分不会被请回，`bestRules` 缺省当 ero1）；对今日榜**不可逆**（D07 要的）。还开着旧页面的人看榜会显示「服务器忙」，刷新即好（C-5，站长接受）。
- 以后哪一推需要上线后手动做什么，**在这里加一行**，不要只写在提交说明里。

## 环境变量

见 `.env.example`。`.env` 是 gitignore 的，生产值填在 Vercel 后台。

- `CREEM_API_KEY` / `CREEM_PRODUCT_MONTHLY` / `CREEM_PRODUCT_YEARLY` ——
  **已经换成正式的了**（2026-09）。
  - `_creem.js` 的 `base()` 按密钥前缀选域名：`creem_test_` 开头走沙箱
    （`test-api.creem.io`），别的走 `api.creem.io`。**两本目录是分开的**——
    正式密钥查不到测试模式建的商品。
  - 所以这三个**永远要一起换**。只换密钥不换商品 id，Creem 答 404，
    `/api/checkout` 转成 502，玩家看到「服务器出了点问题」；三个都缺就是 503，
    屏幕上写「订阅尚未开放」。这两句话分别对应哪一种，出问题时照着认。
  - 这件事咬过一次：网站挂着测试密钥去申请 Creem 审核，被拒的理由正是
    「the subscription checkout does not complete when selected」。
- `KV_REST_API_URL` / `KV_REST_API_TOKEN` —— 没有它，小屋和兑换码报「还没开」。
- `RESEND_API_KEY` / `MAIL_FROM` —— **已经配好了**（2026-09，域名
  `send.play-slides.com`）。`mailConfigured()` 要两个都在才算数：只填了密钥、
  漏了 `MAIL_FROM`，忘记密码那一屏会说「目前还无法自动寄信」——踩过一次。
  没配时它告诉玩家写信到支持邮箱，而不是假装发出去了。
- `GENIUS_GRANT_WINDOW` —— **从此不影响任何功能**（10-31 方案推11）：「天才」那一层撤了，开小屋、看榜都只问登录了
  没有。它不填即开、写 `0` 才关（原先「正好是 1 才算开」，漏配就悄悄变成注册了却不是天才），只决定老账号的权益记录上
  还写不写那一笔终身。
- `ADMIN_TOKEN` —— 至少 32 个随机字符。它背后是「无限发码」和「导出全部玩家
  邮箱」。

**密钥不要外发、不要提交、不要写进对话。** 需要用户去后台填的，告诉他填在哪里
就行，不要让他把值贴回来。

## 其他

- `scripts/` 里除了门，还有 `build-legal` `build-wxgame` `build-artifact`
  `gen-app-icons` 等生成脚本，和 `ui-snapshot` / `ui-screens` 两个截图工具。
- `report-*.mjs` 是**体检台，不是门**：永远返回 0，只把数字摆出来。现在有
  `report-cvd-sim`（色盲开关关着时，棋子颜色在二色觉下还分不分得开——量出来
  是不够用的，等玩家拍板要不要换颜色）、`report-coach-order`（真教学局 × 四种走法，教学条五条走过去的
  节奏：C 早不早于第一次消外边、B 撑几步、几轮见到 D；纯 node，一种组合一个子进程，方块小球各 1000 局 × 四种走法约一小时，`--games=` 抽检）。
- `slides-simulator.html`（界面模拟器）是**生成物、不在仓库里**（.gitignore）：起 dev-server 之后
  `node scripts/ui-screens.mjs http://localhost:8815 design/screens.json && node scripts/build-simulator.mjs`，
  出在仓库根。`scripts/ui-snapshot.mjs` 出的是设计画布（`design/` 下的 canvas.json 和各屏 .dc.html）。
  `.gitignore` 里那一行 `slides-interface.html` 现在没有脚本会生成它。
- 四份上手指南在仓库根：`iOS上手指南.md`、`后台数据指南.md`、
  `微信小游戏上手指南.md`、`抖音小游戏上手指南.md`。
- 微信小游戏 AppID `wx9cab5874e6df2aee` 可以出现在代码里；AppSecret 和云开发
  密钥不可以。
