'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/misc';
import { Label } from '@/components/ui/label';

export type FieldKind = 'text' | 'number' | 'textarea' | 'select' | 'switch' | 'email' | 'tel' | 'url';

export interface FieldSpec {
  name: string;
  label: string;
  kind?: FieldKind;
  required?: boolean;
  placeholder?: string;
  description?: string;
  hint?: string;
  mono?: boolean;
  min?: number;
  max?: number;
  step?: string;
  options?: Array<{ value: string; label: string }>;
  /** Grid span within the dialog's 2-column layout. */
  span?: 1 | 2;
  section?: string;
}

type Values = Record<string, string | number | boolean | undefined>;

/**
 * Schema-driven create/edit dialog for the straightforward master-data records
 * (suppliers, warehouses, customers). Anything with real business rules —
 * orders, stock, returns — has its own purpose-built screen instead.
 */
export function RecordDialog({
  open,
  onOpenChange,
  title,
  description,
  fields,
  endpoint,
  record,
  idKey = '_id',
  onSaved,
  submitLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  fields: FieldSpec[];
  endpoint: string;
  /** The record being edited, or null/undefined to create. */
  record?: object | null;
  idKey?: string;
  onSaved: () => void;
  submitLabel?: string;
}) {
  const source = (record ?? undefined) as Record<string, unknown> | undefined;
  const editing = Boolean(record);
  const [values, setValues] = useState<Values>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    const initial: Values = {};
    for (const field of fields) {
      const raw = source ? readPath(source, field.name) : undefined;
      if (field.kind === 'switch') initial[field.name] = raw === undefined ? true : Boolean(raw);
      else initial[field.name] = raw === undefined || raw === null ? '' : String(raw);
    }
    setValues(initial);
    setFieldErrors({});
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record]);

  const set = (name: string, value: string | number | boolean) =>
    setValues((prev) => ({ ...prev, [name]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});

    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const value = values[field.name];
      if (field.kind === 'switch') {
        writePath(payload, field.name, Boolean(value));
        continue;
      }
      if (value === '' || value === undefined) {
        // Send an explicit empty value on edit so a cleared field is actually cleared.
        if (editing && field.required !== true) writePath(payload, field.name, undefined);
        continue;
      }
      writePath(payload, field.name, field.kind === 'number' ? Number(value) : value);
    }

    try {
      if (editing) {
        await api.patch(`${endpoint}/${String(source?.[idKey] ?? '')}`, payload);
        toast.success(`${title.replace(/^(Add|New)\s+/i, '')} updated`);
      } else {
        await api.post(endpoint, payload);
        toast.success('Record created');
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not save this record.');
      }
    } finally {
      setSaving(false);
    }
  };

  const sections = [...new Set(fields.map((field) => field.section ?? ''))];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{editing ? title.replace(/^Add\s+/i, 'Edit ') : title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <form onSubmit={submit}>
          <DialogBody className="space-y-5">
            {error && (
              <p
                role="alert"
                className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
              >
                {error}
              </p>
            )}

            {sections.map((section) => (
              <div key={section || 'default'} className="space-y-3">
                {section && <p className="eyebrow">{section}</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  {fields
                    .filter((field) => (field.section ?? '') === section)
                    .map((field) => {
                      const id = `field-${field.name.replace(/\./g, '-')}`;
                      const value = values[field.name];
                      const spanClass = field.span === 2 ? 'sm:col-span-2' : '';

                      if (field.kind === 'switch') {
                        return (
                          <div
                            key={field.name}
                            className={`flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 ${spanClass}`}
                          >
                            <div>
                              <Label htmlFor={id}>{field.label}</Label>
                              {field.description && (
                                <p className="mt-0.5 text-2xs text-muted-foreground">{field.description}</p>
                              )}
                            </div>
                            <Switch
                              id={id}
                              checked={Boolean(value)}
                              onCheckedChange={(checked) => set(field.name, checked)}
                            />
                          </div>
                        );
                      }

                      return (
                        <Field
                          key={field.name}
                          label={field.label}
                          htmlFor={id}
                          required={field.required}
                          hint={field.hint}
                          description={field.description}
                          error={fieldErrors[field.name]}
                          className={spanClass}
                        >
                          {field.kind === 'textarea' ? (
                            <Textarea
                              id={id}
                              value={String(value ?? '')}
                              onChange={(event) => set(field.name, event.target.value)}
                              placeholder={field.placeholder}
                              required={field.required}
                            />
                          ) : field.kind === 'select' ? (
                            <Select
                              value={String(value ?? '')}
                              onValueChange={(next) => set(field.name, next)}
                            >
                              <SelectTrigger id={id}>
                                <SelectValue placeholder={field.placeholder ?? 'Choose one'} />
                              </SelectTrigger>
                              <SelectContent>
                                {field.options?.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              id={id}
                              type={field.kind === 'number' ? 'number' : (field.kind ?? 'text')}
                              value={String(value ?? '')}
                              onChange={(event) => set(field.name, event.target.value)}
                              placeholder={field.placeholder}
                              required={field.required}
                              min={field.min}
                              max={field.max}
                              step={field.step}
                              mono={field.mono}
                              aria-invalid={Boolean(fieldErrors[field.name])}
                            />
                          )}
                        </Field>
                      );
                    })}
                </div>
              </div>
            ))}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {submitLabel ?? (editing ? 'Save changes' : 'Create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Reads "address.city" from a nested record. */
function readPath(source: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[key];
    return undefined;
  }, source);
}

/** Writes "address.city" into a nested payload. */
function writePath(target: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split('.');
  let cursor = target;
  for (const key of keys.slice(0, -1)) {
    cursor[key] ??= {};
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[keys[keys.length - 1]] = value;
}
