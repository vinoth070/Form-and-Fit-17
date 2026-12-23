import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FolderKanban,
  HardDrive,
  Loader2,
  Megaphone,
  Plus,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  deleteNavigationItemAdmin,
  fetchAllNavigationItemsAdmin,
  saveNavigationItemAdmin,
} from '../../lib/firestoreService';
import type { NavigationItemRecord } from '../../types/commerce';

const QUICK_CMS_LINKS = [
  {
    to: '/admin/homepage',
    title: 'Homepage Manager (All Sections)',
    desc: 'Edit, upload draft images, reorder, preview, hide, and publish every Homepage section.',
    icon: Sparkles,
  },
  {
    to: '/admin/runway',
    title: 'Runway Models & Looks',
    desc: 'Upload, edit, publish/unpublish runway looks and link Shop items.',
    icon: Sparkles,
  },
  {
    to: '/admin/settings',
    title: 'Contact, WhatsApp & Policies',
    desc: 'Edit store WhatsApp number, phone, address, hours, shipping & policies.',
    icon: Settings,
  },
  {
    to: '/admin/announcements',
    title: 'Banners & Announcements',
    desc: 'Manage homepage promotional banners and announcement strips.',
    icon: Megaphone,
  },
  {
    to: '/admin/categories',
    title: 'Categories & Ordering',
    desc: 'Organize storefront collections, cover photos, and display order.',
    icon: FolderKanban,
  },
  {
    to: '/admin/storage',
    title: 'Media & Storage Box',
    desc: 'Inspect public & private draft storage usage and manage uploaded assets.',
    icon: HardDrive,
  },
];

export function AdminCmsPage() {
  const [navItems, setNavItems] = useState<NavigationItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [href, setHref] = useState('#collections');
  const [to, setTo] = useState('/collections');
  const [isRoute, setIsRoute] = useState(true);
  const [isVisible, setIsVisible] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setNavItems(await fetchAllNavigationItemsAdmin());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load navigation items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setLabel('');
    setHref('#collections');
    setTo('/collections');
    setIsRoute(true);
    setIsVisible(true);
  };

  const startEdit = (item: NavigationItemRecord) => {
    setEditingId(item.id);
    setLabel(item.label);
    setHref(item.href);
    setTo(item.to);
    setIsRoute(item.isRoute);
    setIsVisible(item.isVisible);
    setError(null);
    setNotice(null);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      setError('Please enter a menu label.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const targetOrder = editingId
        ? navItems.find((n) => n.id === editingId)?.sortOrder ?? 0
        : navItems.length + 1;
      await saveNavigationItemAdmin(
        {
          label: label.trim(),
          href: href.trim() || '#home',
          to: to.trim() || '/',
          isRoute,
          sortOrder: targetOrder,
          isVisible,
        },
        editingId || undefined
      );
      setNotice(editingId ? 'Navigation link updated.' : 'Navigation link added.');
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save navigation link.');
    } finally {
      setSaving(false);
    }
  };

  const toggleVisible = async (item: NavigationItemRecord) => {
    setError(null);
    try {
      await saveNavigationItemAdmin(
        {
          label: item.label,
          href: item.href,
          to: item.to,
          isRoute: item.isRoute,
          sortOrder: item.sortOrder,
          isVisible: !item.isVisible,
        },
        item.id
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle visibility.');
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= navItems.length) return;
    const a = navItems[idx];
    const b = navItems[swapIdx];
    setError(null);
    try {
      await Promise.all([
        saveNavigationItemAdmin(
          {
            label: a.label,
            href: a.href,
            to: a.to,
            isRoute: a.isRoute,
            sortOrder: b.sortOrder ?? swapIdx,
            isVisible: a.isVisible,
          },
          a.id
        ),
        saveNavigationItemAdmin(
          {
            label: b.label,
            href: b.href,
            to: b.to,
            isRoute: b.isRoute,
            sortOrder: a.sortOrder ?? idx,
            isVisible: b.isVisible,
          },
          b.id
        ),
      ]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder navigation links.');
    }
  };

  const handleDelete = async (item: NavigationItemRecord) => {
    setError(null);
    try {
      await deleteNavigationItemAdmin(item.id, item.label);
      if (editingId === item.id) resetForm();
      setNotice(`Removed "${item.label}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete navigation link.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#d8c39a]">
          Host Content Hub
        </p>
        <h1 className="mt-1 font-display text-[clamp(1.85rem,3vw,2.6rem)] font-normal text-[#f3ede2]">
          Site CMS &amp; Navigation
        </h1>
        <p className="mt-1 text-[13px] text-[#a69e90]">
          Customize top navigation links, reorder pages, toggle visibility, and jump straight to
          every editable storefront section.
        </p>
      </div>

      {/* Quick CMS Shortcuts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {QUICK_CMS_LINKS.map(({ to: linkTo, title, desc, icon: Icon }) => (
          <Link
            key={linkTo}
            to={linkTo}
            className="flex flex-col gap-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 no-underline transition-colors hover:border-[#d8c39a]"
          >
            <Icon size={18} className="text-[#d8c39a]" />
            <span className="font-medium text-[#f3ede2]">{title}</span>
            <span className="text-[12.5px] leading-relaxed text-[#a69e90]">{desc}</span>
          </Link>
        ))}
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200">
          {notice}
        </div>
      )}

      {/* Header Navigation CRUD */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        <form
          onSubmit={handleSave}
          className="space-y-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6"
        >
          <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
            {editingId ? 'Edit Header Link' : 'Add Header Link'}
          </h2>
          <p className="m-0 text-[12px] text-[#a69e90]">
            When no custom links are saved, the header keeps its built-in navigation menu.
          </p>

          <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Label *
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              required
              placeholder="Shop"
              className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Route Path (e.g. /collections)
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                maxLength={240}
                placeholder="/collections"
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Anchor Href (e.g. #runway)
              <input
                value={href}
                onChange={(e) => setHref(e.target.value)}
                maxLength={240}
                placeholder="#runway"
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-6 text-[12.5px] text-[#d4cec3]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isRoute}
                onChange={(e) => setIsRoute(e.target.checked)}
                className="accent-[#d8c39a]"
              />
              Open as page route
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isVisible}
                onChange={(e) => setIsVisible(e.target.checked)}
                className="accent-[#d8c39a]"
              />
              Visible in header
            </label>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="btn-champagne inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              {editingId ? 'Save Link' : 'Add Link'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="btn-outline-luxury h-10 cursor-pointer px-4 text-[11px] uppercase tracking-[0.12em]"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="space-y-3">
          <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
            Header Menu Items ({navItems.length})
          </h2>
          {loading ? (
            <div className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
              <Loader2 size={14} className="animate-spin" /> Loading navigation...
            </div>
          ) : navItems.length === 0 ? (
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
              No custom navigation items yet. Add items on the left to override the default header
              links.
            </div>
          ) : (
            navItems.map((item, idx) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4"
              >
                <div>
                  <p className="m-0 font-medium text-[#f3ede2]">
                    {item.label}{' '}
                    {!item.isVisible && (
                      <span className="ml-2 text-[10.5px] uppercase tracking-[0.12em] text-amber-200">
                        Hidden
                      </span>
                    )}
                  </p>
                  <p className="m-0 mt-0.5 text-[12px] text-[#a69e90]">
                    {item.isRoute ? `Route: ${item.to}` : `Anchor: ${item.href}`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                    aria-label="Move up"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === navItems.length - 1}
                    onClick={() => move(idx, 1)}
                    aria-label="Move down"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleVisible(item)}
                    aria-label="Toggle visibility"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3]"
                  >
                    {item.isVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="btn-outline-luxury h-8 cursor-pointer px-3 text-[10.5px] uppercase tracking-[0.1em]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label="Delete"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-rose-500/40 bg-transparent text-rose-300"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
