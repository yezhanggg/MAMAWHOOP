# 妈妈的健康 — a simple Chinese Whoop dashboard

A big-text web page, in Simplified Chinese, that shows your mom's real Whoop data:

| Card | What it shows |
| --- | --- |
| 今日恢复 | Recovery score in a green / yellow / red ring with one line of advice, resting heart rate, HRV, blood oxygen, skin temperature |
| 今日活动量 | Strain (0–21), calories in 千卡, average and max heart rate |
| 昨晚睡眠 | Total sleep, bedtime and wake time, a bar per sleep stage, sleep needed, performance, efficiency, breathing rate, disturbances, and today's naps |
| 今天的运动 | Today's workouts with sport names translated, strain, heart rate, distance, climb and time in each intensity zone |
| 最近 7 天 | Charts of recovery, sleep, strain, resting heart rate and HRV for the last 7 days, with averages, each night's sleep stages, a day-by-day list with that day's sleep stages and workouts, a table of all the numbers and her profile |

A 「大字」 button makes all text bigger, and the choice is remembered.

<img src="docs/preview.png" alt="Preview of the dashboard with sample data" width="320">

## Two pages

| Address | For | Look |
| --- | --- | --- |
| `/` | Mom | Simplified Chinese, large rounded cards, 大字 button |
| `/ye` | Ye | English, "Body Log" terminal-style theme |

Both pages show the same sections and the data of whoever is signed in **in that browser**. Each person signs in on their own phone with their own Whoop account. The text for both languages lives side by side in `app/dashboard.tsx`.

## Refreshing

- A bar at the bottom of the screen switches between 今天, 睡眠 and 7天. The **刷新** button sits next to it and fetches the newest data from Whoop straight away.
- The page also refreshes by itself when it is opened, when she switches back to it, and every 3 minutes while it stays open.
- The data comes from Whoop's servers, not from the band. If numbers look old, she should open the
  **Whoop app** first so the band syncs, then tap 刷新.
- Whoop's API has no live heart rate, so the page shows summaries of her day.

## Set up (about 15 minutes)

### 1. Deploy to Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import this GitHub repository.
2. Deploy once with the defaults. Note the address you get, e.g. `https://mamawhoop.vercel.app`.
   (The page will say "还差一步设置" until step 3 is done.)

### 2. Register a Whoop developer app (free)

Sign in at [developer-dashboard.whoop.com/apps/create](https://developer-dashboard.whoop.com/apps/create) with any Whoop account (yours or your mom's) and fill in the form. Replace `YOUR-SITE.vercel.app` with your address from step 1.

| Field | What to enter |
| --- | --- |
| Name | `WHOOP 中文看板` (shown on the Whoop consent screen) |
| Logo | Upload `app/icon.png` from this repository (512×512) |
| Contacts | Your email |
| Privacy Policy | `https://YOUR-SITE.vercel.app/privacy` (this page is included in the app) |
| Redirect URL #1 | `https://YOUR-SITE.vercel.app/api/auth/callback` |
| Redirect URL #2 (optional) | `http://localhost:3000/api/auth/callback`, only if you want to run it on your computer |
| Scopes | `read:recovery`, `read:cycles`, `read:sleep`, `read:workout`, `read:profile`. Tick `read:body_measurement` too: it provides height, weight and personal max heart rate. |
| Webhooks | Leave empty. The app does not use webhooks; it fetches fresh data on every refresh. |

The app asks for the `offline` scope by itself at login, so she stays signed in.

After you click **Create App**, copy the **Client ID** and **Client Secret**.

### 3. Add the settings in Vercel

In the Vercel project: Settings → Environment Variables. Add:

| Name | Value |
| --- | --- |
| `WHOOP_CLIENT_ID` | Client ID from Whoop |
| `WHOOP_CLIENT_SECRET` | Client Secret from Whoop |
| `SESSION_SECRET` | Any long random text. Generate one with the command below |

```bash
openssl rand -hex 32
```

Then redeploy (Deployments → ⋯ → Redeploy) so the settings take effect.

### 4. On your mom's phone

1. Open the site and tap **登录**.
2. Sign in with **her** Whoop account and approve.
3. Add the page to the home screen:
   - iPhone: Safari → Share → 添加到主屏幕
   - Android: Chrome → ⋮ → 添加到主屏幕

She stays signed in. The page renews its Whoop access by itself.

## Preview without a Whoop account

Open `/?demo=1` on the site to see the page with sample data.

## Run it on your computer

```bash
npm install
```

```bash
cp .env.example .env.local
```

Fill in `.env.local`, add `http://localhost:3000/api/auth/callback` as a second Redirect URL in the Whoop dashboard, then:

```bash
npm run dev
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Whoop shows a `redirect_uri` error at login | The Redirect URL in the Whoop dashboard must match the site address exactly. If you use a custom domain, also set `WHOOP_REDIRECT_URI` in Vercel to that exact URL. |
| Page says "还差一步设置" | One of the three settings is missing in Vercel, or you have not redeployed since adding them. |
| She is asked to log in again | Tap 登录 once more. This happens if she signs in on a second device with the same browser data copied, clears her browser data, or if `SESSION_SECRET` was changed. |
| Numbers are old | Open the Whoop app to sync the band, then tap 刷新. |
| Recovery says "正在计算中" | Whoop has not finished scoring the night yet. Try again in a few minutes. |

## How it works

- Next.js (App Router). No database.
- `lib/whoop.ts` talks to the Whoop API v2 (`/developer/v2/cycle`, `/recovery`, `/activity/sleep`, `/activity/workout`, `/user/profile/basic`).
- Her Whoop tokens are stored in an encrypted, httpOnly cookie on her phone (`lib/session.ts`); the client secret stays on the server.
- One refresh costs 6 Whoop requests. Whoop's default limit is 100 per minute and 10,000 per day.
- Whoop limits a new developer app to a small number of users without review, which is fine for one family.
- To switch to Traditional Chinese, the text lives in `app/page.tsx` and `lib/sports.ts`.
