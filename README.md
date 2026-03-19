# User Information Collection Website

A responsive web application for collecting user information with location consent, live tracking, and admin dashboard.

## Features

- Unique username validation
- Optional location collection with user consent
- Live location updates (opt-in)
- Device information collection
- Firebase Firestore storage
- Admin dashboard with user management
- Dark mode support
- Responsive design

## Firebase Setup Instructions

### 1. Create a Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" and follow the steps
3. Enter project name: "location-f4b7a" (or your preferred name)
4. Disable Google Analytics if not needed
5. Click "Create project"

### 2. Register Web App

1. In your Firebase project, click the web icon (</>) to add a web app
2. Register app with nickname (e.g., "User Collection App")
3. Copy the Firebase configuration object
4. Replace the config in both `index.html` and `admin.html`

### 3. Enable Authentication

1. In Firebase Console, go to "Authentication"
2. Click "Get started"
3. Enable "Email/Password" sign-in method
4. Add an admin user:
   - Go to "Users" tab
   - Click "Add user"
   - Enter admin email and password

### 4. Create Firestore Database

1. Go to "Firestore Database"
2. Click "Create database"
3. Start in production mode
4. Choose a location close to you
5. Deploy the security rules from `firebase.rules`

### 5. Set Up Firestore Security Rules

1. In Firestore Database, go to "Rules" tab
2. Copy the rules from `firebase.rules`
3. Update the admin email in the rules:
   ```javascript
   request.auth.token.email == 'your-admin-email@example.com'
   ```

### 6. Optional Hosting Setup

1. Deploy Firebase Hosting if you want the `/admin` route rewrite to work.
2. The included `firebase.json` already points `/admin` to `admin.html`.
