'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, FolderPlus, FolderTree, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/misc';
import type { CategoryNode } from '@/lib/types';

export default function CategoriesPage() {
  const { can } = useAuth();
  const tree = useApi<CategoryNode[]>('/categories/tree');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [parentId, setParentId] = useState<string>('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const flatten = (nodes: CategoryNode[] = [], depth = 0): Array<{ id: string; label: string }> =>
    nodes.flatMap((node) => [
      { id: node.id, label: `${'— '.repeat(depth)}${node.name}` },
      ...flatten(node.children, depth + 1),
    ]);

  const openCreate = (parent = '') => {
    setParentId(parent);
    setName('');
    setCode('');
    setDescription('');
    setError(null);
    setDialogOpen(true);
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post('/categories', {
        name: name.trim(),
        code: code.trim().toUpperCase() || undefined,
        description: description.trim() || undefined,
        parent: parentId || undefined,
      });
      toast.success(`${name.trim()} added`);
      setDialogOpen(false);
      tree.refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create this category');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (node: CategoryNode) => {
    if (!confirm(`Delete ${node.name}?`)) return;
    try {
      await api.del(`/categories/${node.id}`);
      toast.success(`${node.name} deleted`);
      tree.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not delete this category');
    }
  };

  const totalProducts = tree.data?.reduce((sum, node) => sum + node.subtreeCount, 0) ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Categories"
        description="A tree, so a parent's product count includes everything beneath it."
        actions={
          can('category:write') && (
            <Button onClick={() => openCreate()}>
              <FolderPlus aria-hidden />
              Add category
            </Button>
          )
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_18rem]">
        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Structure</CardEyebrow>
              <CardTitle className="mt-0.5">Category tree</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-1">
            {tree.error ? (
              <ErrorState error={tree.error} onRetry={tree.refetch} />
            ) : tree.loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-9" />
                ))}
              </div>
            ) : !tree.data?.length ? (
              <EmptyState
                icon={FolderTree}
                title="No categories yet"
                message="Categories drive product filtering, search facets and the SKU prefix."
                action={can('category:write') ? { label: 'Add category', onClick: () => openCreate() } : undefined}
              />
            ) : (
              <ul className="space-y-0.5">
                {tree.data.map((node) => (
                  <CategoryRow
                    key={node.id}
                    node={node}
                    depth={0}
                    canWrite={can('category:write')}
                    canDelete={can('category:delete')}
                    onAddChild={openCreate}
                    onDelete={remove}
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Totals</CardEyebrow>
                <CardTitle className="mt-0.5">{num(totalProducts)} products</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-xs text-muted-foreground">
                Across {num(flatten(tree.data).length)} categories. Deleting a category is blocked while products
                or sub-categories still reference it.
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a category</DialogTitle>
            <DialogDescription>
              {parentId ? 'Nested beneath the selected parent.' : 'Created at the top level.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={create}>
            <DialogBody className="space-y-4">
              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
                >
                  {error}
                </p>
              )}

              <Field label="Name" htmlFor="category-name" required>
                <Input
                  id="category-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Computer peripherals"
                  required
                  minLength={2}
                  autoFocus
                />
              </Field>

              <Field
                label="Code"
                htmlFor="category-code"
                description="Used as the SKU prefix. Derived from the name if left blank."
              >
                <Input
                  id="category-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="PERIPH"
                  mono
                />
              </Field>

              <Field label="Parent">
                <Select value={parentId || 'root'} onValueChange={(value) => setParentId(value === 'root' ? '' : value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="root">Top level</SelectItem>
                    {flatten(tree.data).map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Description">
                <Textarea value={description} onChange={(event) => setDescription(event.target.value)} />
              </Field>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving} disabled={name.trim().length < 2}>
                Add category
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CategoryRow({
  node,
  depth,
  canWrite,
  canDelete,
  onAddChild,
  onDelete,
}: {
  node: CategoryNode;
  depth: number;
  canWrite: boolean;
  canDelete: boolean;
  onAddChild: (parentId: string) => void;
  onDelete: (node: CategoryNode) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 1);
  const hasChildren = node.children.length > 0;

  return (
    <li>
      <div
        className={cn(
          'group flex items-center gap-2 rounded-md py-1.5 pr-2 transition-colors hover:bg-muted',
          !node.isActive && 'opacity-60'
        )}
        style={{ paddingLeft: `${depth * 1.25 + 0.25}rem` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
            aria-label={expanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
            aria-expanded={expanded}
          >
            {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>
        ) : (
          <span className="w-[1.375rem]" aria-hidden />
        )}

        <Link
          href={`/products?category=${node.id}`}
          className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
        >
          {node.name}
        </Link>

        <span className="ident shrink-0 text-muted-foreground">{node.code}</span>

        <span className="shrink-0">
          <Badge tone={node.subtreeCount > 0 ? 'primary' : 'neutral'}>{num(node.subtreeCount)}</Badge>
        </span>

        <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {canWrite && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onAddChild(node.id)}
              aria-label={`Add a sub-category under ${node.name}`}
            >
              <FolderPlus aria-hidden />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDelete(node)}
              aria-label={`Delete ${node.name}`}
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </span>
      </div>

      {hasChildren && expanded && (
        <ul className="space-y-0.5">
          {node.children.map((child) => (
            <CategoryRow
              key={child.id}
              node={child}
              depth={depth + 1}
              canWrite={canWrite}
              canDelete={canDelete}
              onAddChild={onAddChild}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
