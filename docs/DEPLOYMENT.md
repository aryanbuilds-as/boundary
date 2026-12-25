# Deployment Guide (Free-Tier Stack)

- **Database**: MongoDB Atlas M0 free tier (512 MB storage, shared cluster).
- **Backend**: Render Free Web Service (`rootDir: backend`, build: `npm install`, start: `npm start`).
- **Frontend**: Vercel / Netlify static site (`rootDir: frontend`, build: `npm run build`, output: `dist`).
- **Images (optional future)**: Cloudinary free tier.

## Environment Variables
### Backend
- `NODE_ENV=production`
- `PORT=5000`
- `MONGODB_URI=mongodb+srv://...`
- `JWT_ACCESS_SECRET=<32+ random chars>`
- `JWT_REFRESH_SECRET=<32+ random chars>`
- `CLIENT_URL=https://your-frontend.vercel.app`
- `COOKIE_SECURE=true`

### Frontend
- `VITE_API_BASE_URL=https://your-backend.onrender.com/api/v1`
- `VITE_SOCKET_URL=https://your-backend.onrender.com`

## Initial Platform Admin Provisioning
Run once from a secure terminal with `ALLOW_ADMIN_BOOTSTRAP=true` and `BOOTSTRAP_ADMIN_*` env vars, then immediately unset `ALLOW_ADMIN_BOOTSTRAP`.

## Known Free-Tier Limitations
- Render free services sleep after inactivity (cold-start delay ~30–50s).
- MongoDB Atlas M0 has connection and 512 MB storage limits.
- Long-lived Socket.IO connections reconnect cleanly using the client's REST snapshot recovery handler.
