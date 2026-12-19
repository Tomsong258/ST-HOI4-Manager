# ST-HOI4-Manager

基于 **SillyTavern（酒馆）** 的第三方扩展：面向大战略 / 钢铁雄心4（HOI4）风格角色卡的 **AI 驱动国家管理系统**。

> 当前状态：仓库骨架已初始化，等待导入详细开发需求（见 [`docs/SPEC.md`](docs/SPEC.md)）。

## 核心目标

- **AI 初始化国家档案**：接入 API（如 Gemini），根据玩家选择的剧本年份与国家自动生成结构化国家数据。
- **聊天世界书持久化**：将确认后的国家数据写入当前聊天的世界书（Chat Lorebook），供后续推演持续记忆。
- **状态管理与回合更新**：支持人工校对、按回合结算变更及快照回滚。

## 在 SillyTavern 中安装（待功能就绪后使用）

1. 打开 SillyTavern → **扩展（Extensions）** → **安装扩展（Install extension）**
2. 填入仓库地址：
   ```text
   https://github.com/Tomsong258/ST-HOI4-Manager.git
   ```
3. 点击安装并刷新页面。

## 目录结构

```text
ST-HOI4-Manager/
├── manifest.json     # SillyTavern 扩展清单
├── index.js          # 扩展入口脚本
├── style.css         # 扩展样式表
├── docs/
│   └── SPEC.md       # 详细开发需求文档
├── .gitignore        # Git 忽略规则
└── README.md         # 项目说明
```

## 约定

- 默认分支：`main`
- **严禁提交任何 API Key 或本地隐私配置**（已通过 `.gitignore` 忽略 `.env` 等文件）。
