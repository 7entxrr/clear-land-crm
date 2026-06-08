'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  createUserWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const googleProvider = new GoogleAuthProvider();

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const unsubscribe = onAuthStateChanged(auth, (u) => {
        setUser(u);
        setLoading(false);
      });
      return unsubscribe;
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  }, []);

  const signIn = async (email: string, password: string) => {
    try {
      // Try Firebase Auth first (works after first login)
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: unknown) {
      const code = (err as { code?: string }).code ?? '';

      // If user doesn't exist in Firebase Auth yet, check Firestore admin collection
      if (
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-email' ||
        code === 'auth/wrong-password'
      ) {
        let userData = null;

        // Check admin collection
        const adminSnap = await getDocs(
          query(collection(db, 'admin'), where('email', '==', email.trim())),
        );

        if (!adminSnap.empty) {
          userData = adminSnap.docs[0]!.data();
        } else {
          // Check employees collection for managers/team leads
          const empSnap = await getDocs(
            query(collection(db, 'employees'), where('email', '==', email.trim())),
          );

          if (!empSnap.empty) {
            const employee = empSnap.docs[0]!.data();
            // Only allow login for managers and admins
            if (employee.role === 'Manager' || employee.role === 'Admin') {
              userData = employee;
            }
          }

          if (!userData) {
            // Check receptionists collection
            const recSnap = await getDocs(
              query(collection(db, 'receptionists'), where('email', '==', email.trim())),
            );
            if (!recSnap.empty) {
              userData = recSnap.docs[0]!.data();
            }
          }
        }

        if (!userData) throw err; // not found — re-throw original error

        if (userData.password !== password) {
          throw new Error('Invalid email or password.');
        }

        // Credentials match in Firestore — create Firebase Auth user and sign in
        try {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          if (userData.name) {
            await updateProfile(cred.user, { displayName: userData.name });
          }
        } catch (createErr: unknown) {
          const createCode = (createErr as { code?: string }).code ?? '';
          if (createCode === 'auth/email-already-in-use') {
            // User exists in Auth but with different password — just sign in
            await signInWithEmailAndPassword(auth, email.trim(), password);
          } else {
            throw createErr;
          }
        }
      } else {
        throw err;
      }
    }
  };

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signUp = async (email: string, password: string) => {
    await createUserWithEmailAndPassword(auth, email, password);
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signInWithGoogle, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
