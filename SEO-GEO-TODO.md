# MeetDTC 技术 SEO 与 GEO 待办清单

整理日期为 2026-12-14。当前仅完成初步排查，所有实施项均待办。勾选表示已按该项要求验收，涉及线上结果的任务在发布后复测再勾选。

## 排查基线

| 已观察到的情况 | 判断边界 |
| --- | --- |
| 线上首页 canonical 指向 https://meetdtc.com/，Organization、WebSite 和 AI 说明使用 Meet Experience | 先确认对外品牌、注册主体与母公司关系 |
| 首页存在 FAQPage 和 mainEntity 微数据 | “全站缺 FAQ”与抽查结果不符，仍需检查问答完整性及其他模板 |
| 10 个本地产品模板各有 1 条测试域链接 | 本地模板数不等于线上受影响页面数，后台富文本尚未检查 |
| 产品页统一调用 product 的 structured_data，抽查 /products/email-marketing 返回 429 | 需补查实际 JSON-LD，尚未复核零价、库存或 Googlebot 访问情况 |
| 报告称 Google 的 site: 查询仅返回 1 条 | 用 Search Console 核实索引量，搜索结果条数不能作为验收依据 |

## P0 · 优先处理

### 运营与业务先确认

- [ ] **品牌资料** 确认 MeetDTC 与 Meet Experience 的关系、对外名称、法律名称、母公司、公开地址、联系方式、社媒及真实服务地区。未确认的字段留空。
- [ ] **合作伙伴资料** 核实 Shopify Platinum Partner 资质与有效期，检查 Shopify 和 Klaviyo 官方资料中的官网及 Singapore 地区。按实际资格更新，保存公开链接。
- [ ] **页面分类** 导出已发布产品的 URL、模板、价格、币种和购买方式，标记咨询服务、付费套餐、普通商品和占位内容。特别核对默认 product 模板及 website-package，避免误改购买页。
- [ ] **索引基线** 在 Google Search Console 记录已索引数、未索引原因和 Sitemap 状态。抽查首页、服务、套餐、案例及 About URL，记录 Google 选择的规范网址和最近抓取时间。
- [ ] **占位商品** 在商品 Sitemap 核实报告中的 brand-01 和 9 个 *-copy，确认无业务用途及引用后由运营调整发布状态。复查 Sitemap 和站内入口。

### 前端开发

- [ ] **索引基础检查** 检查 robots.txt、响应状态、X-Robots-Tag、HTML robots、canonical 和重定向。核对 snippets/meta-tags.liquid 与最终 HTML，排除应用重复注入或误阻止收录。
- [ ] **测试域内链** 核对下列模板的案例内容与目标，改用站内资源或相对路径。检查目标返回 200、主题匹配且没有跳回测试域。运营另查菜单、富文本和 Metafield。
- [ ] **服务结构化数据** 检查 layout/theme.liquid、两个 featured-product 相关 Section 和应用输出。根据已确认的分类输出 Service 并关联 Organization。付费服务按真实报价关联 Offer，普通商品保留 Product。核对 snippets/meta-tags.liquid 的 og:type 和价格，确保咨询服务不输出虚假零价或缺货信息。
- [ ] **企业信息** 完善 sections/header.liquid 现有 Organization 和 WebSite，统一品牌、标题后缀、og:site_name 和实体 ID。通过主题设置维护已确认的地址、sameAs、parentOrganization 等字段。空值不输出，避免重复实体。
- [ ] **AI 说明** 通过 templates/agents.md.liquid 提供企业介绍、服务、案例和联系入口。仅在内容需要区分时增加独立模板。逐一检查 /agents.md、/llms.txt、/llms-full.txt 的响应正文及链接，保留真实套餐交易信息。

**测试域检索范围** 为 templates/product.json 及 product.{affiliate,ai-clound,cro,edm,geo,membership,seo,tp,whatsapp}.json。复查命令如下，技术配置中的店铺标识不做全局替换。

```sh
rg -n 'meetdtc-40icat5f\.myshopify\.com' templates sections blocks snippets config
```

## P1 · 内容、导航与地区信息

- [ ] **运营 + 前端 · 案例网址** 逐篇核对报告提到的 5 篇案例，从 /blogs/our-work/seo-aeo 开始。记录原 URL、正文主题、新 URL 和引用页面。后台改 Handle 时配置 301，更新内链，验证旧址单跳至新址且新址 canonical 正确。
- [ ] **运营 + 前端 · 内链** 复核报告抽样的 12 篇案例及 About 正文。优先复用现有组件，以资源选择器或 Metafield 关联服务、案例和套餐。检查无需 JS 即可读取的链接和空数据状态。
- [ ] **运营 + 前端 · 套餐入口** 核对 page.geo-package.json 和 page.website-build-packages.json 对应的实际页面及发布状态。后台配置菜单，桌面导航和移动抽屉均能访问。
- [ ] **前端 · FAQ** 检查 sections/faq.liquid、blocks/_faq-row.liquid 和其他问答组件。验证 FAQPage、Question、acceptedAnswer 与可见内容一致，避免重复输出。
- [ ] **运营 + 前端 · 币种** 确认 1999 和 1980 两项报价的实际币种。检查静态文案和动态价格，确保页面、Offer、购物车和结账币种一致。
- [ ] **运营 + 前端 · 作者** 核对敏 冯、leo.chuME 等署名，在后台修正。复查 main-blog-post 和 main-blog-post-editorial 两个 Section 的可见署名与 Article 数据。
- [ ] **运营 + 前端 · 区域** 复测 Content-Language，核对 Shopify Markets、页面 lang、hreflang 和 canonical。按真实市场配置处理，平台响应头异常交 Shopify 支持。
- [ ] **市场 + 前端 · 认证展示** 资质确认后在相关页面展示准确称谓并链接官方资料，核对官网、合作伙伴页面与企业结构化数据一致。

## P2 · 抓取监测

- [ ] **运营 + 平台支持** 低频记录 429 的 URL、时间、响应头及请求环境，对照 Search Console 实时测试与抓取统计。如确认影响索引，提升为 P0 并提交 Shopify 支持。

## 验收与发布

- [ ] **开发主题** 运行 shopify theme check，使用 shopify theme dev --store meetdtc-40icat5f.myshopify.com 预览。检查桌面和移动端、设置留空及填充、主题编辑器重载、套餐选择与购买流程。
- [ ] **结构化数据** 抽查首页、咨询服务、付费套餐、普通商品、案例和博客的最终 HTML。用 [Schema Markup Validator](https://validator.schema.org/) 检查 JSON-LD 与微数据，用 [Rich Results Test](https://search.google.com/test/rich-results) 检查 Google 支持的类型。
- [ ] **发布后** 复查正式域名、链接、AI 文件和 Sitemap，按需提交 Sitemap 并请求重点页面重新编入索引。记录复测日期、URL、结果和遗留项，持续跟踪收录与品牌查询表现。

参考 [Shopify 的 AI 发现文件说明](https://help.shopify.com/en/manual/online-sales-channels/agentic-storefronts/products) 和 [Google 的 site: 查询限制](https://developers.google.com/search/docs/monitor-debug/search-operators/all-search-site)。
