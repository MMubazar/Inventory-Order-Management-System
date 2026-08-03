import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ClipboardList,
  FileText,
  FolderTree,
  Gauge,
  MapPinned,
  PackageSearch,
  Receipt,
  ScanLine,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Sparkles,
  Truck,
  Undo2,
  Users,
  Warehouse,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  /** Hidden unless the signed-in role holds this permission. */
  permission: string;
  /** Dashboard counter that drives the rail badge. */
  badgeKey?:
    | 'pendingOrders'
    | 'ordersAwaitingShipment'
    | 'openPurchaseOrders'
    | 'lowStockItems'
    | 'openReturns'
    | 'overdueInvoices';
}

export interface NavGroup {
  /** Groups follow the working day, not the data model. */
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', href: '/', icon: Gauge, permission: 'dashboard:read' },
      { label: 'Analytics', href: '/analytics', icon: BarChart3, permission: 'analytics:read' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { label: 'Products', href: '/products', icon: PackageSearch, permission: 'product:read' },
      { label: 'Categories', href: '/categories', icon: FolderTree, permission: 'category:read' },
      { label: 'Suppliers', href: '/suppliers', icon: Truck, permission: 'supplier:read' },
    ],
  },
  {
    label: 'Stock',
    items: [
      { label: 'Inventory', href: '/inventory', icon: Boxes, permission: 'inventory:read', badgeKey: 'lowStockItems' },
      { label: 'Bins & counts', href: '/bins', icon: MapPinned, permission: 'inventory:read' },
      { label: 'Transfers', href: '/inventory/transfers', icon: ArrowLeftRight, permission: 'inventory:read' },
      { label: 'Warehouses', href: '/warehouses', icon: Warehouse, permission: 'warehouse:read' },
    ],
  },
  {
    label: 'Buying',
    items: [
      {
        label: 'Purchase orders',
        href: '/purchase-orders',
        icon: ClipboardList,
        permission: 'purchase_order:read',
        badgeKey: 'openPurchaseOrders',
      },
      { label: 'Replenishment', href: '/replenishment', icon: Sparkles, permission: 'purchase_order:read' },
    ],
  },
  {
    label: 'Selling',
    items: [
      {
        label: 'Sales orders',
        href: '/sales-orders',
        icon: ShoppingCart,
        permission: 'sales_order:read',
        badgeKey: 'ordersAwaitingShipment',
      },
      { label: 'Pick lists', href: '/pick-lists', icon: ShoppingBasket, permission: 'sales_order:fulfil' },
      { label: 'Customers', href: '/customers', icon: Users, permission: 'customer:read' },
      { label: 'Invoices', href: '/invoices', icon: Receipt, permission: 'invoice:read', badgeKey: 'overdueInvoices' },
      { label: 'Returns', href: '/returns', icon: Undo2, permission: 'return:read', badgeKey: 'openReturns' },
    ],
  },
  {
    label: 'Insight',
    items: [
      { label: 'Reports', href: '/reports', icon: FileText, permission: 'report:read' },
      { label: 'Settings', href: '/settings', icon: Settings, permission: 'settings:read' },
      // Entry point to the handheld app — same account, phone-first screens.
      { label: 'Warehouse app', href: '/m', icon: ScanLine, permission: 'inventory:read' },
    ],
  },
];
