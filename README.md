# Brace Hill Academy authentication

The Express API uses MongoDB for staff accounts and sessions. For local development, set `VITE_AUTH_API_URL=http://127.0.0.1:5000` in the frontend `.env`. In the backend `.env`, set `FRONTEND_ORIGINS=http://127.0.0.1:5173,http://127.0.0.1:5174` and configure `JWT_SECRET`. Start Express with `npm start` and Vite with `npm run dev`.

Generate a separate JWT signing secret for each environment with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Set it as `JWT_SECRET` on the backend only. Login and password change return a 12-hour token. The frontend stores it in local storage and sends it as `Authorization: Bearer <token>`. Logout revokes the session in MongoDB.

## First administrator

To create the first administrator through the API, set a temporary `ADMIN_BOOTSTRAP_TOKEN` on the backend. Generate a random token with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Send `POST /api/auth/bootstrap-admin` with `Authorization: Bearer <token>`, `Content-Type: application/json`, and a body containing `name`, `email`, and `password`. A successful request returns HTTP 201. Remove the token from the server environment after setup. Additional administrators can be created through the authenticated `POST /api/auth/users` endpoint.

Keep the existing `MONGO_URL` in the backend environment. Run `npm run create-admin` from this directory in an interactive terminal. Enter the administrator's name and email, then enter and confirm a password at the hidden prompts. Use at least 10 characters with a letter and number, within bcrypt's 72-byte limit. The command never overwrites an existing account.

Sign in through the staff portal and open **Staff accounts** to create teacher or administrator logins. New teacher accounts use `TEACHER_DEFAULT_PASSWORD` from the backend `.env` file as a temporary password. Teachers must replace it before opening the portal. The configured password must contain at least 10 characters, including a letter and number, and be at most 72 bytes. Restart Express after changing it. Changing the setting applies to subsequently created teacher accounts. Administrator accounts require an individually entered password.

For a teacher's classroom access, use their account email on the teacher's directory record and assign that record to a classroom. The shared academic workspace stores the directory, class and subject assignments, terms, grade rules, assessment marks, and report details in MongoDB. On initial setup it uses any academic records in the first administrator's browser. Open the administrator workspace first from the browser that holds the records you want to carry forward. Previously entered marks that exist only in another browser are not imported automatically.

Existing browser demo accounts are separate from the API. Set `VITE_AUTH_MODE=demo` to run the existing offline demo intentionally. API mode provisions accounts through administrators and does not use the demo registration, password reset, or simulated email pages.

## Deployment

Set Render's **Health Check Path** to `/api/health`. The endpoint returns HTTP 200 when the API can reach MongoDB and HTTP 503 otherwise. It does not require a token.

Academic setup uses the separate `/api/term-configurations`, `/api/grade-configurations`, `/api/subjects`, and `/api/classrooms` collections. After upgrading an older installation, review those pages and configure the active term and classroom teachers before entering marks. Legacy setup records are not copied automatically. Student records, marks and report details continue to use `/api/academics`.

### Access from school computers

Open the deployed frontend address in a browser.

### Assessment test records

Run `npm run seed:assessments` against a development database to add two sample students and their marks under **Primary 4 (Assessment Test)**. The seed reuses the active term when available and preserves existing records on repeat runs. An administrator can see the samples under **Assessments & exams** and **Student report cards**.

### Active term

Set the start and end dates in **Term configuration**. The backend determines the active term from Ghana calendar dates (UTC) using an indexed query. Both dates are inclusive. If terms overlap, the latest start date wins, with the highest term ID breaking ties. During a gap, the dashboard shows no active term and teacher mark entry is unavailable.

Set `VITE_AUTH_API_URL` to the HTTPS Express API origin before building the frontend. The frontend adds paths such as `/api/auth/login` and `/api/dashboard`. Add the deployed frontend origin to the backend's comma-separated `FRONTEND_ORIGINS`, and configure `JWT_SECRET` in the backend service environment. Express uses the deployment's `PORT` variable and defaults to `5000` locally.

The API exposes `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, and `PATCH /api/auth/me`. Listing or creating staff via `/api/auth/users` requires a current administrator session. Future protected API routes can reuse `requireAuth` and `requireRole` from `middlewares/verify.js`.

