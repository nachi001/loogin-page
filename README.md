# Login System

A responsive login, signup, password-recovery, and dashboard application built with plain HTML/CSS/JavaScript, Node.js, Express, and Supabase Auth/PostgreSQL. The Express server serves the frontend and API from one origin. Supabase handles password storage and authentication; this app never stores passwords itself.

## Project structure

```text
Login_System/
├── frontend/
│   ├── dashboard.html
│   ├── forgot-password.html
│   ├── index.html
│   ├── reset-password.html
│   ├── script.js
│   ├── signup.html
│   └── style.css
├── backend/
│   ├── routes/
│   │   └── auth.js
│   ├── supabase/
│   │   └── schema.sql
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   ├── server.js
│   └── supabase.js
├── .gitignore
└── README.md
```

## Step 1: Install Node.js

Install Node.js 22 or newer, then open a terminal in this project folder.

## Step 2: Create a Supabase project

1. Create a project at [supabase.com](https://supabase.com/) and wait for its database to finish provisioning.
2. In the Supabase project, open **SQL Editor**, create a query, paste the contents of `backend/supabase/schema.sql`, and run it. This creates the `profiles` table, its signup trigger, and a row-level security policy so each signed-in user can read only their own profile.
3. Open **Project Settings → API** (or **API Keys**) and copy the project URL and the publishable key. For older projects, the `anon` key can be used instead. Do not use the `service_role` or secret key in this application.
4. Open **Authentication → URL Configuration** and add `http://localhost:5000/reset-password.html` to the **Redirect URLs** allow list.
5. In **Authentication → Providers → Email**, decide whether to require email confirmation. If enabled, a new user must confirm their email before they can log in.

## Step 3: Configure environment variables

In the project terminal, run:

```powershell
Copy-Item backend\.env.example backend\.env
```

Open `backend/.env` and replace the example values:

```dotenv
PORT=5000
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-publishable-or-anon-key
SUPABASE_RESET_REDIRECT_URL=http://localhost:5000/reset-password.html
```

`SUPABASE_ANON_KEY` is the project publishable/anon key, not the service-role secret. It stays in the backend environment in this project. Never commit `backend/.env` or put a service-role key in browser code.

## Step 4: Install backend packages

```powershell
cd backend
npm install
```

## Step 5: Start the application

From the `backend` folder:

```powershell
npm run dev
```

Open [http://localhost:5000](http://localhost:5000) in your browser. Keep the terminal running. Use `npm start` for a normal (non-watch) start. Do not open the HTML files directly from disk; the Express server serves them and provides the `/api` endpoints.

## Step 6: Try the application

1. Select **Create an account**, enter a name, email, and password (at least 8 characters), and submit.
2. If email confirmation is on, open the confirmation email first. Then return to the sign-in page.
3. Sign in with the registered email and password. A successful sign-in opens the protected dashboard.
4. On the dashboard, confirm that your profile name and email are shown.
5. Select **Sign out** and confirm that you return to sign-in; opening the dashboard again redirects you back.
6. To test recovery, select **Forgot password?**, request a link for your account, follow it from your email, and set a new password on the reset page.

The health endpoint at `http://localhost:5000/api/health` should return `{"status":"ok"}`. Real signup/login/logout and email delivery require a correctly configured Supabase project and cannot be tested with placeholder credentials.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | Create a Supabase Auth user and profile |
| `POST` | `/api/auth/login` | Verify credentials with Supabase Auth |
| `POST` | `/api/auth/refresh` | Renew an expired access token |
| `POST` | `/api/auth/logout` | Revoke the current Supabase session |
| `POST` | `/api/auth/forgot-password` | Send a recovery link |
| `PUT` | `/api/auth/password` | Set a new password from a valid recovery session |
| `GET` | `/api/auth/profile` | Return the authenticated user's own profile |

Protected endpoints require `Authorization: Bearer <access_token>`. The frontend stores the Supabase access and refresh tokens in browser local storage so a user remains signed in across page loads; the API verifies the access token with Supabase and queries profiles under that user's token, subject to RLS. For high-risk production applications, consider replacing browser token storage with a carefully designed secure, HTTP-only cookie session.

## Troubleshooting

- **Missing environment variables:** Confirm `backend/.env` exists and has the URL and publishable/anon key; restart the server after changing it.
- **Redirect URL not allowed:** Add the exact reset URL from `SUPABASE_RESET_REDIRECT_URL` to Supabase's Redirect URLs.
- **Profile not found:** Run `backend/supabase/schema.sql` in the correct Supabase project before signing up.
- **Email not arriving:** Check spam and the Supabase Auth email settings. The default email provider may have sending limits.
- **Port already in use:** Set a different `PORT` in `backend/.env` and update the browser URL and Supabase redirect allow list accordingly.
