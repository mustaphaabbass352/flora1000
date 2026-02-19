# Flora Tissues Inventory Assistant

This is a full-stack inventory management system built with React, Express, and SQLite.

## 🚀 Getting Started

### 1. Prerequisites
- Node.js (v18 or higher)
- npm

### 2. Installation
```bash
npm install
```

### 3. Environment Variables
Create a `.env` file in the root directory and add your Gemini API key:
```env
GEMINI_API_KEY=your_api_key_here
```

### 4. Development
To run the app in development mode:
```bash
npm run dev
```

### 5. Production
To build and run the app in production mode:
```bash
npm run build
npm start
```

## ⚠️ Important Note on Hosting
This is a **Full-Stack Application** with a Node.js backend and a SQLite database. 
- **It will NOT work on GitHub Pages**, as GitHub Pages only supports static websites.
- To host this online, you need a provider that supports Node.js, such as:
  - Render
  - Railway
  - Heroku
  - DigitalOcean
  - Vercel (requires some configuration for the Express backend)

## 🛠 Tech Stack
- **Frontend**: React, Tailwind CSS, Lucide Icons, Motion
- **Backend**: Node.js, Express
- **Database**: SQLite (better-sqlite3)
- **AI**: Google Gemini API
