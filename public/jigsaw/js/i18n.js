/**
 * 界面文字。四种语言，和 Slides 网站同一套（简体 / 繁體 / English / Français）。
 * 设计原则「少文字」：这一页上的字只有暂停菜单、信息页、几句提示。
 * 信息页的说明是三幅图示各一个词（steps）加一句话（goal），站长 12-30 定的。
 */
export const LANGS = ['zhHans', 'zhHant', 'en', 'fr'];
export const LANG_NAME = { zhHans: '简体中文', zhHant: '繁體中文', en: 'English', fr: 'Français' };
export const HTML_LANG = { zhHans: 'zh-Hans', zhHant: 'zh-Hant', en: 'en', fr: 'fr' };

const T = {
  zhHans: {
    steps: ['点转', '拖入', '扣合'], goal: '填满板面，就过关', again: '再次挑战', best: '最优', last: '上次',
    cb: '色盲友善', haptic: '震动', sound: '声音', palette: '配色', lang: '语言',
    restart: '重开', save: '保存并退出', back: '返回', next: '下一关', resume: '继续',
    saved: '已保存', soon: '制作中', locked: '还没解锁', paid: '付费内容（占位）',
    err: '加载失败，请检查网络',
    today: '今日', menu: '菜单', undo: '上一步', redo: '恢复一步', pause: '暂停', info: '信息', home: '返回', more: '往下看',
    hapticNoIOS: '这台设备的浏览器不支持震动',
    on: '开', off: '关',
    pal: { 0: '默认', 2: '莫兰迪' },
    chapter: (n) => `第 ${n} 章`, level: (n, l) => `第 ${n} 章 ${l} 关`,
    done: '完成',
    tipRotate: '点击旋转拼图',
    turn: '请把手机转回竖屏',
  },
  zhHant: {
    steps: ['點轉', '拖入', '扣合'], goal: '填滿板面，就過關', again: '再次挑戰', best: '最佳', last: '上次',
    cb: '色盲友善', haptic: '震動', sound: '聲音', palette: '配色', lang: '語言',
    restart: '重開', save: '儲存並退出', back: '返回', next: '下一關', resume: '繼續',
    saved: '已儲存', soon: '製作中', locked: '還沒解鎖', paid: '付費內容（佔位）',
    err: '載入失敗，請檢查網路',
    today: '今日', menu: '選單', undo: '上一步', redo: '恢復一步', pause: '暫停', info: '資訊', home: '返回', more: '往下看',
    hapticNoIOS: '這台裝置的瀏覽器不支援震動',
    on: '開', off: '關',
    pal: { 0: '預設', 2: '莫蘭迪' },
    chapter: (n) => `第 ${n} 章`, level: (n, l) => `第 ${n} 章 ${l} 關`,
    done: '完成',
    tipRotate: '點擊旋轉拼圖',
    turn: '請把手機轉回直向',
  },
  en: {
    steps: ['Tap to turn', 'Drag in', 'Lock'], goal: 'Fill the board to win', again: 'Play again', best: 'Best', last: 'Last',
    cb: 'Colour-blind', haptic: 'Haptics', sound: 'Sound', palette: 'Colours', lang: 'Language',
    restart: 'Restart', save: 'Save and exit', back: 'Back', next: 'Next', resume: 'Resume',
    saved: 'Saved', soon: 'Coming soon', locked: 'Locked', paid: 'Paid content (placeholder)',
    err: 'Could not load. Check your connection.',
    today: 'Today', menu: 'Menu', undo: 'Undo', redo: 'Redo', pause: 'Pause', info: 'Info', home: 'Back', more: 'Show more',
    hapticNoIOS: 'This browser cannot vibrate',
    on: 'On', off: 'Off',
    pal: { 0: 'Default', 2: 'Muted' },
    chapter: (n) => `Chapter ${n}`, level: (n, l) => `Chapter ${n}, level ${l}`,
    done: 'Done',
    tipRotate: 'Tap a piece to rotate it',
    turn: 'Turn your phone upright to play',
  },
  fr: {
    steps: ['Tourner', 'Glisser', 'Emboîter'], goal: 'Remplissez le plateau pour gagner', again: 'Rejouer', best: 'Record', last: 'Dernier',
    cb: 'Daltonisme', haptic: 'Vibrations', sound: 'Sons', palette: 'Couleurs', lang: 'Langue',
    restart: 'Recommencer', save: 'Enregistrer et quitter', back: 'Retour', next: 'Suivant', resume: 'Reprendre',
    saved: 'Enregistré', soon: 'Bientôt', locked: 'Verrouillé', paid: 'Contenu payant (provisoire)',
    err: 'Échec du chargement. Vérifiez la connexion.',
    today: 'Aujourd’hui', menu: 'Menu', undo: 'Annuler', redo: 'Rétablir', pause: 'Pause', info: 'Infos', home: 'Retour', more: 'Voir la suite',
    hapticNoIOS: 'Ce navigateur ne peut pas vibrer',
    on: 'Oui', off: 'Non',
    pal: { 0: 'Défaut', 2: 'Doux' },
    chapter: (n) => `Chapitre ${n}`, level: (n, l) => `Chapitre ${n}, niveau ${l}`,
    done: 'Terminé',
    tipRotate: 'Touchez une pièce pour la tourner',
    turn: 'Remettez le téléphone à la verticale',
  },
};

export function guessLang() {
  // 先看 Slides 网站存过的语言（同一个域名下），再看浏览器语言。
  let s = null;
  try { s = localStorage.getItem('slides_lang'); } catch (e) { /* 隐私模式 */ }
  if (LANGS.includes(s)) return s;
  const n = (navigator.language || 'en').toLowerCase();
  if (n.startsWith('zh')) return /hant|tw|hk|mo/.test(n) ? 'zhHant' : 'zhHans';
  if (n.startsWith('fr')) return 'fr';
  return 'en';
}

export const t = (lang) => T[lang] || T.en;
