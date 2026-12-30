# FitTrack – Smart Gym and Fitness Management System

Full-stack gym management application built with React, Tailwind CSS, Express.js, JWT/bcrypt authentication, persistent storage (SQLite out of the box with Mongoose ODM schemas ready for MongoDB), QR attendance scanning, Recharts analytics, Razorpay verification, Nodemailer email integration, and Cloudinary/local image uploads.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in any optional production credentials (`MONGODB_URI`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `SMTP_*`, `CLOUDINARY_*`).
3. Start the full-stack server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## First-Run Account Setup

- **Administrator**: Visit `/login` and switch to **Claim Admin Account** to create the first bcrypt-hashed administrator account (locks automatically once claimed). You may also set `ADMIN_SETUP_EMAIL` and `ADMIN_SETUP_PASSWORD` in server environment variables.
- **Members**: Register directly via `/register`.
- **Trainers**: Created by the administrator in **Admin → Trainers**.

## Security & Integrations

- Passwords are hashed with `bcryptjs` (cost 12); password hashes are never returned in API responses.
- Sessions use signed JWT tokens held in React memory (`Authorization: Bearer`) with an `HttpOnly; Secure; SameSite=None; Partitioned` cookie and Origin check for mutating requests.
- **Razorpay Payments**: Orders are created on the backend via the Razorpay REST API and HMAC-SHA256 signatures are verified server-side before activating paid memberships. When credentials are unset, checkout returns an honest configuration message rather than simulating success.
- **Email Notifications**: Sent via Nodemailer when `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` are configured. In-app notifications always persist in the database.
- **Database**: Persists immediately to `data/fittrack.sqlite` using parameterized prepared statements (`node:sqlite`). All 13 Mongoose schemas are defined in `server/models/mongooseSchemas.ts` and connect when `MONGODB_URI` is set.
