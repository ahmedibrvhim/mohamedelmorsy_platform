# منصة المُرسي

React + Vite + CSS.

## Run
    npm install
    npm run dev

## Deploy (Vercel)
Framework: Vite · Build: `npm run build` · Output: `dist`

## Files
- `src/pages/Intro.jsx` — first page (picture, title, button)
- `src/pages/Home.jsx` — home page
- `src/components/` — navbar, sidebar and the layout that holds them
- `src/links.js` — menu names and addresses
- `src/firebase.js` — Firebase project settings
- `src/auth.jsx` — Google sign-in and sign-out
- `src/pages/Login.jsx` — login page (`/login`)
- `src/styles.css` — colors, sizes, animation
- `src/assets/hero-pic.jpg` — picture on the first page

## Firebase console (needed once)
1. Authentication → Get started → Sign-in method → Google → Enable → pick a support email → Save.
2. Authentication → Settings → Authorized domains → add `localhost` (for testing) and your Vercel domain.

## Payments
The price and numbers are in `src/subscription.js`. Students send a request from the journey page; the teacher confirms it in `/students`. Publish `firestore.rules` again after this update.

## Profiles (needed once, or saving will fail)
3. Firestore Database → Create database → production mode.
4. Firestore Database → Rules → paste the contents of `firestore.rules` → Publish.

Four-word name, mobile number (also saved as the code), governorate, city, grade, subject and picture are stored in `users/{uid}`. Grades and subjects are listed in `src/levels.js`.

## Chat cleanup
The teacher can delete a conversation from its header. Conversations with no new message for 3 days (10 if unread) are deleted, with their pictures, when the teacher opens the chat (checked once a day). Change `KEEP_DAYS` in `src/chat.js`.

The teacher can block a student from the conversation or from `/students`. Publish `firestore.rules` again after this update.
