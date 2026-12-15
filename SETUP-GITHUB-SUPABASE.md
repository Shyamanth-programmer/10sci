# SCIENCE X — WORLDWIDE ACCOUNTS + OFFLINE STUDY

This release supports **many students around the world** through GitHub Pages + Supabase. **GitHub Pages hosts the static website**, while **Supabase Auth and a private database table** provide each student with a cloud account. Students can also study without internet using local device profiles.

**Cloud login is not activated in the ZIP**, because no Supabase project or public project key has been provided. It becomes functional after the one-time setup below. You do not need a custom server or paid code deployment platform.

## Setup for the site owner (one time)

1. **Create a Supabase project** at https://supabase.com/ . Choose a strong project/database password and keep it private. The hosted project may have usage limits based on your plan.
2. Open Supabase Dashboard → **SQL Editor** → new query. Copy the entire file `supabase-setup.sql` and **Run** it. This creates `public.science_x_progress` with Row Level Security policies that restrict each row to its owning student. Check that the table appears in Table Editor.
3. In Supabase Dashboard → Project Settings → **API Keys** (or Connect), copy your **Project URL** and **Publishable** key (or legacy `anon` public key). Open `cloud-config.js`, paste those two values between the quotes, and save. **Never paste a `secret`, `service_role`, or database password key into this file.** The public key is intentionally visible in GitHub; RLS is what protects students.
4. In Supabase Dashboard → Authentication → **Providers** enable Email/Password. Enable **Confirm email** for a public service, especially if minors may use it.
5. Under Authentication → **URL Configuration**, set **Site URL** to your deployed GitHub Pages address (e.g. `https://yourname.github.io/science-x/`) and add that exact address to **Redirect URLs**, plus any custom domain URL. It needs to end in `/` as appropriate. Confirmation/reset links must be able to return to this page.
6. **Important for users worldwide:** Supabase's default SMTP may send only to authorized project/team addresses and has strict low rate limits. Configure **custom SMTP** (or a Send Email hook), verify your sending domain, test a signup to a non-team email, and review your provider's limits and anti-abuse protections. Without this step, most students might not receive confirmation or password-reset emails.
7. Upload the website files and `assets` directory to the **root of your GitHub repository**, with `index.html` at its root. GitHub → repository **Settings → Pages → Deploy from a branch → main / (root)** → Save. Wait until the website URL is shown in the Pages settings; then visit the live site.
8. Test the full flow from **two separate browser profiles or devices**: create two students, mark different topics, answer different quizzes, sign out and back in, and confirm no student sees another's data. Test offline study in a previously loaded browser and then reconnect.

### For a student

* Click **Student profile** (top-right).
* **On this device:** create or switch to a local offline profile. These do **not require internet**, but remain on that device/browser. Local profiles have no password; do not share the same browser profile if you want privacy.
* **Online account:** choose *Create account*, enter your own email/password, confirm email when prompted, then sign in. This account can load progress on another device. You can check **Import progress from this device** during sign-in to transfer existing offline progress.
* During an internet outage: keep studying. Your existing cloud account's browser cache continues working. The app automatically retries upload when online again (while the app is open).
* **Export backup** saves a local JSON file; **Import backup** restores it to the currently signed-in profile. The file can contain personal study records; keep it private.

### What is saved?

* Completed / unchecked topics
* Each quiz answer and the best completed quiz score
* Most recent learning page for **Resume my studies**
* Profiles on this particular browser; cloud accounts can synchronize the above study progress to Supabase

### Security / privacy / important limits

* Passwords are handled by Supabase Auth, **not saved by the Science X progress logic**. Authentication session tokens are stored in browser local storage so a signed-in user can keep studying offline; sign out on shared devices.
* The database uses Supabase Row Level Security so each authenticated user can only access their own progress rows. The public key is **not** a secret.
* The local device profile is **not a secure login** and does not sync automatically. Local data is lost if browser storage is cleared, unless exported.
* If two devices edit exactly the same lesson/quiz while offline, the **last successful sync may win for that item**. Unrelated lessons merge independently.
* GitHub Pages is a static host. Supabase is the additional external service required for worldwide accounts; free tiers have limits, and cloud sync cannot be tested against your actual project until credentials are configured.
* The site is an independent NCERT-aligned study resource with original illustrative assets; it is not an official NCERT product. Verify scientific image details against the textbook.

### Exact files to publish

`index.html`, `app.js`, `accounts.js`, `data.js`, `style.css`, `cloud-config.js`, `sw.js`, `manifest.webmanifest`, and the entire `assets/` directory.

`OPEN-OFFLINE.html` is an optional single-file offline preview (local profiles only); you do **not** need to publish it for GitHub Pages. `supabase-setup.sql` and this setup guide are for the site owner and don't need public hosting.

### Developer documentation

* Supabase Auth: https://supabase.com/docs/guides/auth/passwords
* RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
* API keys: https://supabase.com/docs/guides/getting-started/api-keys
* SMTP limitations: https://supabase.com/docs/guides/auth/auth-smtp
* GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site


## Student progress and daily streaks

Textbook completion tracks **topic lessons marked complete in the 13 primary NCERT chapters**, not illustrations viewed or quiz scores. Chemistry/Physics/Biology percentages use those subject lessons. Formative-only extensions have a separate indicator. The streak counts calendar days when a learner marks a lesson complete or answers at least one quiz question. Merely opening the site does not count; removing a completion checkmark does not create activity. Days follow the local date of the device where study occurred. Cloud accounts sync the dates as independent `activity:YYYY-MM-DD` entries using the existing progress table/RLS rules, so no SQL changes are necessary. Progress and streaks are included in JSON backup/restore.
