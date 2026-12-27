/**
 * 主菜单最后那一栏《更多游戏》：现在只有一样——拼图（站长 2026-12 交接说明《拼图游戏接入 play-slides.com》）。
 *
 * 拼图是**另一款游戏**，不是 Slides 的一个玩法：它是一张独立的静态页 `public/jigsaw/index.html`（构建时原样拷进
 * dist/jigsaw/），不走 main.ts、不走 gameController、没有存档、不上榜、不发统计。主菜单上这张卡做的事只有一件：
 * 整页跳过去。回来靠那一页左上角那颗返回键（href="/"）。
 *
 * **2026-12-27 起 /jigsaw/ 换成了 JigDrop（暂名）网页模拟**（public/jigsaw/，站长要做成 App 的一款关卡制拼图，见 CLAUDE.md
 * 《更多游戏：拼图》）；上面说的那张拼图页挪到 /jigsaw-old/ 存着。这颗键没改，仍跳 /jigsaw/——所以现在点进去是 JigDrop
 * 的首页，那一页照 App 的设计图做，**没有回 Slides 的返回键**（只能靠浏览器的返回）。要不要改指向、要不要加返回键，等站长定。
 *
 * 几件定下来的事（交接说明里留给接入这一头填的空，站长没填，2026-12 按下面这样定的，理由写在这儿）：
 *
 *   · **网址是 /jigsaw/，不是交接说明举例的 /puzzle/**：这个仓库里 puzzle 早就是《真正解密 · 步步为营》的名字——
 *     玩法键 'puzzle'（runRecord 的 ModeKey、排行榜页签、STAGE_OF）、ui/puzzleMode.ts、ICON_PUZZLE_MODE、
 *     check-puzzle-end……再拿它叫一款拼图，下一个人读到 puzzle 就得先猜是哪一个（三角那两个文件对调过内容、文件名和
 *     id 对不上，CLAUDE.md 记着那种坑有多难查）。jigsaw 只有一个意思。
 *   · **第 5 步才出现**（engine/menuStage.ts 的 STAGE_OF.jigsaw）：主菜单「没解锁的不出现、一步一步来」是站长 10-30
 *     定的；一款别的游戏排在 Slides 自己的玩法前面，新人头一局还没打就被带走了。摆在最后：手机鱼眼轴的最后一站（单
 *     独一张、居中，和最上面那站每日挑战对称），电脑和横屏手机是第三排（四副布局）的末尾，隔开一道缝。
 *   · **卡底下那行字写「更多游戏」，不写「拼图」**：这一栏叫更多游戏，图本身就是一幅拼图；写「拼图」的话它看上去
 *     就是又一个 Slides 玩法，点进去却换了一个页面——那正是站点原则里「意料之外的界面」。读屏念全的：「更多游戏：拼图」。
 *   · **只有网页端有**：小红书那一版是离线小工具，跳不到 play-slides.com 的另一张页面，而且它用的是自己的
 *     xhs/src/menu.ts，不 import 这个文件（也不 import menu.ts）——所以这儿的字和图标不进小红书的包，那边的产物一个字节
 *     都不变。字因此写在这儿而不是 i18n.ts：i18n.ts 小红书也打包，加一句就得重出一遍小红书产物，换来的只是一条它永远
 *     用不上的字符串。图标也是同一个道理，见 ICON_JIGSAW。
 */
import type { Lang } from '../i18n';
// ?raw：打包时把文件原样读成一个字符串。根节点已经去掉宽高（尺寸归 CSS 的 .home-icon-art 管）、标好 aria-hidden（读屏念的是卡的
// aria-label），所以不用再过 customIcons.ts 那一道处理。
import JIGSAW_SVG from '../assets/more-games/jigsaw-menu.svg?raw';

/** 拼图那一页（2026-12-27 起是 JigDrop 模拟，public/jigsaw/ → dist/jigsaw/）；Vercel 上 /jigsaw 和 /jigsaw/ 都是它（不带斜杠那个由页面自己补上）。 */
export const JIGSAW_URL = '/jigsaw/';

/** 卡底下那行字：这一栏的名字。 */
const SECTION: Record<Lang, string> = {
  zhHans: '更多游戏',
  zhHant: '更多遊戲',
  en: 'More games',
  fr: 'Plus de jeux',
};

/** 这一栏里那一款的名字（读屏念、拼图那一页的标题也是它）。 */
const JIGSAW: Record<Lang, string> = {
  zhHans: '拼图',
  zhHant: '拼圖',
  en: 'Jigsaw',
  fr: 'Puzzle',
};

export const moreGamesTag = (lang: Lang): string => SECTION[lang];

/** 读屏那一句：「更多游戏：拼图」。 */
export function jigsawAria(lang: Lang): string {
  const sep = lang === 'zhHans' || lang === 'zhHant' ? '：' : ': ';
  return SECTION[lang] + sep + JIGSAW[lang];
}

/**
 * 卡上那张图（src/assets/more-games/jigsaw-menu.svg）：经典方块那张四色图（蓝 / 橙 / 砖红 / 绿，同一块灰底板 #A7A7A7）改画成
 * 四片咬合的拼图，右下那片抬起来、底下露出拼图游戏里那种虚线空格。颜色全取 src/assets/icons/README.md 那张固用色卡。
 *
 * **不放在 src/assets/icons/**：那个文件夹被 customIcons.ts 用 import.meta.glob 整个打包，而小红书那一版也 import
 * customIcons.ts——放进去，这张它永远用不上的图就跟着进了小红书的包（第一次就是这么放的，小红书的 app.js 当场变了）。想换图：
 * 照同名文件覆盖这一个（画布 144×144，根节点不写宽高）。
 */
export const ICON_JIGSAW = JIGSAW_SVG.trim();
