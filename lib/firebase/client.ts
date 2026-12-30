"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";

let cachedClientApp: FirebaseApp | null = null;

export function getFirebaseClientApp(): FirebaseApp {
  if (cachedClientApp) return cachedClientApp;
  const existing = getApps();
  if (existing.length > 0) {
    cachedClientApp = existing[0]!;
    return cachedClientApp;
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;

  if (!apiKey || !projectId) {
    throw new Error(
      "Missing Firebase client configuration. Ensure FIREBASE_API_KEY and FIREBASE_PROJECT_ID are set in .env."
    );
  }

  cachedClientApp = initializeApp({
    apiKey,
    authDomain: `${projectId}.firebaseapp.com`,
    projectId,
    messagingSenderId,
    appId,
  });

  return cachedClientApp;
}

export function getFirebaseClientAuth(): Auth {
  return getAuth(getFirebaseClientApp());
}
