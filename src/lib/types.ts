export type Role = 'admin' | 'manager' | 'salesperson' | 'warehouse_staff';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  warehouses: Array<string | { _id: string; name: string; code: string }>;
  avatarKey?: string;
  notificationPrefs?: { email: boolean; sms: boolean; lowStock: boolean; orderUpdates: boolean };
  lastLoginAt?: string;
}

export interface Ref {
  _id: string;
  name: string;
  code?: string;
  email?: string;
}

export interface StockSummary {
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
}

export interface Product {
  _id: string;
  id?: string;
  sku: string;
  barcode: string;
  qrPayload: string;
  name: string;
  description?: string;
  brand?: string;
  category: Ref | string;
  defaultSupplier?: Ref | string;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  taxRatePercent: number;
  currency: string;
  images: Array<{ key: string; url?: string; isPrimary: boolean }>;
  attributes: Array<{ name: string; value: string }>;
  tags: string[];
  trackBatches: boolean;
  trackExpiry: boolean;
  reorderPoint: number;
  reorderQuantity: number;
  status: 'draft' | 'active' | 'discontinued' | 'archived';
  stockSummary: StockSummary;
  primaryImageUrl?: string | null;
  stock?: WarehouseStock[];
  createdAt: string;
  updatedAt: string;
}

export interface Batch {
  batchNumber: string;
  quantity: number;
  costPrice: number;
  expiryDate?: string;
  receivedAt: string;
}

export interface WarehouseStock {
  warehouse: Ref;
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
  binLocation?: string;
  reorderPoint: number;
  averageCost: number;
  batches: Batch[];
  lastMovementAt?: string;
}

export interface InventoryRow {
  _id: string;
  product: Product;
  warehouse: Ref;
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
  reorderPoint: number;
  reorderQuantity: number;
  averageCost: number;
  binLocation?: string;
  batches: Batch[];
  batchCount: number;
  stockStatus: 'ok' | 'low' | 'out';
  lastMovementAt?: string;
  lastCountedAt?: string;
}

export interface Category {
  _id: string;
  name: string;
  code: string;
  slug: string;
  description?: string;
  parent?: Ref | string | null;
  level: number;
  isActive: boolean;
  productCount?: number;
}

export interface CategoryNode {
  id: string;
  name: string;
  code: string;
  slug: string;
  level: number;
  isActive: boolean;
  productCount: number;
  subtreeCount: number;
  children: CategoryNode[];
}

export interface Supplier {
  _id: string;
  name: string;
  code: string;
  email?: string;
  phone?: string;
  contactPerson?: string;
  paymentTerms: string;
  currency: string;
  leadTimeDays: number;
  rating: number;
  stats: { totalOrders: number; totalSpend: number; onTimeDeliveries: number; lateDeliveries: number };
  onTimeRatePercent?: number | null;
  address?: Record<string, string>;
  notes?: string;
  isActive: boolean;
}

export interface Warehouse {
  _id: string;
  name: string;
  code: string;
  type: 'primary' | 'secondary' | 'transit' | 'returns';
  address?: Record<string, string>;
  contact?: { name?: string; email?: string; phone?: string };
  manager?: Ref;
  capacityUnits?: number;
  isActive: boolean;
  stats?: {
    skuCount: number;
    units: number;
    reserved: number;
    incoming: number;
    lowStockCount: number;
    costValue: number;
    utilisationPercent: number | null;
    openPurchaseOrders: number;
    ordersAwaitingShipment: number;
  };
}

export interface Customer {
  _id: string;
  name: string;
  code: string;
  type: 'retail' | 'wholesale' | 'distributor';
  email?: string;
  phone?: string;
  company?: string;
  billingAddress?: Record<string, string>;
  shippingAddress?: Record<string, string>;
  creditLimit: number;
  outstandingBalance: number;
  creditAvailable?: number;
  creditUtilisationPercent?: number | null;
  discountPercent: number;
  paymentTerms: string;
  stats: { totalOrders: number; totalSpend: number; lastOrderAt?: string };
  assignedTo?: Ref;
  isActive: boolean;
  recentOrders?: SalesOrder[];
  openInvoices?: Invoice[];
}

export interface OrderTotals {
  subtotal: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  paid?: number;
  balance?: number;
}

export type PoStatus = 'draft' | 'submitted' | 'approved' | 'partially_received' | 'received' | 'cancelled';

export interface PurchaseOrder {
  _id: string;
  poNumber: string;
  supplier: Ref & { leadTimeDays?: number };
  warehouse: Ref;
  status: PoStatus;
  items: Array<{
    product: Ref & { sku?: string; trackBatches?: boolean; trackExpiry?: boolean };
    sku: string;
    name: string;
    quantityOrdered: number;
    quantityReceived: number;
    unitCost: number;
    taxPercent: number;
    discountPercent: number;
    lineTotal: number;
  }>;
  currency: string;
  totals: OrderTotals;
  expectedDate?: string;
  orderedAt?: string;
  approvedAt?: string;
  approvedBy?: Ref;
  completedAt?: string;
  cancelReason?: string;
  receipts: Array<{
    receiptNumber: string;
    receivedAt: string;
    receivedBy?: Ref;
    lines: Array<{ product: string; quantity: number; unitCost: number; batchNumber?: string; expiryDate?: string }>;
    notes?: string;
  }>;
  outstanding?: Array<{ sku: string; name: string; outstanding: number }>;
  receivedPercent?: number;
  isOverdue?: boolean;
  notes?: string;
  createdBy?: Ref;
  createdAt: string;
}

export type SoStatus = 'draft' | 'pending' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'refunded';

export interface SalesOrder {
  _id: string;
  orderNumber: string;
  customer: Ref & { type?: string; creditLimit?: number; outstandingBalance?: number };
  warehouse: Ref;
  status: SoStatus;
  paymentStatus: PaymentStatus;
  items: Array<{
    product: Ref & { sku?: string };
    sku: string;
    name: string;
    quantity: number;
    reservedQuantity: number;
    shippedQuantity: number;
    returnedQuantity: number;
    unitPrice: number;
    taxPercent: number;
    discountPercent: number;
    lineTotal: number;
  }>;
  currency: string;
  totals: Required<OrderTotals>;
  inventoryReserved: boolean;
  reservationExpiresAt?: string;
  shipping?: {
    method?: string;
    carrier?: string;
    trackingNumber?: string;
    cost?: number;
    address?: Record<string, string>;
  };
  payments: Array<{ amount: number; method: string; reference?: string; receivedAt: string }>;
  confirmedAt?: string;
  packedAt?: string;
  shippedAt?: string;
  deliveredAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  invoice?: Invoice | string;
  fulfilment?: { totalUnits: number; reservedUnits: number; shippedUnits: number; returnedUnits: number };
  itemCount?: number;
  unitCount?: number;
  salesperson?: Ref;
  notes?: string;
  createdAt: string;
}

export interface Invoice {
  _id: string;
  invoiceNumber: string;
  salesOrder: (Ref & { orderNumber?: string }) | string;
  orderNumber: string;
  customer: Ref;
  customerSnapshot: { name: string; email?: string; phone?: string; address?: Record<string, string> };
  status: 'draft' | 'issued' | 'paid' | 'partially_paid' | 'overdue' | 'void';
  lines: Array<{
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    taxPercent: number;
    discountPercent: number;
    lineTotal: number;
  }>;
  currency: string;
  totals: Required<OrderTotals>;
  issuedAt?: string;
  dueAt?: string;
  paidAt?: string;
  isOverdue?: boolean;
  daysOverdue?: number;
  company?: Record<string, string>;
  createdAt: string;
}

export type ReturnStatus = 'requested' | 'approved' | 'received' | 'completed' | 'rejected';

export interface ReturnDoc {
  _id: string;
  returnNumber: string;
  salesOrder: (Ref & { orderNumber?: string; shippedAt?: string }) | string;
  orderNumber: string;
  customer: Ref;
  warehouse: Ref;
  status: ReturnStatus;
  resolution: 'refund' | 'replacement' | 'store_credit';
  lines: Array<{
    product: Ref | string;
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    reason: string;
    condition: 'sellable' | 'damaged';
    refundAmount: number;
  }>;
  currency: string;
  refundTotal: number;
  restockedTotal: number;
  writtenOffTotal: number;
  replacementOrder?: Ref & { orderNumber?: string };
  unitCount?: number;
  notes?: string;
  createdAt: string;
}

export interface StockMovement {
  _id: string;
  product: Ref & { sku?: string; unit?: string };
  warehouse: Ref;
  type: string;
  quantity: number;
  reservedDelta: number;
  onHandAfter: number;
  reservedAfter: number;
  reference?: { model: string; id: string; number?: string };
  reason?: string;
  performedBy?: Ref;
  createdAt: string;
}

export interface StockTransfer {
  _id: string;
  transferNumber: string;
  fromWarehouse: Ref;
  toWarehouse: Ref;
  status: 'draft' | 'in_transit' | 'completed' | 'cancelled';
  lines: Array<{ product: string; sku: string; name: string; quantity: number; receivedQuantity: number }>;
  dispatchedAt?: string;
  receivedAt?: string;
  notes?: string;
  createdBy?: Ref;
  createdAt: string;
}

export interface KpiCard {
  value: number;
  previous: number;
  changePercent: number;
  trend: 'up' | 'down' | 'flat';
}

export interface DashboardSummary {
  revenue: KpiCard;
  orders: KpiCard;
  unitsSold: KpiCard;
  averageOrderValue: KpiCard;
  newCustomers: KpiCard;
  returnsValue: KpiCard;
  counts: {
    products: number;
    activeProducts: number;
    customers: number;
    suppliers: number;
    warehouses: number;
    lowStockItems: number;
    outOfStockItems: number;
    pendingOrders: number;
    ordersAwaitingShipment: number;
    openPurchaseOrders: number;
    overdueInvoices: number;
    openReturns: number;
  };
  inventory: { units: number; reservedUnits: number; costValue: number; retailValue: number };
  receivables: { outstanding: number; overdue: number };
  generatedAt: string;
  windowDays: number;
}

export interface TimeSeriesPoint {
  date: string;
  revenue: number;
  orders: number;
  units: number;
  returns: number;
}

export interface Notification {
  _id: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string;
  entity?: { model: string; id: string; label?: string };
  isRead: boolean;
  createdAt: string;
}

export interface LowStockRow {
  productId: string;
  sku: string;
  name: string;
  warehouseId: string;
  warehouse: string;
  available: number;
  onHand: number;
  reserved: number;
  incoming: number;
  reorderPoint: number;
  reorderQuantity: number;
  shortfall: number;
}

export interface Suggestion {
  id: string;
  name: string;
  sku: string;
  brand?: string;
  sellingPrice: number;
  available: number;
  imageUrl?: string | null;
}

export interface SearchFacets {
  categories: Array<{ key: string; label: string; count: number }>;
  brands: Array<{ key: string; count: number }>;
  tags: Array<{ key: string; count: number }>;
  availability: Array<{ key: string; count: number }>;
  priceRanges: Array<{ key: string; from?: number; to?: number; count: number }>;
  priceStats: { min: number; max: number; avg: number };
}

export interface SettingsPayload {
  groups: Record<string, Array<{ key: string; value: unknown; description?: string; updatedAt?: string }>>;
  flat: Record<string, unknown>;
}

export interface SystemStatus {
  environment: string;
  version: string;
  uptimeSeconds: number;
  integrations: {
    redis: { enabled: boolean; healthy: boolean };
    elasticsearch: { enabled: boolean; healthy: boolean };
    s3: { enabled: boolean; bucket: string | null };
    smtp: { enabled: boolean; host: string | null };
    sms: { enabled: boolean; provider: string };
    mongoTransactions: boolean;
  };
  jobs: string[];
}
