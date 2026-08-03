import { redirect } from 'next/navigation';

/** The profile panel lives inside Settings; this keeps the account-menu link working. */
export default function ProfileRedirect() {
  redirect('/settings');
}
