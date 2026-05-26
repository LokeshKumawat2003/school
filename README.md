# Multi-School E-Learn Platform

A fresh multi-tenant e-learning system for institutes, schools, and coaching centers. Built from scratch with **Node.js**, **Express**, **MongoDB**, **Mongoose**, **JWT**, and a **React** dashboard UI.

## Features (MVP)

- **Super Admin** — create schools, enable/disable access, platform overview
- **School Admin** — manage teachers, students, classes, attendance, notices
- **Teacher** — schedule lectures, create assignments, join sessions (auto attendance)
- **Student** — join lectures, submit assignments, view attendance and notices
- **Attendance** — recorded on lecture join/leave with present/late status
- **Role-based access** — every API checks role and school scope

## Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [MongoDB](https://www.mongodb.com/try/download/community) running locally (or MongoDB Atlas URI)

## Quick Start

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env   # edit if needed
npm run dev
```

API: `http://localhost:5000`  
Health: `GET http://localhost:5000/api/health`

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

App: `http://localhost:3000`

### 3. Default Super Admin

On first start, the API seeds:

| Email | Password |
|-------|----------|
| admin@e-learn.com | Admin@123 |

Change these in `backend/.env` before production.

## Typical Setup Flow

1. Log in as **Super Admin** → create a school (name, code, school admin email/password).
2. Log in as **School Admin** → create teachers, students, and **classes** (batches only — no single teacher on class).
3. **Teacher ↔ Class** — assign each teacher to one or more classes (many-to-many).
4. **Student ↔ Class** — enroll each student in one or more classes (many-to-many).
5. Log in as **Teacher** → schedule lectures **with a required class**; only assigned classes appear in the dropdown.
6. Log in as **Student** → see lectures/assignments only for enrolled classes.

### Data model (mappings)

| Mapping | Table | Example |
|---------|--------|---------|
| Teacher ↔ Class | `TeacherClassAssignment` | Mr. Sharma → 10-A, 10-B |
| Student ↔ Class | `StudentClassEnrollment` | Rahul → 10-A |
| Lecture | `school` + `classBatch` + `teacher` | Algebra Ch.1 for 10-A |

## Project Structure

```
e-learn/
├── backend/
│   └── src/
│       ├── models/       # School, User, Class, Lecture, Attendance, etc.
│       ├── routes/       # REST API by module
│       ├── middleware/   # JWT auth & RBAC
│       └── utils/        # Seed, attendance helpers
└── frontend/
    └── src/
        ├── api/          # API client
        ├── context/      # Auth state
        └── pages/        # Role dashboards
```

## API Overview

| Module | Base path |
|--------|-----------|
| Auth | `/api/auth` |
| Schools | `/api/schools` (super admin) |
| Users | `/api/users` (school admin) |
| Classes | `/api/classes` |
| Lectures | `/api/lectures` |
| Assignments | `/api/assignments` |
| Attendance | `/api/attendance` |
| Dashboards | `/api/dashboard/*` |
| Notifications | `/api/notifications` |

All protected routes require header: `Authorization: Bearer <token>`.

## Security Notes

- Passwords are hashed with bcrypt.
- JWT carries `userId`, `role`, and `schoolId`.
- School admins and below cannot access other schools’ data.
- Set a strong `JWT_SECRET` in production.

## License

MIT — use freely for your institute or product.
