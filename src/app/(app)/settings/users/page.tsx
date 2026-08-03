'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { KeyRound, Plus, UserX } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useAuth, ROLE_LABELS } from '@/lib/auth-context';
import { relative } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { AuthUser, Role, Warehouse } from '@/lib/types';

const ROLES: Role[] = ['admin', 'manager', 'salesperson', 'warehouse_staff'];

const ROLE_TONES: Record<Role, 'primary' | 'transit' | 'hold' | 'neutral'> = {
  admin: 'primary',
  manager: 'transit',
  salesperson: 'hold',
  warehouse_staff: 'neutral',
};

export default function UsersPage() {
  const { can, isRole, user: currentUser } = useAuth();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [page, setPage] = useState(1);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [resetting, setResetting] = useState<AuthUser | null>(null);

  const debounced = useDebounced(search, 300);
  const query = qs({ q: debounced || undefined, role: role === 'all' ? undefined : role, page, limit: 20 });

  const users = useApi<AuthUser[]>(`/users${query}`, [query]);
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');

  const deactivate = async (target: AuthUser) => {
    if (!confirm(`Deactivate ${target.name}? They will be signed out immediately.`)) return;
    try {
      await api.del(`/users/${target.id}`);
      toast.success(`${target.name} deactivated`);
      users.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not deactivate this account');
    }
  };

  const changeRole = async (target: AuthUser, nextRole: Role) => {
    try {
      await api.patch(`/users/${target.id}`, { role: nextRole });
      toast.success(`${target.name} is now a ${ROLE_LABELS[nextRole].toLowerCase()} — their sessions were revoked`);
      users.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not change this role');
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Users' }]}
        eyebrow="Access control"
        title="Users"
        description="Roles decide what each person can reach. Changing a role signs that person out."
        actions={
          can('user:write') && (
            <Button onClick={() => setInviteOpen(true)}>
              <Plus aria-hidden />
              Add user
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Name or email"
            className="min-w-[13rem] flex-1"
            aria-label="Search users"
          />
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="w-[12rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {ROLES.map((value) => (
                <SelectItem key={value} value={value}>
                  {ROLE_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {users.error ? (
          <ErrorState error={users.error} onRetry={users.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Warehouses</TableHead>
                    <TableHead>Last signed in</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.loading ? (
                    <TableSkeleton rows={5} cols={6} />
                  ) : !users.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={6} className="p-0">
                        <EmptyState title="No users match" message="Try a different search or role filter." />
                      </TableCell>
                    </TableRow>
                  ) : (
                    users.data.map((row) => {
                      const isSelf = row.id === currentUser?.id;
                      const assigned = (row.warehouses ?? []).filter(
                        (warehouse): warehouse is { _id: string; name: string; code: string } =>
                          typeof warehouse === 'object'
                      );

                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            <span className="block font-medium">
                              {row.name}
                              {isSelf && <span className="ml-2 text-2xs text-muted-foreground">(you)</span>}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{row.email}</TableCell>
                          <TableCell>
                            {can('user:write') && !isSelf ? (
                              <Select value={row.role} onValueChange={(value) => changeRole(row, value as Role)}>
                                <SelectTrigger className="h-7 w-[10.5rem] text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {ROLES.map((value) => (
                                    <SelectItem key={value} value={value}>
                                      {ROLE_LABELS[value]}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <Badge tone={ROLE_TONES[row.role]}>{ROLE_LABELS[row.role]}</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {assigned.length === 0 ? 'All sites' : assigned.map((w) => w.code).join(', ')}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {row.lastLoginAt ? relative(row.lastLoginAt) : 'Never'}
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-0.5">
                              {isRole('admin') && (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Reset password for ${row.name}`}
                                  onClick={() => setResetting(row)}
                                >
                                  <KeyRound aria-hidden />
                                </Button>
                              )}
                              {can('user:delete') && !isSelf && (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Deactivate ${row.name}`}
                                  onClick={() => deactivate(row)}
                                >
                                  <UserX aria-hidden />
                                </Button>
                              )}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={users.meta} onPageChange={setPage} label="users" />
          </>
        )}
      </Card>

      <InviteUserDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        warehouses={warehouses.data ?? []}
        onCreated={users.refetch}
      />

      <ResetPasswordDialog user={resetting} onOpenChange={(open) => !open && setResetting(null)} />
    </>
  );
}

function InviteUserDialog({
  open,
  onOpenChange,
  warehouses,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: Warehouse[];
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('salesperson');
  const [warehouseId, setWarehouseId] = useState('all');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post('/auth/register', {
        name,
        email,
        password,
        role,
        warehouses: warehouseId === 'all' ? [] : [warehouseId],
      });
      toast.success(`${name} can now sign in`);
      onCreated();
      onOpenChange(false);
      setName('');
      setEmail('');
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create this account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a user</DialogTitle>
          <DialogDescription>
            They sign in with the password you set here and can change it afterwards.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit}>
          <DialogBody className="space-y-4">
            {error && (
              <p
                role="alert"
                className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
              >
                {error}
              </p>
            )}

            <Field label="Name" htmlFor="invite-name" required>
              <Input id="invite-name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
            </Field>

            <Field label="Email" htmlFor="invite-email" required>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>

            <Field
              label="Temporary password"
              htmlFor="invite-password"
              required
              description="At least 8 characters with an uppercase letter, a lowercase letter and a digit."
            >
              <Input
                id="invite-password"
                type="text"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                mono
              />
            </Field>

            <Field label="Role" required>
              <Select value={role} onValueChange={(value) => setRole(value as Role)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {ROLE_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field
              label="Warehouse access"
              description="Warehouse staff see only their assigned site. Leave as all sites for office roles."
            >
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All sites</SelectItem>
                  {warehouses.map((warehouse) => (
                    <SelectItem key={warehouse._id} value={warehouse._id}>
                      {warehouse.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create account
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({
  user,
  onOpenChange,
}: {
  user: AuthUser | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/users/${user.id}/reset-password`, { newPassword: password });
      toast.success(`Password reset for ${user.name} — all their sessions were revoked`);
      onOpenChange(false);
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reset this password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={user !== null} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>
            {user?.name} will be signed out everywhere and must use the new password.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit}>
          <DialogBody className="space-y-3">
            {error && (
              <p
                role="alert"
                className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
              >
                {error}
              </p>
            )}

            <Field
              label="New password"
              htmlFor="reset-password"
              required
              description="At least 8 characters with an uppercase letter, a lowercase letter and a digit."
            >
              <Input
                id="reset-password"
                type="text"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                mono
                autoFocus
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Reset password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
