'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { ROLE_LABELS, useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import {
  FormAlert,
  PasswordInput,
  PasswordRules,
  passwordRules,
  useFormTimeline,
} from '../_components/form-parts';

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { signUp, user, loading: sessionLoading } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const formRef = useRef<HTMLDivElement>(null);
  useFormTimeline(formRef);

  const next = params.get('next') ?? '/';
  const rules = passwordRules(password);

  /**
   * Every field this form sends is rendered here, so a validation failure is
   * always stated under the field it belongs to — and stated more precisely than
   * the banner's summary of it. The banner is kept for what the fields cannot
   * say: a taken email, or an API that cannot be reached.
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
      const role = await signUp(name, email, password);
      // The server decides the role, so it is worth naming: what someone can
      // reach on their first screen depends on it.
      toast.success('Account created', {
        description: `You are signed in as ${ROLE_LABELS[role] ?? role}.`,
      });
      router.replace(next);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not create the account. Check that the API is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={formRef}>
      <div data-form-step>
        <h2 className="text-2xl font-semibold tracking-tight">Create your account</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Takes one step. You will be signed in straight away.
        </p>
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <FormAlert message={banner} />

        <div data-form-step>
          <Field label="Full name" htmlFor="name" required error={fieldErrors.name}>
            <Input
              id="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              placeholder="Ada Okafor"
              required
              aria-invalid={Boolean(fieldErrors.name)}
            />
          </Field>
        </div>

        <div data-form-step>
          <Field label="Work email" htmlFor="email" required error={fieldErrors.email}>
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
          <Field label="Password" htmlFor="new-password" required error={fieldErrors.password}>
            <PasswordInput
              id="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              required
              aria-invalid={Boolean(fieldErrors.password)}
            />
          </Field>
          <PasswordRules rules={rules} dimmed={password.length === 0} />
        </div>

        <div data-form-step className="pt-1">
          <Button type="submit" className="w-full" loading={submitting} size="lg">
            Create account
          </Button>
        </div>
      </form>

      {/* Sign-up cannot grant its own access level, and saying so up front is
          better than someone wondering why a screen is missing. */}
      <div
        data-form-step
        className="mt-6 flex items-start gap-2.5 rounded-md border border-border bg-muted/50 px-3 py-2.5"
      >
        <ShieldCheck className="mt-px size-4 shrink-0 text-primary" aria-hidden />
        <p className="text-2xs leading-relaxed text-muted-foreground">
          New accounts start with <span className="font-medium text-foreground">Salesperson</span>{' '}
          access — orders and payments. An administrator can widen it from Settings. The first
          account in a new system becomes the administrator.
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-[24rem]" />}>
      <SignupForm />
    </Suspense>
  );
}
