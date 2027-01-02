/**
 * 拼图独立 App 装的那一份网页：public/jigsaw/ 复制成 piece-app/www/，内容一样、体积更小。
 *
 *   npm run piece:ios:sync   # = 这个脚本 + 在 piece-app/ 里 cap sync ios
 *
 * 网页版和 App 用同一份源（public/jigsaw/），www/ 是产物、不进仓库。
 *
 * 名字先用 Piece（站长 2027-01-01，网页首页已改；撞名没查完）。手机桌面上显示的名字只写在一处：
 * piece-app/capacitor.config.json 的 appName；这个脚本把它抄进 Info.plist。
 * Bundle ID（com.piece.shapepuzzle）和商品 ID（它加 .full，在 UnlockPlugin.swift）在 App Store Connect
 * 建好之后就改不了。2027-01-02 从 com.slides.jigsaw 改过来：站长要 Piece 和 Slides 分开。
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'public/jigsaw');
const app = join(root, 'piece-app');
const www = join(app, 'www');

rmSync(www, { recursive: true, force: true });
// 开发者模式（?dev=1）App 里进不去——没有地址栏，那一份脚本就不带。main.js 只在 ?dev=1 时才去取它。
cpSync(src, www, { recursive: true, filter: (p) => ![join(src, 'js', 'dev.js'), join(src, 'js', 'paydemo.js')].includes(p) }); // 开发者面板、网页的付费示意，App 里都不带

// 清单里写了的章节文件、「今日」的每一天，一份都不能少（App 里全在本机，离线也能玩）。
const manifest = JSON.parse(readFileSync(join(www, 'chapters/index.json'), 'utf8'));
const { chapters, today } = manifest;
const files = [...chapters.filter((c) => c.file).map((c) => c.file), ...Array.from({ length: today.count }, (_, i) => `${today.dir}${i + 1}.json`)];
const missing = files.filter((f) => !existsSync(join(www, 'chapters', f)));
if (missing.length) throw new Error(`缺关卡文件：${missing.join('、')}`);

// 付费章在 App 里锁上（网页版的 enforce 照旧是 false），再放进购买窗口。
manifest.paywall.enforce = true;
writeFileSync(join(www, 'chapters/index.json'), JSON.stringify(manifest));
cpSync(join(app, 'web/shop.js'), join(www, 'js/shop.js'));
cpSync(join(root, 'public/piece-privacy.html'), join(www, 'privacy.html')); // App 里离线也看得到

// 有缩进、换行的关卡文件，App 里去掉它们：数据一个不变，网页那一份不动。
for (const f of files) {
  const p = join(www, 'chapters', f);
  writeFileSync(p, JSON.stringify(JSON.parse(readFileSync(p, 'utf8'))));
}

const { appId, appName } = JSON.parse(readFileSync(join(app, 'capacitor.config.json'), 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plistPath = join(app, 'ios/App/App/Info.plist');
const plist = readFileSync(plistPath, 'utf8');
const NAME = /(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/;
if (!NAME.test(plist)) throw new Error('Info.plist 里没有 CFBundleDisplayName');
const next = plist.replace(NAME, (_, a, b) => a + esc(appName) + b);
if (next !== plist) writeFileSync(plistPath, next);

const pbx = readFileSync(join(app, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
const ids = [...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1]);
if (!ids.length || ids.some((id) => id !== appId)) throw new Error(`Bundle ID 对不上：capacitor.config.json 是 ${appId}，Xcode 工程是 ${ids.join('、')}`);

console.log(`piece-app/www/ 写好了：${chapters.length} 章 + 今日 ${today.count} 天，显示名「${appName}」，${appId}`);
if (readFileSync(join(www, 'privacy.html'), 'utf8').includes('【待填写')) console.warn('\n⚠️ 「法律信息」里还有【待填写】：填好之前不要送审，也不要合并上线。\n');
