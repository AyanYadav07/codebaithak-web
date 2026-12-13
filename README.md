# codebaithak.com

```
public/index.html      Homepage (courses, AI Interviewer section, rooms, FAQ)
public/course.html     Course pages, login, payment, video player, My courses
public/legal.html      Terms / Privacy / Refunds / Delivery / Contact  ← fill in the orange blanks
public/assets/logo.png
public/fonts/          Drop LEMONMILK-Bold.otf + LEMONMILK-Regular.otf here
courses.js             ← YOUR COURSES: titles, prices, lessons, YouTube IDs
server.js              The backend (AI Interviewer + payments + video unlocking)
prompts.js             AI Interviewer instructions
supabase.sql           Database table — run once in Supabase
build-demo.mjs         Run `node build-demo.mjs` after editing courses.js
```

## How it works
1. Student opens a course → sees lessons (locked) + one free preview.
2. Clicks **Buy** → logs in (Google or emailed code) → pays on Razorpay.
3. Server checks Razorpay's signature, saves the purchase in Supabase, unlocks the course.
4. The Drive file IDs for paid lessons are only ever sent to logged-in buyers, and the
   Drive "open in new window" button is blocked in the player.
5. A Razorpay webhook also unlocks the course if the student closes the tab mid-payment.

---

## Setup (about 1 hour, once)

### 1. Add your courses (Google Drive)
1. Make a Drive folder "Code Baithak Courses" with a sub-folder per course. Upload MP4s (1080p is plenty).
2. Wait until Drive finishes processing each video (it plays in Drive itself).
3. Right-click a video → **Share** → General access: **Anyone with the link → Viewer**.
4. In that Share box click the **gear icon** → untick **"Viewers and commenters can see the option to
   download, print and copy"**.
5. Copy link → it looks like `drive.google.com/file/d/`**`1AbC...xyz`**`/view`. Put the bold part
   in `courses.js` as `drive: "1AbC...xyz"`. Set titles and prices.
6. Run `node build-demo.mjs` (optional; only affects the offline preview).

Tip: use a separate Google account just for course videos, not your personal one.

### 2. Supabase (login + database)
1. supabase.com → New project (region: Mumbai). Save the database password.
2. **SQL Editor → New query** → paste all of `supabase.sql` → **Run**.
3. **Project Settings → API** → copy *Project URL*, *anon public* key, *service_role* key.
4. **Authentication → URL Configuration**
   - Site URL: `https://codebaithak.com`
   - Redirect URLs: add `https://codebaithak.com/course.html` and `http://localhost:3000/course.html`
5. **Authentication → Email Templates → Magic Link**: make sure the body contains `{{ .Token }}`
   so students get a 6-digit code, e.g. `Your Code Baithak login code is {{ .Token }}`.
6. Free Supabase email is limited to a few emails per hour. Before launch, set up custom SMTP
   (**Authentication → Emails → SMTP**) with Resend or Brevo (both have free tiers).

### 3. Google login
1. console.cloud.google.com → new project → **APIs & Services → OAuth consent screen**
   (External, app name "Code Baithak", your email, add `codebaithak.com` as authorized domain).
2. **Credentials → Create credentials → OAuth client ID → Web application**.
   Authorized redirect URI: the callback URL shown in Supabase → Authentication → Providers → Google
   (looks like `https://xxxx.supabase.co/auth/v1/callback`).
3. Paste the Client ID + Secret into Supabase → Authentication → Providers → Google → Enable.

### 4. Razorpay
1. dashboard.razorpay.com → sign up, complete KYC. Razorpay checks your site has the pages in
   `legal.html`, so fill in the blanks and deploy first.
2. Start in **Test Mode**: Account & Settings → API Keys → Generate. Copy Key ID + Secret.
3. **Webhooks → Add**: URL `https://codebaithak.com/api/razorpay/webhook`, choose a secret,
   events: `order.paid` and `payment.captured`.
4. Test a purchase with Razorpay's test UPI/card. When it works, switch to **Live Mode**,
   generate live keys + a live webhook, and replace the three Razorpay values on Render.

### 5. Render (hosting)
Environment variables (Render → your service → Environment) — see `.env.example`:
`ANTHROPIC_API_KEY, MODEL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET`
Build: `npm install` · Start: `node server.js`

**Never** put the service_role key, Razorpay secret or Anthropic key in any file in `public/`
or on GitHub.

## Everyday tasks
- **New lesson:** upload to Drive (steps above), add it to `courses.js` on GitHub → commit → Render redeploys.
- **Give someone a course free:** see the comment at the bottom of `supabase.sql`.
- **See sales:** Razorpay dashboard. **See who owns what:** Supabase → Table Editor → purchases.
- **Refund:** refund in Razorpay, then delete their row in `purchases`.
