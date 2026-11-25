import type { Lang } from './types'

interface MenuStrings {
  appName: string
  file: {
    menu: string
    open: string
    save: string
    exportPng: string
    reset: string
    close: string
    quit: string
    newProject: string
    gallery: string
    closeProject: string
    saveNow: string
    importProject: string
    exportProject: string
  }
  edit: {
    menu: string
    undo: string
    redo: string
    duplicate: string
    delete: string
    cut: string
    copy: string
    paste: string
    selectAll: string
  }
  view: {
    menu: string
    toggle: string
    orbit: string
    walk: string
    iso: string
    top: string
    fit: string
    zoomIn: string
    zoomOut: string
    ratio60: string
    ratio100: string
    library: string
    properties: string
    fullscreen: string
    reload: string
    devtools: string
  }
  tools: { menu: string; select: string; measure: string; demolish: string }
  language: { menu: string; zh: string; zht: string; en: string }
  help: { menu: string; about: string; license: string }
  about: {
    title: string
    detail: string
    licenseTitle: string
    licenseDetail: string
    ok: string
  }
}

export const MENU_STRINGS: Record<Lang, MenuStrings> = {
  zh: {
    appName: 'Floor Plan Designer',
    file: {
      menu: '文件',
      open: '打开方案…',
      save: '另存方案…',
      exportPng: '导出图片…',
      reset: '重置为默认方案',
      close: '关闭窗口',
      quit: '退出 Floor Plan Designer',
      newProject: '新建项目',
      gallery: '项目库…',
      closeProject: '关闭项目',
      saveNow: '立即保存',
      importProject: '导入方案文件…',
      exportProject: '导出项目文件…'
    },
    edit: {
      menu: '编辑',
      undo: '撤销',
      redo: '重做',
      duplicate: '复制',
      delete: '删除',
      cut: '剪切',
      copy: '复制文本',
      paste: '粘贴',
      selectAll: '全选'
    },
    view: {
      menu: '视图',
      toggle: '切换 2D / 3D',
      orbit: '鸟瞰',
      walk: '漫游',
      iso: '斜视',
      top: '俯视',
      fit: '适应窗口',
      zoomIn: '放大',
      zoomOut: '缩小',
      ratio60: '按 1:60 显示',
      ratio100: '按 1:100 显示',
      library: '展开 / 收起家具库',
      properties: '展开 / 收起属性面板',
      fullscreen: '全屏',
      reload: '重新加载',
      devtools: '开发者工具'
    },
    tools: { menu: '工具', select: '选择 / 移动', measure: '测量', demolish: '拆改墙体' },
    language: { menu: '语言', zh: '简体中文', zht: '繁體中文', en: 'English' },
    help: { menu: '帮助', about: '关于 Floor Plan Designer', license: '许可证' },
    about: {
      title: 'Floor Plan Designer',
      detail: '版本 {version}\n\n基于 floorplan-3d（作者 wuyi）的 1:1 桌面版。\n© 2026 Floorcraft contributors · MIT License',
      licenseTitle: 'MIT License',
      licenseDetail:
        'Copyright (c) 2026 wuyi\nCopyright (c) 2026 Floorcraft contributors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
      ok: '好'
    }
  },
  zht: {
    appName: 'Floor Plan Designer',
    file: {
      menu: '檔案',
      open: '開啟方案…',
      save: '另存方案…',
      exportPng: '匯出圖片…',
      reset: '重設為預設方案',
      close: '關閉視窗',
      quit: '結束 Floor Plan Designer',
      newProject: '新增專案',
      gallery: '專案庫…',
      closeProject: '關閉專案',
      saveNow: '立即儲存',
      importProject: '匯入方案檔案…',
      exportProject: '匯出專案檔案…'
    },
    edit: {
      menu: '編輯',
      undo: '復原',
      redo: '重做',
      duplicate: '複製',
      delete: '刪除',
      cut: '剪下',
      copy: '複製文字',
      paste: '貼上',
      selectAll: '全選'
    },
    view: {
      menu: '檢視',
      toggle: '切換 2D / 3D',
      orbit: '鳥瞰',
      walk: '漫遊',
      iso: '斜視',
      top: '俯視',
      fit: '適應視窗',
      zoomIn: '放大',
      zoomOut: '縮小',
      ratio60: '依 1:60 顯示',
      ratio100: '依 1:100 顯示',
      library: '展開 / 收合家具庫',
      properties: '展開 / 收合屬性面板',
      fullscreen: '全螢幕',
      reload: '重新載入',
      devtools: '開發者工具'
    },
    tools: { menu: '工具', select: '選擇 / 移動', measure: '測量', demolish: '拆改牆體' },
    language: { menu: '語言', zh: '简体中文', zht: '繁體中文', en: 'English' },
    help: { menu: '說明', about: '關於 Floor Plan Designer', license: '授權條款' },
    about: {
      title: 'Floor Plan Designer',
      detail: '版本 {version}\n\n基於 floorplan-3d（作者 wuyi）的 1:1 桌面版。\n© 2026 Floorcraft contributors · MIT License',
      licenseTitle: 'MIT License',
      licenseDetail: 'Copyright (c) 2026 wuyi\nCopyright (c) 2026 Floorcraft contributors\n\nMIT License — see LICENSE for the full text.',
      ok: '好'
    }
  },
  en: {
    appName: 'Floor Plan Designer',
    file: {
      menu: 'File',
      open: 'Open Plan…',
      save: 'Save Plan As…',
      exportPng: 'Export Image…',
      reset: 'Reset to Default Plan',
      close: 'Close Window',
      quit: 'Quit Floor Plan Designer',
      newProject: 'New Project',
      gallery: 'Project Library…',
      closeProject: 'Close Project',
      saveNow: 'Save Now',
      importProject: 'Import Plan File…',
      exportProject: 'Export Project File…'
    },
    edit: {
      menu: 'Edit',
      undo: 'Undo',
      redo: 'Redo',
      duplicate: 'Duplicate',
      delete: 'Delete',
      cut: 'Cut',
      copy: 'Copy',
      paste: 'Paste',
      selectAll: 'Select All'
    },
    view: {
      menu: 'View',
      toggle: 'Toggle 2D / 3D',
      orbit: 'Orbit View',
      walk: 'Walk Mode',
      iso: 'Oblique View',
      top: 'Top View',
      fit: 'Fit to Window',
      zoomIn: 'Zoom In',
      zoomOut: 'Zoom Out',
      ratio60: 'Show at 1:60',
      ratio100: 'Show at 1:100',
      library: 'Toggle Library',
      properties: 'Toggle Properties',
      fullscreen: 'Fullscreen',
      reload: 'Reload',
      devtools: 'Developer Tools'
    },
    tools: { menu: 'Tools', select: 'Select / Move', measure: 'Measure', demolish: 'Demolish Walls' },
    language: { menu: 'Language', zh: '简体中文', zht: '繁體中文', en: 'English' },
    help: { menu: 'Help', about: 'About Floor Plan Designer', license: 'License' },
    about: {
      title: 'Floor Plan Designer',
      detail:
        'Version {version}\n\nA 1:1 desktop edition of floorplan-3d by wuyi.\n© 2026 Floorcraft contributors · MIT License',
      licenseTitle: 'MIT License',
      licenseDetail:
        'Copyright (c) 2026 wuyi\nCopyright (c) 2026 Floorcraft contributors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
      ok: 'OK'
    }
  }
}