import type { Lang } from './types'

interface MenuStrings {
  appName: string
  file: {
    menu: string
    open: string
    exportFloor: string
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
  settings: { menu: string; toolUse: string; once: string; repeat: string; gamepad: string; invertY: string; invertZ: string }
  language: { menu: string; zh: string; zht: string; en: string }
  help: { menu: string; about: string; license: string; licenses: string }
  about: {
    title: string
    detail: string
    licenseTitle: string
    licenseDetail: string
    ok: string
  }
}

// The MIT notice is identical in every language; keep one copy so the
// Traditional Chinese dialog can never drift back to a "see LICENSE" stub.
const MIT_LICENSE_TEXT =
  'Copyright (c) 2026 wuyi\nCopyright (c) 2026 Lihome contributors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'

export const MENU_STRINGS: Record<Lang, MenuStrings> = {
  zh: {
    appName: '立家',
    file: {
      menu: '文件',
      open: '导入户型…',
      exportFloor: '导出户型…',
      exportPng: '导出图片…',
      reset: '重置为默认方案',
      close: '关闭窗口',
      quit: '退出 立家',
      newProject: '新建项目',
      gallery: '项目库…',
      closeProject: '关闭项目',
      saveNow: '立即保存',
      importProject: '导入全部…',
      exportProject: '导出全部…'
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
    settings: { menu: '设置', toolUse: '工具使用方式', once: '一次性（用完退出）', repeat: '保持选中，再点取消',
      gamepad: '手柄设置', invertY: '翻转 Y 轴（右摇杆抬头／低头）', invertZ: '翻转 Z 轴（左摇杆前进／后退）' },
    language: { menu: '语言', zh: '简体中文', zht: '繁體中文', en: 'English' },
    help: { menu: '帮助', about: '关于 立家', license: '许可证', licenses: '开源许可' },
    about: {
      title: '立家',
      detail: '版本 {version}\n\n基于 floorplan-3d（作者 wuyi）的 1:1 桌面版。\n© 2026 Lihome contributors · MIT License',
      licenseTitle: 'MIT License',
      licenseDetail: MIT_LICENSE_TEXT,
      ok: '好'
    }
  },
  zht: {
    appName: '立家',
    file: {
      menu: '檔案',
      open: '匯入戶型…',
      exportFloor: '匯出戶型…',
      exportPng: '匯出圖片…',
      reset: '重設為預設方案',
      close: '關閉視窗',
      quit: '結束 立家',
      newProject: '新增專案',
      gallery: '專案庫…',
      closeProject: '關閉專案',
      saveNow: '立即儲存',
      importProject: '匯入全部…',
      exportProject: '匯出全部…'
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
    settings: { menu: '設定', toolUse: '工具使用方式', once: '單次使用（用完退出）', repeat: '保持選取，再按取消',
      gamepad: '控制器設定', invertY: '反轉 Y 軸（右搖桿抬頭／低頭）', invertZ: '反轉 Z 軸（左搖桿前進／後退）' },
    language: { menu: '語言', zh: '简体中文', zht: '繁體中文', en: 'English' },
    help: { menu: '說明', about: '關於 立家', license: '授權條款', licenses: '開源授權' },
    about: {
      title: '立家',
      detail: '版本 {version}\n\n基於 floorplan-3d（作者 wuyi）的 1:1 桌面版。\n© 2026 Lihome contributors · MIT License',
      licenseTitle: 'MIT License',
      licenseDetail: MIT_LICENSE_TEXT,
      ok: '好'
    }
  },
  en: {
    appName: 'Lihome',
    file: {
      menu: 'File',
      open: 'Import Floor Plan…',
      exportFloor: 'Export Floor Plan…',
      exportPng: 'Export Image…',
      reset: 'Reset to Default Plan',
      close: 'Close Window',
      quit: 'Quit Lihome',
      newProject: 'New Project',
      gallery: 'Project Library…',
      closeProject: 'Close Project',
      saveNow: 'Save Now',
      importProject: 'Import All…',
      exportProject: 'Export All…'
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
    settings: { menu: 'Settings', toolUse: 'Tool Behavior', once: 'Use Once', repeat: 'Stay Active Until Toggled Off',
      gamepad: 'Controller', invertY: 'Invert Y Axis (Right Stick Look Up/Down)', invertZ: 'Invert Z Axis (Left Stick Forward/Back)' },
    language: { menu: 'Language', zh: '简体中文', zht: '繁體中文', en: 'English' },
    help: { menu: 'Help', about: 'About Lihome', license: 'License', licenses: 'Open Source Licenses' },
    about: {
      title: 'Lihome',
      detail:
        'Version {version}\n\nLihome — a 1:1 desktop edition of floorplan-3d by wuyi.\n© 2026 Lihome contributors · MIT License',
      licenseTitle: 'MIT License',
      licenseDetail: MIT_LICENSE_TEXT,
      ok: 'OK'
    }
  }
}
