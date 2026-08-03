'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { FormAlert, PasswordInput, useFormTimeline } from '../_components/form-parts';

const DEMO_ACCOUNTS = [
  { role: 'Administrator', email: 'admin@ims.local', password: 'Admin@123', scope: 'Users and settings' },
  { role: 'Manager', email: 'manager@ims.local', password: 'Manager@123', scope: 'Purchasing and reports' },
  { role: 'Salesperson', email: 'sales@ims.local', password: 'Sales@123', scope: 'Orders and payments' },
  { role: 'Warehouse staff', email: 'warehouse@ims.local', password: 'Warehouse@123', scope: 'Receiving and shipping' },
];

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { signIn, user, loading: sessionLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const formRef = useRef<HTMLDivElement>(null);
  useFormTimeline(formRef);

  const next = params.get('next') ?? '/';

  /**
   * Both fields this form sends are rendered here, so a validation failure is
   * always stated under the field it belongs to. The banner is kept for what the
   * fields cannot say — wrong credentials, a locked account, an unreachable API.
   */
  const banner = Object.keys(fieldErrors).length > 0 ? null : error;

  useEffect(() => {
    if (!sessionLoading && user) router.replace(next);
  }, [sessionLoading, user, router, next]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      await signIn(email, password);
      router.replace(next);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not sign in. Check that the API is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fill = (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
    setFieldErrors({});
  };

  return (
    <div ref={formRef}>
      <div data-form-step>
        <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use your work email. Sessions can be revoked from Settings at any time.
        </p>
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <FormAlert message={banner} />

        <div data-form-step>
          <Field label="Email" htmlFor="email" required error={fieldErrors.email}>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              placeholder="you@company.com"
              required
              aria-invalid={Boolean(fieldErrors.email)}
            />
          </Field>
        </div>

        <div data-form-step>
          <Field label="Password" htmlFor="password" required error={fieldErrors.password}>
            <PasswordInput
              id="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
              required
              aria-invalid={Boolean(fieldErrors.password)}
            />
          </Field>
        </div>

        <div data-form-step className="pt-1">
          <Button type="submit" className="w-full" loading={submitting} size="lg">
            Sign in
          </Button>
        </div>
      </form>

      <div data-form-step className="mt-7">
        <p className="eyebrow mb-2">Demo accounts</p>
        {/* One column on a handset: two would truncate what each role can reach,
            which is the only reason the scope line is there. */}
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              <button
                type="button"
                onClick={() => fill(account)}
                className="w-full rounded-md border border-border px-2.5 py-2 text-left transition-colors duration-150 ease-instrument hover:border-primary/40 hover:bg-muted"
              >
                <span className="block text-xs font-medium">{account.role}</span>
                <span className="block truncate text-2xs text-muted-foreground">{account.scope}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-2xs text-muted-foreground">
          Pick one to fill the form. Seeded by <span className="ident">npm run seed</span> in the
          server package.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-[24rem]" />}>
      <LoginForm />
    </Suspense>
  );
}
