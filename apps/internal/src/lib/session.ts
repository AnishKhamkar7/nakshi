import { headers } from 'next/headers';
import { auth } from '@starter/auth/auth';

export async function getSessionUser() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return null;
  }

  return session.user;
}
