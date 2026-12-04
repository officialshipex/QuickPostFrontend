/* ⚠ SAMPLE DATA — NOT REAL. For testing the Summary tab layout until the backend is connected.
   Used only when the dashboard passes no rows; every panel showing it carries a "Sample data" badge.
   Remove (or set USE_SUMMARY_SAMPLE = false in SummaryTab) once the APIs are wired. */
import type { ChannelSummaryRow, TopCustomerRow, TopStateRow } from './SummaryTab';

export const CHANNELS_SAMPLE: ChannelSummaryRow[] = [
  { channel: 'Shopify', totalOrders: 1840, duplicateOrders: 22, badAddressOrders: 48, customerCancellations: 63, qualityOrders: 1707, bookedOrders: 1612, pendingOrders: 95 },
  { channel: 'WooCommerce', totalOrders: 760, duplicateOrders: 9, badAddressOrders: 21, customerCancellations: 30, qualityOrders: 700, bookedOrders: 655, pendingOrders: 45 },
  { channel: 'Amazon', totalOrders: 520, duplicateOrders: 4, badAddressOrders: 8, customerCancellations: 19, qualityOrders: 489, bookedOrders: 470, pendingOrders: 19 },
  { channel: 'Manual / Bulk upload', totalOrders: 410, duplicateOrders: 14, badAddressOrders: 26, customerCancellations: 12, qualityOrders: 358, bookedOrders: 331, pendingOrders: 27 },
  { channel: 'API', totalOrders: 285, duplicateOrders: 3, badAddressOrders: 7, customerCancellations: 6, qualityOrders: 269, bookedOrders: 262, pendingOrders: 7 },
  { channel: 'Meesho', totalOrders: 190, duplicateOrders: 2, badAddressOrders: 9, customerCancellations: 11, qualityOrders: 168, bookedOrders: 151, pendingOrders: 17 },
];

export const TOP_CUSTOMERS_SAMPLE: TopCustomerRow[] = [
  { name: 'Rahul Sharma', state: 'Maharashtra', orders: 18, deliveredOrders: 17, buyingFrequency: 3.0 },
  { name: 'Priya Nair', state: 'Kerala', orders: 15, deliveredOrders: 14, buyingFrequency: 2.5 },
  { name: 'Ankit Verma', state: 'Uttar Pradesh', orders: 13, deliveredOrders: 11, buyingFrequency: 2.2 },
  { name: 'Sneha Reddy', state: 'Telangana', orders: 12, deliveredOrders: 12, buyingFrequency: 2.0 },
  { name: 'Vikram Singh', state: 'Rajasthan', orders: 10, deliveredOrders: 9, buyingFrequency: 1.7 },
  { name: 'Meera Iyer', state: 'Tamil Nadu', orders: 9, deliveredOrders: 8, buyingFrequency: 1.5 },
];

export const TOP_STATES_SAMPLE: TopStateRow[] = [
  { state: 'Maharashtra', orders: 920, revenue: 1184500, prepaid: 410, cod: 510 },
  { state: 'Uttar Pradesh', orders: 710, revenue: 802300, prepaid: 220, cod: 490 },
  { state: 'Karnataka', orders: 540, revenue: 731900, prepaid: 290, cod: 250 },
  { state: 'Delhi', orders: 495, revenue: 668200, prepaid: 260, cod: 235 },
  { state: 'Tamil Nadu', orders: 430, revenue: 541700, prepaid: 210, cod: 220 },
  { state: 'Gujarat', orders: 380, revenue: 466400, prepaid: 150, cod: 230 },
];
