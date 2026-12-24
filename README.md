# 知度课堂

围绕课程、知识图谱和学习记录组织学习的桌面网页平台。学生可以预览并采用学习路线、继续课时学习、完成测验与错题强化，再通过学情报告找到下一步。

**当前迭代：2026-12-24 · 学习概览、知小度与报告可视化**  
工程版本：`1.2.0-rc.1`。本项目面向电脑浏览器，设计、开发与验收均以桌面网页版为范围。

当前开发分支为 [`codex/zhidu-student-flow`](https://github.com/AssUt11/learning-platform-springboot/tree/codex/zhidu-student-flow)，对应 [PR #2](https://github.com/AssUt11/learning-platform-springboot/pull/2)。迭代记录见 [CHANGELOG](CHANGELOG.md)。

## 当前功能

| 模块 | 支持的行为 |
| --- | --- |
| 课程中心 | 搜索、分类与方向筛选、推荐课程、课程详情及续学入口。 |
| 专业知识图谱 | Neo4j 关联知识与课程，支持图谱和知识目录、缩放与全屏、直接先修及后续关系；节点状态与学习记录关联。 |
| 学习路径规划师 | 经典路线先预览全部阶段再采用；按学习目标问答生成方案，支持保存、失败重试、历史恢复和路线切换。 |
| 我的学习 | 各条路线分别保留进度，通过“继续学习”进入下一课时；学习概览按周期和指标展示数据与趋势。 |
| 课时学习与测验 | 阅读、视频与课程资料，课时进度记录、课程测验、智能出题及依据已提交错题生成的强化练习。 |
| 知小度 | 顶部统一对话入口与课程内弹出答疑；支持流式回答、停止生成、课件来源引用及原文查看。 |
| 学情分析 | 近 7/30 天报告、六维雷达、时长与正确率趋势、周期比较、方向分布、Word 下载及 AI 深度分析入口。 |
| 师生互动 | 课程交流、私信及教师反馈答复。 |
| 教师与管理工作台 | 教师管理课程、课时和资料；管理员处理课程审核、批量操作及社区管理。 |

平均分与逐题正确率分别统计，缺失指标留空；报告同时展示计算依据与有效样本。AI 答疑、智能出题和深度分析需要可用的模型服务。

## 技术栈与环境

| 层次 | 技术或要求 |
| --- | --- |
| 后端 | Java 17、Spring Boot 2.7.18、Spring JDBC、Maven 3.9+ |
| 前端 | React 18、Vite 6、Lucide、Markdown / KaTeX |
| 业务数据 | MySQL 8，保存账号、课程、学习记录、测验及规划等数据 |
| 图谱 | Neo4j，通过 Java Driver 5.28.5 接入 |
| AI | Ollama，或 LLaMA-Factory 的 OpenAI-compatible 服务 |
| 文档处理 | Apache POI、PDFBox、Tika；Word 报告导出 |
| 构建与测试 | Node.js 24（与 CI 一致）、JUnit / H2、Playwright Chromium |

MySQL 是后端运行的基础依赖。Neo4j 用于完整图谱功能，模型服务用于 AI 功能，可分别配置启用。

## 本地启动

以下命令使用 PowerShell，在项目根目录执行。先安装并配置 Java、Maven、Node.js 和 MySQL。仓库的 `mvnw.cmd` 是 Windows Maven 启动辅助脚本，优先使用本地 `.tools` 中的 Maven，否则使用 `PATH` 中的 Maven；它不会自动下载安装 Maven。

### 1. 获取当前版本并安装前端依赖

```powershell
git clone --branch codex/zhidu-student-flow https://github.com/AssUt11/learning-platform-springboot.git
cd learning-platform-springboot
npm --prefix frontend ci
```

### 2. 创建数据库

通过 MySQL 客户端创建空库，并为应用账号授予该库的建表、结构更新及读写权限：

```sql
CREATE DATABASE IF NOT EXISTS learning_platform
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

后端启动时会初始化和升级所需表结构。常规首次启动无需导入 `database/` 中的历史脚本；其中 `navicat_mysql.sql` 包含删表操作，不能用于保留已有数据的启动或升级。

### 3. 配置并启动后端

完整配置项见 [.env.example](.env.example)。**Spring Boot 不会自动加载 `.env` 文件**，请将配置设为启动后端的终端或 IDE 环境变量。

```powershell
$env:DB_URL = 'jdbc:mysql://127.0.0.1:3306/learning_platform?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true'
$env:DB_USERNAME = 'zhidu_app'
$env:DB_PASSWORD = Read-Host '应用数据库账号密码'
$env:AUTH_TOKEN_SECRET = Read-Host '会话签名密钥（至少 32 字节的随机值）'
$env:ADMIN_EMAIL = 'admin@example.edu.cn'
$env:ADMIN_PASSWORD = Read-Host '首次创建管理员的密码（至少 8 位）'
$env:TEACHER_REGISTRATION_CODE = Read-Host '教师注册码'
$env:APP_UPLOAD_DIR = './backend/uploads'
$env:APP_REPORT_DIR = './backend/reports'
$env:NEO4J_ENABLED = 'false'
$env:AI_TUTOR_ENABLED = 'false'

.\mvnw.cmd -f backend/pom.xml spring-boot:run
```

默认后端地址为 `http://127.0.0.1:8081`。上述配置启动课程与学习记录功能；完整图谱及 AI 的启用方式见下文。环境变量需要在每个启动后端的终端中重新设置，或保存在本机 IDE 的运行配置中。

首次启动会按配置创建管理员；学生和教师通过注册页建立账号，教师注册需要所设注册码。自带课程包需要明确的教师归属：先注册教师再重启后端；多个教师时设置 `CATALOG_SEED_TEACHER_ID` 为目标教师 ID。课程视频和上传资料需要自行提供，仓库不包含本机上传目录、模型权重及真实演示账号凭据。

### 4. 启动前端开发服务

在另一个终端进入项目目录：

```powershell
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

打开 `http://127.0.0.1:5173`。开发服务器将 `/api` 和 `/uploads` 代理至 `http://127.0.0.1:8081`。后端地址变化时，在前端终端设置 `VITE_BACKEND_TARGET`；页面域名或端口变化时，同时更新后端的 `CORS_ALLOWED_ORIGINS`。

## 启用图谱与 AI

修改后端环境变量后重启后端。

### Neo4j

先启动 Neo4j 并设置连接信息：

```powershell
$env:NEO4J_ENABLED = 'true'
$env:NEO4J_URI = 'neo4j://127.0.0.1:7687'
$env:NEO4J_USERNAME = 'neo4j'
$env:NEO4J_PASSWORD = Read-Host 'Neo4j 密码'
```

后端在启动及定期同步时将课程与知识关系写入图谱。MySQL 仍保存业务记录，节点学习状态依据关联课时的学习与测验记录计算。

### Ollama

准备好 Ollama 服务及模型后，在后端终端设置：

```powershell
$env:AI_TUTOR_ENABLED = 'true'
$env:AI_PROVIDER = 'ollama'
$env:OLLAMA_BASE_URL = 'http://127.0.0.1:11434'
$env:OLLAMA_MODEL = 'qwen3:8b-q4_K_M'
```

`OLLAMA_MODEL` 应与本机已安装的模型名称一致。

### LLaMA-Factory

准备好提供 `/v1/chat/completions` 的模型服务后设置：

```powershell
$env:AI_TUTOR_ENABLED = 'true'
$env:AI_PROVIDER = 'llamafactory'
$env:LLAMAFACTORY_BASE_URL = 'http://127.0.0.1:8000/v1'
$env:LLAMAFACTORY_MODEL = 'zhidu-qwen3-4b-lora'
```

服务要求鉴权时设置 `LLAMAFACTORY_API_KEY`。本地启动脚本见 [scripts/start-llamafactory.ps1](scripts/start-llamafactory.ps1)，使用前通过 `-Python`、`-FactoryRoot`、`-Config` 指向自己的环境与模型配置；脚本及仓库配置不会下载模型权重。模型评测方式见 [evaluations/README.md](evaluations/README.md)。

## 打包运行

在已安装前端依赖、配置好后端环境变量的项目根目录执行：

```powershell
.\mvnw.cmd -f backend/pom.xml package
java -jar .\backend\target\learning-platform-1.2.0-rc.1.jar
```

打包阶段会构建前端并嵌入后端 JAR。完成后通过 `http://127.0.0.1:8081` 使用网页版，无需另开 Vite 开发服务。

## 验证

### 后端、前端与离线契约

从项目根目录执行：

```powershell
.\mvnw.cmd -f backend/pom.xml test
npm --prefix frontend run build
node --test evaluations/contract.test.mjs evaluations/provider.test.mjs frontend/scripts/tests/learning-activity-clock.test.mjs frontend/test/reference-cache.test.mjs
node evaluations/run.mjs --mode=offline
```

后端隔离单测使用测试数据，不要求本机业务数据库。离线评测只验证 40 条合成样例的契约，不调用真实模型。

### 当前迭代核心桌面回归

```powershell
cd frontend
$env:E2E_BROWSER_CHANNEL = 'chromium'
$env:E2E_FRONTEND_PORT = '5174'
npx --no-install playwright install chromium
npx --no-install playwright test e2e/course-discovery.spec.js e2e/graph-course-target.spec.js e2e/learning-dashboard.spec.js e2e/learning-report-visual.spec.js e2e/third-round.spec.js --grep-invert '手机|平板|窄屏'
```

上述用例使用模拟接口，Playwright 会启动前端开发服务。完整 CI 用例清单见 [.github/workflows/ci.yml](.github/workflows/ci.yml)；需要真实数据库、账号或模型的集成用例应在独立测试环境运行。

当前代码版本 `2888e9c` 的验证记录（2026-12-24）：

- 后端 318 项检查：317 通过，1 项可选真实模型检查跳过。
- 194 项桌面浏览器回归通过，图谱动效用例额外连续复测 3 次通过。
- 19 项契约、计时及缓存测试通过；40/40 离线评测契约通过。
- 前端生产构建通过，168 份内嵌前端文件与构建产物一致。
- GitHub 的 push 与 pull request 两次自动检查均通过，运行记录见 [PR #2 检查](https://github.com/AssUt11/learning-platform-springboot/pull/2/checks)。

## 目录

```text
backend/          Spring Boot 接口、业务服务、单测与内嵌前端
frontend/         React 页面、样式、前端测试与 Playwright 用例
database/         历史 SQL、数据说明及知识覆盖资料
deploy/           本地模型服务配置
evaluations/      合成评测样例、契约与模型评测运行器
scripts/          本地启动与源码打包辅助脚本
docs/             设计、整改与验收记录
CHANGELOG.md      迭代变更记录
.env.example      环境变量示例
```

本轮功能与数据口径可继续查看 [第三轮整改与验收](docs/第三轮整改与验收.md)。
