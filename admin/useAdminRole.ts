import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../src/services/firebase';
import {
  isValidAdminRoleLevel,
  resolveAdminAuthorization,
  type AdminAuthorizationResult,
  type AdminRoleLevel,
} from './adminLogic';

export function useAdminRole(input: {
  isAuthorized: boolean;
  firebaseUser: User | null;
}): AdminAuthorizationResult & {
  checkingAdminDoc: boolean;
  adminDocRole: AdminRoleLevel | null;
} {
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [adminDocRole, setAdminDocRole] = useState<AdminRoleLevel | null>(null);
  const [checkingAdminDoc, setCheckingAdminDoc] = useState(false);

  const uid = input.firebaseUser?.uid || '';
  const email = input.firebaseUser?.email || null;
  const emailVerified = Boolean(input.firebaseUser?.emailVerified);

  useEffect(() => {
    if (!input.isAuthorized || !uid || !emailVerified) {
      setHasAdminDoc(false);
      setAdminDocRole(null);
      setCheckingAdminDoc(false);
      return;
    }

    let cancelled = false;
    setCheckingAdminDoc(true);
    getDoc(doc(db, 'admins', uid))
      .then((snap) => {
        if (!cancelled) {
          const exists = snap.exists();
          const rawRole = exists ? snap.data()?.role : null;
          setHasAdminDoc(exists);
          setAdminDocRole(isValidAdminRoleLevel(rawRole) ? rawRole : null);
        }
      })
      .catch(() => {
        // Deployed Firestore rules may not expose /admins/{uid}; fail closed to allowlist check.
        if (!cancelled) {
          setHasAdminDoc(false);
          setAdminDocRole(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingAdminDoc(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [emailVerified, input.isAuthorized, uid]);

  const authorization = resolveAdminAuthorization({
    isAuthorized: input.isAuthorized,
    email,
    emailVerified,
    hasAdminDoc,
  });

  return {
    ...authorization,
    checkingAdminDoc,
    adminDocRole,
  };
}
