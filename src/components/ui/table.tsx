import * as React from 'react';
import { cn } from '@/lib/utils';

/** Horizontal overflow is contained here so the page body never scrolls sideways. */
const TableWrap = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('w-full overflow-x-auto', className)} {...props} />
  )
);
TableWrap.displayName = 'TableWrap';

const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => (
    <table ref={ref} className={cn('w-full caption-bottom border-collapse text-sm', className)} {...props} />
  )
);
Table.displayName = 'Table';

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <thead ref={ref} className={cn('border-b border-border bg-muted/50', className)} {...props} />
  )
);
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <tbody ref={ref} className={cn('', className)} {...props} />
);
TableBody.displayName = 'TableBody';

const TableFooter = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tfoot ref={ref} className={cn('border-t border-border bg-muted/40 font-medium', className)} {...props} />
  )
);
TableFooter.displayName = 'TableFooter';

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => <tr ref={ref} className={cn('data-grid-row', className)} {...props} />
);
TableRow.displayName = 'TableRow';

export interface HeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
}

const TableHead = React.forwardRef<HTMLTableCellElement, HeadProps>(
  ({ className, numeric, ...props }, ref) => (
    <th
      ref={ref}
      className={cn(
        'h-9 whitespace-nowrap px-3 text-left align-middle text-2xs font-semibold uppercase tracking-eyebrow text-muted-foreground',
        numeric && 'text-right',
        className
      )}
      {...props}
    />
  )
);
TableHead.displayName = 'TableHead';

export interface CellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
  mono?: boolean;
}

const TableCell = React.forwardRef<HTMLTableCellElement, CellProps>(
  ({ className, numeric, mono, ...props }, ref) => (
    <td
      ref={ref}
      className={cn(
        'px-3 py-2.5 align-middle',
        numeric && 'tnum text-right font-mono text-xs',
        mono && 'font-mono text-xs',
        className
      )}
      {...props}
    />
  )
);
TableCell.displayName = 'TableCell';

export { TableWrap, Table, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell };
