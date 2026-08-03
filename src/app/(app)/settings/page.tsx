'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CircleCheck, CircleX, Play, RefreshCw, Save, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth, ROLE_LABELS } from '@/lib/auth-context';
import { humanise, num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import type { Role, SettingsPayload, SystemStatus } from '@/lib/types';

const GROUP_LABELS: Record<string, { title: string; blurb: string }> = {
  company: { title: 'Company', blurb: 'Appears on invoices and outbound email.' },
  finance: { title: 'Finance', blurb: 'Currency, default tax and payment terms.' },
  inventory: { title: 'Inventory', blurb: 'Reorder thresholds, reservation window and expiry warnings.' },
  notifications: { title: 'Notifications', blurb: 'Which events trigger email or SMS.' },
};

export default function SettingsPage() {
  const { can, isRole } = useAuth();
  const settings = useApi<SettingsPayload>('/settings');
  const system = useApi<SystemStatus>('/settings/system');
  const roles = useApi<Array<{ role: Role; label: string; permissionCount: number; permissions: string[] }>>(
    '/users/roles'
  );

  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [runningJob, setRunningJob] = useState<string | null>(null);

  useEffect(() => {
    if (settings.data) setDraft(settings.data.flat);
  }, [settings.data]);

  const dirtyKeys = Object.keys(draft).filter(
    (key) => JSON.stringify(draft[key]) !== JSON.stringify(settings.data?.flat[key])
  );

  const save = async () => {
    if (!dirtyKeys.length) return;
    setSaving(true);
    try {
      await api.patch('/settings', {
        updates: dirtyKeys.map((key) => ({ key, value: draft[key] })),
      });
      toast.success(`${dirtyKeys.length} setting${dirtyKeys.length === 1 ? '' : 's'} saved`);
      settings.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save these settings');
    } finally {
      setSaving(false);
    }
  };

  const runJob = async (name: string) => {
    setRunningJob(name);
    try {
      await api.post(`/settings/jobs/${name}/run`);
      toast.success(`${humanise(name.replace(/-/g, ' '))} finished`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'That job did not run');
    } finally {
      setRunningJob(null);
    }
  };

  const flushCache = async () => {
    try {
      const result = await api.del<{ keysRemoved: number }>('/settings/cache');
      toast.success(`${num(result.data.keysRemoved)} cache keys cleared`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not flush the cache');
    }
  };

  if (settings.error) return <ErrorState error={settings.error} onRetry={settings.refetch} />;

  return (
    <>
      <PageHeader
        eyebrow="Insight"
        title="Settings"
        description="Configuration that changes how the system behaves, plus the health of every integration."
        actions={
          can('settings:write') && (
            <Button onClick={save} loading={saving} disabled={!dirtyKeys.length}>
              <Save aria-hidden />
              {dirtyKeys.length ? `Save ${dirtyKeys.length} change${dirtyKeys.length === 1 ? '' : 's'}` : 'Saved'}
            </Button>
          )
        }
      />

      <Tabs defaultValue="configuration">
        <TabsList>
          <TabsTrigger value="configuration">Configuration</TabsTrigger>
          <TabsTrigger value="system">System health</TabsTrigger>
          <TabsTrigger value="roles">Roles &amp; permissions</TabsTrigger>
          <TabsTrigger value="account">Your account</TabsTrigger>
        </TabsList>

        <TabsContent value="configuration" className="space-y-4">
          {settings.loading ? (
            <Skeleton className="h-64" />
          ) : (
            Object.entries(settings.data?.groups ?? {}).map(([group, entries]) => (
              <Card key={group}>
                <CardHeader>
                  <div>
                    <CardEyebrow>{GROUP_LABELS[group]?.title ?? humanise(group)}</CardEyebrow>
                    <CardTitle className="mt-0.5">{GROUP_LABELS[group]?.blurb ?? ''}</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
                  {entries.map((entry) => {
                    const value = draft[entry.key];
                    const dirty = dirtyKeys.includes(entry.key);
                    const id = `setting-${entry.key.replace(/\./g, '-')}`;
                    const label = humanise(entry.key.split('.').pop() ?? entry.key).replace(
                      /([a-z])([A-Z])/g,
                      '$1 $2'
                    );

                    if (typeof entry.value === 'boolean') {
                      return (
                        <div
                          key={entry.key}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-md border px-3 py-2',
                            dirty ? 'border-primary/40 bg-primary/5' : 'border-border'
                          )}
                        >
                          <div>
                            <label htmlFor={id} className="text-xs font-medium">
                              {label}
                            </label>
                            {entry.description && (
                              <p className="mt-0.5 text-2xs text-muted-foreground">{entry.description}</p>
                            )}
                          </div>
                          <Switch
                            id={id}
                            checked={Boolean(value)}
                            disabled={!can('settings:write')}
                            onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, [entry.key]: checked }))}
                          />
                        </div>
                      );
                    }

                    const isNumber = typeof entry.value === 'number';

                    return (
                      <Field
                        key={entry.key}
                        label={label}
                        htmlFor={id}
                        description={entry.description}
                        hint={dirty ? 'unsaved' : undefined}
                      >
                        <Input
                          id={id}
                          type={isNumber ? 'number' : 'text'}
                          value={String(value ?? '')}
                          disabled={!can('settings:write')}
                          className={dirty ? 'border-primary/50' : undefined}
                          onChange={(event) =>
                            setDraft((prev) => ({
                              ...prev,
                              [entry.key]: isNumber ? Number(event.target.value) : event.target.value,
                            }))
                          }
                        />
                      </Field>
                    );
                  })}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="system" className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Integrations</CardEyebrow>
                <CardTitle className="mt-0.5">What is connected</CardTitle>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={system.refetch} aria-label="Refresh status">
                <RefreshCw aria-hidden />
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {system.loading ? (
                <Skeleton className="h-40" />
              ) : (
                <ul className="divide-y divide-border">
                  {[
                    {
                      name: 'MongoDB transactions',
                      ok: system.data?.integrations.mongoTransactions ?? false,
                      detail: system.data?.integrations.mongoTransactions
                        ? 'Replica set detected — multi-document rollback is available'
                        : 'Standalone deployment: writes fall back to optimistic locking only',
                      required: true,
                    },
                    {
                      name: 'Redis',
                      ok: system.data?.integrations.redis.healthy ?? false,
                      detail: system.data?.integrations.redis.enabled
                        ? system.data.integrations.redis.healthy
                          ? 'Caching, rate limiting and session revocation active'
                          : 'Enabled but unreachable — running in cache-bypass mode'
                        : 'Disabled: caching and session revocation are off',
                    },
                    {
                      name: 'Elasticsearch',
                      ok: system.data?.integrations.elasticsearch.healthy ?? false,
                      detail: system.data?.integrations.elasticsearch.enabled
                        ? system.data.integrations.elasticsearch.healthy
                          ? 'Fuzzy search, synonyms and facets active'
                          : 'Enabled but unreachable — search falls back to MongoDB'
                        : 'Disabled: search falls back to MongoDB',
                    },
                    {
                      name: 'AWS S3',
                      ok: Boolean(system.data?.integrations.s3.enabled),
                      detail: system.data?.integrations.s3.enabled
                        ? `Bucket ${system.data.integrations.s3.bucket}`
                        : 'Disabled: uploads are written to local disk',
                    },
                    {
                      name: 'Email (SMTP)',
                      ok: Boolean(system.data?.integrations.smtp.enabled),
                      detail: system.data?.integrations.smtp.enabled
                        ? `Sending via ${system.data.integrations.smtp.host}`
                        : 'Disabled: messages are logged instead of sent',
                    },
                    {
                      name: 'SMS',
                      ok: Boolean(system.data?.integrations.sms.enabled),
                      detail: system.data?.integrations.sms.enabled
                        ? `Provider: ${system.data.integrations.sms.provider}`
                        : 'Ready to wire up — register a provider and set SMS_ENABLED',
                    },
                  ].map((row) => (
                    <li key={row.name} className="flex items-start gap-3 py-2.5">
                      {row.ok ? (
                        <CircleCheck className="mt-0.5 size-4 shrink-0 text-state-ok" aria-hidden />
                      ) : (
                        <CircleX
                          className={cn('mt-0.5 size-4 shrink-0', row.required ? 'text-state-out' : 'text-muted-foreground')}
                          aria-hidden
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{row.name}</p>
                        <p className="text-xs text-muted-foreground">{row.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {isRole('admin') && (
            <Card>
              <CardHeader>
                <div>
                  <CardEyebrow>Maintenance</CardEyebrow>
                  <CardTitle className="mt-0.5">Background jobs</CardTitle>
                </div>
                <Button variant="secondary" size="sm" onClick={flushCache}>
                  <Trash2 aria-hidden />
                  Flush cache
                </Button>
              </CardHeader>
              <CardContent className="pt-1">
                <ul className="divide-y divide-border">
                  {(system.data?.jobs ?? []).map((job) => (
                    <li key={job} className="flex items-center justify-between gap-3 py-2">
                      <div>
                        <p className="text-sm font-medium">{humanise(job.replace(/-/g, ' '))}</p>
                        <p className="ident text-muted-foreground">{job}</p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={runningJob === job}
                        onClick={() => runJob(job)}
                      >
                        <Play aria-hidden />
                        Run now
                      </Button>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-2xs text-muted-foreground">
                  Environment {system.data?.environment} · version {system.data?.version} · up for{' '}
                  {Math.round((system.data?.uptimeSeconds ?? 0) / 60)} min
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="roles">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Access control</CardEyebrow>
                <CardTitle className="mt-0.5">What each role can do</CardTitle>
              </div>
              {can('user:read') && (
                <Button asChild variant="secondary" size="sm">
                  <Link href="/settings/users">Manage users</Link>
                </Button>
              )}
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Role</TableHead>
                      <TableHead numeric>Permissions</TableHead>
                      <TableHead>Grants</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(roles.data ?? []).map((role) => (
                      <TableRow key={role.role}>
                        <TableCell className="align-top">
                          <span className="block font-medium">{ROLE_LABELS[role.role] ?? role.label}</span>
                          <span className="ident text-muted-foreground">{role.role}</span>
                        </TableCell>
                        <TableCell numeric className="align-top">
                          {num(role.permissionCount)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {role.permissions.slice(0, 18).map((permission) => (
                              <Badge key={permission} tone="neutral" className="font-mono normal-case tracking-normal">
                                {permission}
                              </Badge>
                            ))}
                            {role.permissions.length > 18 && (
                              <Badge tone="primary">+{role.permissions.length - 18} more</Badge>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrap>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="account">
          <AccountPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}

/** Own-profile panel: preferences and password, plus active sessions. */
function AccountPanel() {
  const { user, refreshProfile, signOut } = useAuth();
  const sessions = useApi<Array<{ sessionId: string; ip?: string; userAgent?: string; createdAt?: string; current: boolean }>>(
    '/auth/sessions'
  );

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [prefs, setPrefs] = useState(
    user?.notificationPrefs ?? { email: true, sms: false, lowStock: true, orderUpdates: true }
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await api.patch('/users/me', { name, phone: phone || undefined, notificationPrefs: prefs });
      toast.success('Profile updated');
      await refreshProfile();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not update your profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setChangingPassword(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      toast.success('Password changed. Sign in again with your new password.');
      await signOut();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not change your password');
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <div>
            <CardEyebrow>Profile</CardEyebrow>
            <CardTitle className="mt-0.5">{user?.email}</CardTitle>
          </div>
          <Badge tone="primary">{user ? ROLE_LABELS[user.role] : ''}</Badge>
        </CardHeader>
        <CardContent className="space-y-4 pt-1">
          <Field label="Name" htmlFor="profile-name">
            <Input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Phone" htmlFor="profile-phone" description="Used for SMS alerts when enabled.">
            <Input id="profile-phone" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>

          <div className="space-y-2 border-t border-border pt-3">
            <p className="eyebrow">Notify me about</p>
            {[
              { key: 'lowStock' as const, label: 'Low and out-of-stock alerts' },
              { key: 'orderUpdates' as const, label: 'Order and payment events' },
              { key: 'email' as const, label: 'Send these by email' },
              { key: 'sms' as const, label: 'Send these by SMS' },
            ].map((option) => (
              <label key={option.key} className="flex items-center justify-between gap-3 text-sm">
                {option.label}
                <Switch
                  checked={prefs[option.key]}
                  onCheckedChange={(checked) => setPrefs((prev) => ({ ...prev, [option.key]: checked }))}
                />
              </label>
            ))}
          </div>

          <Button onClick={saveProfile} loading={savingProfile} className="w-full">
            Save profile
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Security</CardEyebrow>
              <CardTitle className="mt-0.5">Change password</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-1">
            <form onSubmit={changePassword} className="space-y-4">
              <Field label="Current password" htmlFor="current-password" required>
                <Input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field
                label="New password"
                htmlFor="new-password"
                required
                description="At least 8 characters, with an uppercase letter, a lowercase letter and a digit."
              >
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={8}
                />
              </Field>
              <p className="text-2xs text-muted-foreground">
                Changing your password signs out every other device.
              </p>
              <Button type="submit" loading={changingPassword} className="w-full">
                Change password
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Sessions</CardEyebrow>
              <CardTitle className="mt-0.5">Where you are signed in</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-1">
            {!sessions.data?.length ? (
              <p className="text-sm text-muted-foreground">
                Session tracking needs Redis. Without it, tokens stay valid until they expire.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {sessions.data.map((session) => (
                  <li key={session.sessionId} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs">{session.userAgent ?? 'Unknown device'}</p>
                      <p className="ident text-muted-foreground">{session.ip ?? '—'}</p>
                    </div>
                    {session.current && <Badge tone="ok">This device</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
