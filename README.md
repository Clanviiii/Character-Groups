# [qianyiii]角色分组 0.3.9

目标环境：SillyTavern 1.13.5。

## 功能
- 为角色列表提供可折叠分组。
- 创建、重命名、删除分组，支持全部展开和全部折叠。
- 通过角色卡上的移动选择器调整分组。
- 将原生角色操作、分页与批量功能收纳到角色管理面板内的原生图标菜单中，保留原有功能。
- 保留酒馆原生添加、导入、批量操作、删除、群组连接及文件夹相关操作；分组工具使用带悬停提示的紧凑图标。
- 支持未分组折叠、分组上移/下移，并改善手机端纵向触摸滚动；菜单展开时占据正常布局空间，角色分组随之下移；收起时恢复原位。
- 在扩展页面提供独立的启用开关和更新检查入口。
- 关闭插件后恢复酒馆原生角色列表操作栏，并隐藏分组界面。

## 样式兼容
界面尽量复用 SillyTavern 的 `inline-drawer`、`inline-drawer-toggle`、`inline-drawer-content`、`flex-container`、`menu_button`、`notes` 等原生类名和主题变量。自定义 CSS 仅用于分组结构及少量布局。

## 数据安全
分组关系和折叠状态保存在 SillyTavern 扩展设置中。扩展只重新排列现有角色卡 DOM，不编辑角色卡 JSON、头像文件或聊天记录。角色识别优先使用头像文件名；更换头像文件名后可能需要重新分组。

## 安装
将 `Character-Groups` 文件夹放入：
`data/<用户名>/extensions/Character-Groups/`

或全局目录：
`public/scripts/extensions/third-party/Character-Groups/`

确认 `manifest.json`、`index.js`、`style.css` 直接位于扩展文件夹内。
