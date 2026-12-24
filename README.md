# Login / Register Service

以 [NestJS](https://nestjs.com/) 打造的會員登入與註冊服務，提供 Email 密碼登入、第三方 OAuth 登入（Google、Facebook、LINE）、Email 驗證與 JWT 權杖管理。

## 功能

- **Email 註冊與登入**：密碼以 Argon2 雜湊後儲存，註冊時會檢查密碼強度。
- **第三方登入**：支援 Google、Facebook、LINE，OAuth `state` 存在 Redis 防止 CSRF。
- **Email 驗證**：註冊後寄出驗證信（失敗自動重試 3 次），驗證連結 5 分鐘內有效，可重新寄送。
- **JWT 權杖**：登入後發放 Access Token 與 Refresh Token，權杖存在 Redis，可登出撤銷、可換發新權杖。
- **會員管理**：查詢、更新、刪除會員資料（需登入）。
- **統一錯誤格式**：所有錯誤以 [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) 格式回傳。

## 技術棧

| 類別 | 使用技術 |
| --- | --- |
| 框架 | NestJS 11、TypeScript |
| 資料庫 | MongoDB 7（Mongoose） |
| 快取 / Session | Redis 7（ioredis） |
| 驗證 | Passport（local、google、facebook、LINE）、JWT |
| 郵件 | @nestjs-modules/mailer（SMTP） |
| 測試 | Jest |
| 本機 CI | lefthook（git hooks） |

## API

所有路由都有 `/api` 前綴。標示 🔒 的需要在 Header 帶 `Authorization: Bearer <accessToken>`。

### 認證 `/api/auth`

| 方法 | 路徑 | 說明 |
| --- | --- | --- |
| POST | `/auth/signup` | Email 註冊，成功後寄出驗證信 |
| POST | `/auth/local/login` | Email + 密碼登入，回傳 JWT |
| GET | `/auth/:provider/login` | 第三方登入，`provider` 為 `google`、`facebook`、`line`，會轉址到第三方 |
| GET | `/auth/:provider/callback` | 第三方登入回呼網址，回傳 JWT |
| POST | `/auth/logout` 🔒 | 登出並撤銷權杖 |
| POST | `/auth/token/refresh` 🔒 | 以 Refresh Token 換發新權杖 |
| GET | `/auth/verify-email/:token` | 驗證 Email |
| POST | `/auth/verify-email/resend` | 重新寄送驗證信（不論 Email 是否存在都回傳相同結果） |

### 會員 `/api/user` 🔒

| 方法 | 路徑 | 說明 |
| --- | --- | --- |
| GET | `/user/all?limit=50&page=1` | 分頁列出會員 |
| GET | `/user/:id` | 依 ID 查詢會員 |
| POST | `/user` | 依條件查詢會員 |
| PATCH | `/user` | 更新自己的資料 |
| DELETE | `/user` | 刪除自己的帳號 |

### Swagger API 文件（僅 DEV / STG）

預設關閉。需同時符合以下兩個條件才會啟用，否則不掛載，路徑回傳 404：

1. `SWAGGER_ENABLED=true`（未設定或其他值皆視為關閉）
2. `APP_ENV` 為 `development`、`dev`、`staging` 或 `stg`（`production`、`test` 等即使開啟開關也不會啟用）

| 路徑 | 說明 |
| --- | --- |
| `/api/docs` | Swagger UI |
| `/api/docs-json` | OpenAPI JSON |

需要登入的 API 請先按右上角 **Authorize** 填入 Access Token（`/auth/token/refresh` 則填 Refresh Token）。DTO 的 JSDoc 註解（說明與 `@example`）會由 `nest-cli.json` 中的 `@nestjs/swagger` 外掛在編譯時自動轉成文件，新增 DTO 時請沿用 `*.dto.ts` 命名。

## 快速開始

### 環境需求

- Node.js 22（Docker 映像使用 `22.23.4`）
- MongoDB 7、Redis 7（或直接用 Docker Compose）
- 一組 SMTP 帳號（寄送驗證信）

### 1. 設定環境變數

```bash
cp .env.example .env
```

依需求填入下列變數：

| 變數 | 說明 |
| --- | --- |
| `APP_ENV`、`APP_PORT`、`APP_DOMAIN`、`APP_NAME` | 執行環境、埠號（預設 3000）、CORS 允許的來源（production 不可為 `*`）、服務名稱 |
| `SWAGGER_ENABLED` | 設為 `true` 才啟用 Swagger 文件（預設關閉，且僅 DEV / STG 有效） |
| `MONGO_DB_URI`、`MONGO_DB_NAME`、`MONGO_DB_PORT` | MongoDB 位址（如 `localhost:27017`，不含 `mongodb://`）與資料庫名稱 |
| `REDIS_HOST`、`REDIS_PORT`、`REDIS_PASSWORD` | Redis 連線設定 |
| `JWT_ACCESS_SECRET`、`JWT_ACCESS_EXPIRES_IN` | Access Token 密鑰與有效期限 |
| `JWT_REFRESH_SECRET`、`JWT_REFRESH_EXPIRES_IN` | Refresh Token 密鑰與有效期限 |
| `MEMORY_COST_NUM`、`MEMORY_COST_EXP`、`TIME_COST`、`PARALLELISM` | Argon2 雜湊參數 |
| `MAIL_HOST`、`MAIL_PORT`、`MAIL_USER`、`MAIL_PASS` | SMTP 設定（埠號 465 自動使用 TLS） |
| `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET` | Google OAuth，回呼網址設為 `<網域>/api/auth/google/callback` |
| `FACEBOOK_APP_ID`、`FACEBOOK_APP_SECRET`、`FACEBOOK_SCOPE` | Facebook OAuth，回呼網址設為 `<網域>/api/auth/facebook/callback` |
| `LINE_CHANNEL_ID`、`LINE_CHANNEL_SECRET`、`LINE_CALLBACK_URL`、`LINE_SCOPE` | LINE Login |

### 2a. 用 Docker Compose 啟動（推薦）

```bash
docker compose up -d --build
```

會同時啟動 app、MongoDB、Redis。容器內會自動改用服務名稱連線，不需修改 `.env` 的 `localhost`。

本機的 `.env` 會以唯讀方式掛載到容器的 `/usr/src/app/.env`，由應用程式啟動時讀取。修改後執行 `docker compose restart app` 即可生效；若改的是 `APP_ENV` 或各服務的埠號，則需執行 `docker compose up -d`。

| 服務 | 本機位址 |
| --- | --- |
| API | `http://localhost:${APP_PORT:-3000}` |
| MongoDB | `localhost:${MONGO_DB_PORT:-27017}` |
| Redis | `localhost:${REDIS_PORT:-6379}` |

> 若 `.env` 有設定 `REDIS_PASSWORD`，Compose 內的 Redis 目前沒有開密碼，需另外加上 `--requirepass`。
> 若 `MAIL_HOST` 是 `localhost`，在容器內需改成 `host.docker.internal`。

### 2b. 本機直接啟動

先自行啟動 MongoDB 與 Redis，然後：

```bash
npm install
npm run start:dev    # 開發模式（watch）
npm run build && npm run start:prod   # 正式模式
```

## 常用指令

| 指令 | 說明 |
| --- | --- |
| `npm run start:dev` | 開發模式啟動 |
| `npm run build` | 編譯到 `dist/` |
| `npm run lint` | ESLint 檢查並自動修正 |
| `npm run format` | Prettier 格式化 |
| `npm test` | 單元測試 |
| `npm run test:cov` | 單元測試並產生覆蓋率報告 |
| `npm run test:e2e` | E2E 測試 |

## 本機 CI（Git Hooks）

使用 [lefthook](https://lefthook.dev) 管理 git hooks，設定在 [lefthook.yml](lefthook.yml)。執行 `npm install` 時會自動安裝，若沒有生效可執行 `npx lefthook install`。

| Hook | 時機 | 檢查項目（平行執行） |
| --- | --- | --- |
| `pre-commit` | `git commit` 時 | 對暫存的 `.ts` 檔：ESLint 自動修正、TypeScript 型別檢查、跑相關的單元測試 |
| `pre-push` | `git push` 時 | 全專案 ESLint、全部單元測試、`nest build` |

只改到非 `.ts` 檔時，`pre-commit` 會自動跳過。緊急時可用以下方式略過一次：

```bash
git commit --no-verify
# 或
LEFTHOOK=0 git commit
```

手動執行 hooks：

```bash
npx lefthook run pre-commit --all-files
npx lefthook run pre-push
```

## 專案結構

```
src/
├── auth/          # 註冊、登入、OAuth 策略、Email 驗證
├── user/          # 會員 CRUD
├── mail/          # 驗證信寄送
├── infra/         # MongoDB schema、Redis 服務
├── common/        # Guard、例外處理、驗證器、加密等共用元件
├── configs/       # 各模組的環境變數設定
└── main.ts        # 進入點
test/              # E2E 測試
```
