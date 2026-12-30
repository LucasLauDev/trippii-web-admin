#!/usr/bin/env node
/**
 * Promote or revoke Firebase Auth admin custom claim for a user by email or UID.
 * Usage:
 *   node scripts/set-admin.mjs user@example.com true
 *   node scripts/set-admin.mjs user@example.com false
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [, , identifier, flagArg = "true"] = process.argv;

if (!identifier) {
  console.error("Usage: node scripts/set-admin.mjs <email-or-uid> [true|false]");
  process.exit(1);
}

const isAdmin = flagArg !== "false";
let serviceAccount;
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
} else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
  serviceAccount = {
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  };
} else {
  console.error(
    "Firebase Admin SDK credentials not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY."
  );
  process.exit(1);
}
initializeApp({ credential: cert(serviceAccount) });

const auth = getAuth();
const user = identifier.includes("@")
  ? await auth.getUserByEmail(identifier)
  : await auth.getUser(identifier);

const existingClaims = user.customClaims || {};
await auth.setCustomUserClaims(user.uid, {
  ...existingClaims,
  admin: isAdmin,
  role: isAdmin ? "admin" : "user",
});

console.log(
  `Updated Firebase Auth custom claims for ${user.email || user.uid} (uid=${user.uid}): admin=${isAdmin}`
);
