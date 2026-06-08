export type BreadcrumbItem = { label: string; href?: string };

const ROUTE_LABELS: Record<string, string> = {
  report: 'Report',
  leads: 'Leads',
  crm: 'CRM',
  tasks: 'Tasks',
  activity: 'Activity',
  bookings: 'Bookings',
  employees: 'Employees',
  'channel-partners': 'Channel Partners',
  reception: 'Reception',
  campaign: 'Campaign',
  property: 'Property',
  email: 'Email',
  chat: 'Chat',
  whatsapp: 'WhatsApp',
  logs: 'Logs',
  accounts: 'Accounts',
  ledgers: 'Ledgers',
  vouchers: 'Vouchers',
  sales: 'Sales',
  manage: 'Manage',
  calendar: 'Calendar',
  login: 'Login',
  signup: 'Sign Up',
};

export function getBreadcrumbs(pathname: string): BreadcrumbItem[] {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return [{ label: 'Dashboard' }];
  }

  const items: BreadcrumbItem[] = [{ label: 'Dashboard', href: '/' }];
  let path = '';

  for (const segment of segments) {
    path += `/${segment}`;
    const label =
      ROUTE_LABELS[segment] ??
      segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' ');
    items.push({ label, href: path });
  }

  return items;
}
