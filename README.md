# whymoonbrid.github.io

个人博客和技术作品集：[线上站点](https://whymoonbrid.github.io/)。Hugo extended 0.168.0 + PaperMod，通过 GitHub Actions 部署到 GitHub Pages。

## 本地运行与验证

```bash
git clone --recurse-submodules https://github.com/whymoonbrid/whymoonbrid.github.io.git
cd whymoonbrid.github.io
hugo server -D
```

PR 只构建和验证，合入 `main` 才部署。主题以子模块固定在 PaperMod 的 `969bebd`；升级主题时对照上游检查 `layouts/_partials/` 的覆盖。完整的产物检查命令见 [scripts/README.md](scripts/README.md)。

## 发布内容

- **博客**：在 `content/posts/` 加 Markdown，也可以继续用 Pages CMS（`.pages.yml`）。长文写一句 `summary`，文章页 SEO 文案可另写 `description`。
- **技术作品**：在 `content/tech/<slug>/index.md` 新建作品，填写 `title`、`date`、`summary` 和可选的 `weight`、`technologies`、`projectStatus`。设置 `featured: true` 后，按权重进入首页精选（最多三篇）。可配 `preview`、`previewAlt` 和 `previewCaption`，预览放到同一个页面目录；示例见 [稳压板作品页](content/tech/simple-ldo/index.md)。工程源码、版本及实测记录仍放在 [练习仓库](https://github.com/whymoonbrid/whymoonbrid.embedded-practice)。
- **站点项目**：在 [site_projects.yaml](data/site_projects.yaml) 修改卡片，历史技术项目链接继续用 `/tech/`。友链仍维护在 [friends.md](content/friends.md)。
- **图片**：公用图片放 `static/photos/`，页面专用图片可放相邻页面资源目录。`cover.image` 可同时定义正文、列表和主题分享图；`images` 只影响列表和分享。未显式配置时，文章回退到正文第一张图；可处理的列表封面生成多个 WebP 尺寸，自动分享图裁成 1200×630，其他页面回退到头像。
- **下载**：PDF 在 `static/docs/`，音频在 `static/music/`。两者按需获取，不进 SW 缓存。

## 前端与离线

- 页脚模板只负责结构和配置，自定义 JS 分模块放在 `assets/js/site/`，由 Hugo 压缩、生成指纹及 SRI。APlayer 曲目由 [aplayer.js](assets/js/site/aplayer.js) 管理。音乐库仍在点按后加载，灯箱在悬停或首次点击时加载。搜索页支持 `/` 与 `Esc`；Giscus 滚动到评论区附近才加载，明暗跟随站点主题。
- 安装清单见 [manifest.json](static/manifest.json)。[Service Worker](static/sw.js) 只在生产构建注册：导航和无指纹静态资源走网络优先，指纹化 JS/CSS 走缓存优先，导航断网时优先读对应缓存，否则显示 [离线页](static/offline/index.html)。常规内容和图片更新不需要手动改缓存版本；缓存分桶或策略变更才调整 worker 的 `VERSION`。
- 本地验证离线功能要用生产构建并由 localhost 提供静态文件；源码热更新的 `hugo server -D` 默认不注册 worker。测试安装提示时也检查 manifest 的两张截图是否仍与当前首页一致。
