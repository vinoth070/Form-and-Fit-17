import {
  CreditCard,
  FileText,
  FolderKanban,
  Globe,
  HardDrive,
  LayoutDashboard,
  Lock,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  PackageCheck,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { AuthPanel } from '../../components/AuthPanel';
import { useStore } from '../../context/StoreContext';
import { BOOTSTRAPPED_OWNER_EMAIL } from '../../lib/firebase';

const NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/categories', label: 'Categories', icon: FolderKanban },
  { to: '/admin/inventory', label: 'Inventory', icon: PackageCheck },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/admin/payments', label: 'UPI Payments', icon: CreditCard },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/coupons', label: 'Coupons', icon: Tag },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/admin/homepage', label: 'Homepage CMS', icon: LayoutDashboard },
  { to: '/admin/runway', label: 'Runway CMS', icon: Sparkles },
  { to: '/admin/cms', label: 'Site CMS & Nav', icon: Globe },
  { to: '/admin/storage', label: 'Media & Storage', icon: HardDrive },
  { to: '/admin/support', label: 'Support Inbox', icon: MessageSquare },
  { to: '/admin/reviews', label: 'Product Reviews', icon: Star },
  { to: '/admin/settings', label: 'Store Settings', icon: Settings },
  { to: '/admin/team', label: 'Admin Users', icon: ShieldCheck },
  { to: '/admin/audit-logs', label: 'Activity Logs', icon: FileText },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, authReady, isAnyStaff, staffRole, sendVerification } = useStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sentVerify, setSentVerify] = useState(false);

  if (!authReady) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center bg-[#080809] text-[#a69e90]">
        Verifying access...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[78vh] bg-[#080809] px-6 py-14">
        <div className="mx-auto max-w-md">
          <p className="m-0 text-center text-[11px] uppercase tracking-[0.22em] text-[#d8c39a]">
            Protected Host Console
          </p>
          <h1 className="mt-2 text-center font-display text-[34px] font-normal text-[#f3ede2]">
            FORM &amp; FIT Admin
          </h1>
          <p className="mt-2 text-center text-[13px] text-[#a69e90]">
            Sign in with your authorized owner or staff account to manage products, orders, and payments.
          </p>
          <div className="mt-7">
            <AuthPanel />
          </div>
        </div>
      </div>
    );
  }

  if (!isAnyStaff) {
    const isOwnerEmailUnverified =
      (user.email || '').toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL && !user.emailVerified;
    return (
      <div className="flex min-h-[72vh] flex-col items-center justify-center bg-[#080809] px-6 py-16 text-center">
        <div className="max-w-md border border-rose-500/40 bg-[#0f0f11] p-8">
          <Lock size={28} className="mx-auto text-rose-300" />
          <h1 className="mt-4 font-display text-[30px] font-normal text-[#f3ede2]">
            Access Restricted (403)
          </h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-[#a69e90]">
            {isOwnerEmailUnverified
              ? 'Your owner email requires verification before staff privileges are granted. Check your inbox or click below to resend the verification email, then sign out and back in.'
              : `Your account (${user.email}) does not have admin permissions for FORM & FIT. Only the verified store owner or invited staff members can access this dashboard.`}
          </p>
          {isOwnerEmailUnverified && (
            <button
              type="button"
              onClick={() => sendVerification().then(() => setSentVerify(true))}
              className="btn-champagne mt-5 inline-flex h-10 cursor-pointer items-center px-5 text-[11px] font-semibold uppercase tracking-[0.12em]"
            >
              {sentVerify ? 'Verification Email Sent' : 'Send Verification Email'}
            </button>
          )}
          <div className="mt-5">
            <Link to="/" className="btn-outline-luxury inline-flex h-10 items-center px-6 text-[11px] uppercase tracking-[0.12em]">
              Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[82vh] bg-[#080809] lg:flex">
      {/* Mobile Bar */}
      <div className="flex items-center justify-between border-b border-[rgba(243,237,226,0.12)] bg-[#0c0c0f] px-5 py-3 lg:hidden">
        <span className="font-display text-[20px] tracking-[0.06em] text-[#f3ede2]">
          Admin Console
        </span>
        <button
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent p-2 text-[#f3ede2]"
          aria-label="Toggle admin menu"
        >
          {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'block' : 'hidden'
        } w-full shrink-0 border-b border-[rgba(243,237,226,0.1)] bg-[#0c0c0f] p-5 lg:block lg:w-[250px] lg:border-b-0 lg:border-r`}
      >
        <div className="border-b border-[rgba(243,237,226,0.1)] pb-4">
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#d8c39a]">
            FORM &amp; FIT CMS
          </p>
          <p className="m-0 mt-1 truncate text-[12.5px] text-[#f3ede2]">{user.email}</p>
          <p className="m-0 mt-0.5 text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
            Role: {staffRole?.replace('_', ' ')}
          </p>
        </div>

        <nav className="mt-4 flex flex-col gap-1" aria-label="Admin navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex min-h-[42px] items-center gap-3 px-3 text-[12.5px] font-medium transition-colors ${
                  isActive
                    ? 'border-l-2 border-[#d8c39a] bg-[rgba(216,195,154,0.12)] text-[#d8c39a]'
                    : 'text-[#c7c0b3] hover:bg-[rgba(243,237,226,0.05)] hover:text-[#f3ede2]'
                }`
              }
            >
              <Icon size={16} strokeWidth={1.6} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-6 border-t border-[rgba(243,237,226,0.1)] pt-4">
          <Link
            to="/collections"
            className="block text-[11.5px] uppercase tracking-[0.12em] text-[#a69e90] hover:text-[#d8c39a]"
          >
            View Live Storefront →
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10">{children}</div>
    </div>
  );
}
