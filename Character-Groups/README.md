# Character Groups 0.1.0

目标版本：SillyTavern 1.13.5（commit 74c158b）。

## 功能
- 在原生角色列表上方添加分组工具栏。
- 创建、重命名、删除分组。
- 折叠/展开分组，支持全部展开和全部折叠。
- 使用角色卡下方的下拉框移动角色。
- 未归类角色自动放入“未分组”。
- 分组关系和折叠状态保存在 SillyTavern 扩展设置中。

## 数据安全
扩展只重新排列已经生成的 `.character_select` DOM 节点，不编辑角色卡 JSON、头像文件或聊天记录。
主要使用角色头像文件名作为分组识别键。更换头像文件名后，可能需要重新分组。

## 安装
将解压后的 `Character-Groups` 整个文件夹放入：
`data/<你的用户名>/extensions/Character-Groups/`

也可放入全局目录：
`public/scripts/extensions/third-party/Character-Groups/`

确认 `manifest.json`、`index.js`、`style.css` 直接位于 `Character-Groups` 文件夹内，然后刷新酒馆并在扩展管理中启用。

## 已知边界
- 分页、搜索、筛选、排序重新生成角色列表后，扩展会监听 `CHARACTER_PAGE_LOADED` 并重新应用分组。
- 非角色原生条目（例如文件夹导航、群组条目）会保留在分组列表之后。
- 当前版本暂不支持拖拽排序。
