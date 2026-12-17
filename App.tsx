import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Heart, LogOut, MessageSquare, Package, ShoppingBag, User as UserIcon } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BusinessDetailModal } from './components/BusinessDetailModal.tsx';
import { type CartEntry, CheckoutDrawer } from './components/CheckoutDrawer.tsx';
import { type CustomerTab, CustomerWorkspace } from './components/CustomerWorkspace.tsx';
import { DocsAndDeliveryModal } from './components/DocsAndDeliveryModal.tsx';
import { OwnerDashboard } from './components/OwnerDashboard.tsx';
import { PrivacyTermsModal } from './components/PrivacyTermsModal.tsx';
import { apiRequest, getAuthToken, setAuthToken } from './lib/api.ts';
import type {
  Business,
  CatalogItem,
  Category,
  Locality,
  NotificationItem,
  Order,
  PlatformConfig,
  User,
} from './types/index.ts';

type WorkspaceMode = CustomerTab | 'owner' | 'admin';

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceMode>('discover');
  const [user, setUser] = useState<User | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);

  // Marketplace discovery state
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Locality[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loadingBusinesses, setLoadingBusinesses] = useState(true);

  const [centerLat, setCenterLat] = useState(12.9716);
  const [centerLng, setCenterLng] = useState(77.6412);
  const [activeLocalityLabel, setActiveLocalityLabel] = useState('Indiranagar (560038)');
  const [radiusKm, setRadiusKm] = useState(15);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState<'recommended' | 'distance' | 'rating'>('recommended');
  const [gpsDetecting, setGpsDetecting] = useState(false);

  // Modals & drawers
  const [selectedBusinessId, setSelectedBusinessId] = useState<number | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [activeChatBusiness, setActiveChatBusiness] = useState<Business | null>(null);

  // User data
  const [orders, setOrders] = useState<Order[]>([]);
  const [favorites, setFavorites] = useState<Business[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Platform config
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig | null>(null);

  // Realtime WebSocket tick & toast
  const [liveTick, setLiveTick] = useState(0);
  const [liveAlert, setLiveAlert] = useState<{ title: string; body: string } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const fetchPlatformConfig = useCallback(() => {
    apiRequest<PlatformConfig>('/api/platform-config')
      .then(setPlatformConfig)
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchPlatformConfig();
    apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
    apiRequest<{ areas: Locality[] }>('/api/areas')
      .then((res) => setAreas(res.areas))
      .catch(() => {});
  }, [fetchPlatformConfig]);

  const fetchBusinesses = useCallback(() => {
    setLoadingBusinesses(true);
    const params = new URLSearchParams({
      lat: String(centerLat),
      lng: String(centerLng),
      radiusKm: String(radiusKm),
      sort: sortBy,
    });
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCategoryId) params.set('categoryId', String(selectedCategoryId));
    if (openNowOnly) params.set('openNow', 'true');
    if (minRating > 0) params.set('minRating', String(minRating));

    apiRequest<{ businesses: Business[] }>(`/api/businesses?${params.toString()}`)
      .then((res) => setBusinesses(res.businesses))
      .catch(() => {})
      .finally(() => setLoadingBusinesses(false));
  }, [centerLat, centerLng, radiusKm, sortBy, searchQuery, selectedCategoryId, openNowOnly, minRating, user]);

  useEffect(() => {
    const t = setTimeout(fetchBusinesses, 150);
    return () => clearTimeout(t);
  }, [fetchBusinesses]);

  const fetchUserData = useCallback(() => {
    if (!user) {
      setOrders([]);
      setFavorites([]);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    apiRequest<{ orders: Order[] }>('/api/orders/my')
      .then((res) => setOrders(res.orders))
      .catch(() => {});
    apiRequest<{ favorites: Business[] }>('/api/favorites')
      .then((res) => setFavorites(res.favorites))
      .catch(() => {});
    apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications')
      .then((res) => {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData, liveTick]);

  // Real WebSocket connection synced to current auth session
  useEffect(() => {
    const token = getAuthToken();
    if (!user || !token) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data as string) as { type: string; payload?: { title?: string; body?: string } };
        if (msg.type === 'notification:new' || msg.type === 'chat:message' || msg.type === 'order:updated') {
          setLiveTick((t) => t + 1);
          if (msg.type === 'notification:new' && msg.payload?.title) {
            setLiveAlert({ title: msg.payload.title, body: msg.payload.body || '' });
            setTimeout(() => setLiveAlert(null), 5000);
          }
        }
      } catch {
        // ignore invalid frames
      }
    };

    return () => {
      ws.close();
    };
  }, [user]);

  const handleAuthenticated = (authedUser: User, token: string) => {
    setAuthToken(token);
    setUser(authedUser);
    if (authedUser.lat && authedUser.lng) {
      setCenterLat(authedUser.lat);
      setCenterLng(authedUser.lng);
      if (authedUser.area && authedUser.pincode) {
        setActiveLocalityLabel(`${authedUser.area} (${authedUser.pincode})`);
      }
    }
    if (authedUser.role === 'owner' && workspace === 'discover') {
      setWorkspace('owner');
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setAccountMenuOpen(false);
    setWorkspace('discover');
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setLiveAlert({ title: 'GPS Unavailable', body: 'Browser geolocation is unavailable. Select a PIN code instead.' });
      return;
    }
    setGpsDetecting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenterLat(pos.coords.latitude);
        setCenterLng(pos.coords.longitude);
        setActiveLocalityLabel('Current GPS Location');
        setGpsDetecting(false);
      },
      () => {
        setGpsDetecting(false);
        setLiveAlert({
          title: 'Location Permission Declined',
          body: 'Using Indiranagar (560038). You can switch neighborhood or PIN anytime.',
        });
        setTimeout(() => setLiveAlert(null), 4000);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleSelectLocality = (loc: Locality) => {
    setCenterLat(loc.lat);
    setCenterLng(loc.lng);
    setActiveLocalityLabel(`${loc.area} (${loc.pincode})`);
  };

  const handleToggleFavorite = async (businessId: number) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ isFavorite: boolean }>(`/api/favorites/${businessId}`, { method: 'POST' });
      setBusinesses((prev) => prev.map((b) => (b.id === businessId ? { ...b, isFavorite: res.isFavorite } : b)));
      fetchUserData();
    } catch {
      // ignore
    }
  };

  const handleAddToCart = (business: Business, item: CatalogItem) => {
    setCart((prev) => {
      // Enforce single-storefront cart for clean checkout
      const filtered = prev.length > 0 && prev[0].business.id !== business.id ? [] : prev;
      const existing = filtered.find((e) => e.item.id === item.id);
      if (existing) {
        return filtered.map((e) => (e.item.id === item.id ? { ...e, quantity: e.quantity + 1 } : e));
      }
      return [...filtered, { business, item, quantity: 1 }];
    });
    setSelectedBusinessId(null);
    setCartOpen(true);
  };

  const handleUpdateQty = (itemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((e) => (e.item.id === itemId ? { ...e, quantity: e.quantity + delta } : e))
        .filter((e) => e.quantity > 0)
    );
  };

  const selectedBizObj = businesses.find((b) => b.id === selectedBusinessId);
  const cartCount = cart.reduce((acc, e) => acc + e.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setWorkspace('discover')}
            className="font-display text-lg font-bold tracking-tight text-neutral-900 whitespace-nowrap shrink-0"
          >
            {platformConfig?.platformName || 'NearCraft'}
          </button>

          {/* Zone 2: 5 Concise Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-neutral-600">
            {(
              [
                { id: 'discover', label: 'Discover' },
                { id: 'orders', label: 'Orders' },
                { id: 'messages', label: 'Messages' },
                { id: 'owner', label: 'Partner Portal' },
                { id: 'admin', label: 'Admin' },
              ] as const
            ).map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setWorkspace(nav.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  workspace === nav.id
                    ? 'border-emerald-700 text-neutral-900 font-semibold'
                    : 'border-transparent hover:text-neutral-900'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="relative shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                className="px-3.5 py-2 text-xs font-medium bg-neutral-900 text-white rounded-lg hover:bg-neutral-800 whitespace-nowrap shrink-0 flex items-center gap-2"
              >
                <span className="max-w-[120px] truncate">{user.name}</span>
                {unreadCount > 0 && <span className="font-mono text-emerald-300">({unreadCount})</span>}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-lg hover:bg-neutral-800 whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            {accountMenuOpen && user && (
              <div className="absolute right-0 mt-2 w-52 bg-white border border-neutral-200 rounded-xl shadow-lg py-1.5 z-40 text-xs">
                <div className="px-3.5 py-2 border-b border-neutral-100 text-neutral-500">
                  Signed in as <span className="font-semibold text-neutral-900 capitalize">{user.role}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWorkspace('saved');
                    setAccountMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-neutral-50 flex items-center gap-2"
                >
                  <Heart className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Saved Favorites</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWorkspace('profile');
                    setAccountMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-neutral-50 flex items-center gap-2"
                >
                  <UserIcon className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Profile &amp; Alerts ({unreadCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(true);
                    setAccountMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-neutral-50 flex items-center gap-2"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Checkout Bag ({cartCount})</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full text-left px-3.5 py-2 text-red-700 hover:bg-red-50 flex items-center gap-2 border-t border-neutral-100 mt-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Live WebSocket Alert Toast */}
      {liveAlert && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 w-full">
          <div className="p-3 rounded-lg bg-neutral-900 text-white text-xs flex items-center justify-between gap-4">
            <div>
              <span className="font-semibold">{liveAlert.title}: </span>
              <span className="text-neutral-200">{liveAlert.body}</span>
            </div>
            <button type="button" onClick={() => setLiveAlert(null)} className="text-neutral-300 hover:text-white">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
        {workspace === 'owner' ? (
          <OwnerDashboard
            user={user}
            categories={categories}
            areas={areas}
            onRequireAuth={() => setAuthModalOpen(true)}
            liveTick={liveTick}
          />
        ) : workspace === 'admin' ? (
          <AdminDashboard user={user} onAdminAuthenticated={handleAuthenticated} onConfigUpdated={fetchPlatformConfig} />
        ) : (
          <CustomerWorkspace
            activeTab={workspace}
            onChangeTab={setWorkspace}
            user={user}
            onUserUpdated={setUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            categories={categories}
            areas={areas}
            businesses={businesses}
            loadingBusinesses={loadingBusinesses}
            centerLat={centerLat}
            centerLng={centerLng}
            activeLocalityLabel={activeLocalityLabel}
            radiusKm={radiusKm}
            searchQuery={searchQuery}
            selectedCategoryId={selectedCategoryId}
            openNowOnly={openNowOnly}
            minRating={minRating}
            sortBy={sortBy}
            onSearchQueryChange={setSearchQuery}
            onCategoryChange={setSelectedCategoryId}
            onRadiusChange={setRadiusKm}
            onOpenNowChange={setOpenNowOnly}
            onMinRatingChange={setMinRating}
            onSortChange={setSortBy}
            onDetectGps={handleDetectGps}
            gpsDetecting={gpsDetecting}
            onSelectLocality={handleSelectLocality}
            onSelectBusiness={setSelectedBusinessId}
            onToggleFavorite={handleToggleFavorite}
            cartCount={cartCount}
            onOpenCart={() => setCartOpen(true)}
            orders={orders}
            onRefreshOrders={fetchUserData}
            favorites={favorites}
            notifications={notifications}
            onMarkNotificationRead={async (id) => {
              await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
              fetchUserData();
            }}
            onMarkAllRead={async () => {
              await apiRequest('/api/notifications/read-all', { method: 'POST' });
              fetchUserData();
            }}
            activeChatBusiness={activeChatBusiness}
            onSelectChatBusiness={setActiveChatBusiness}
            liveMessagesTick={liveTick}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="hidden md:block border-t border-neutral-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-500">
          <span>NearCraft Hyperlocal Commerce Platform · Bengaluru &amp; Pan-India PIN Directory</span>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => setWorkspace('owner')} className="hover:text-neutral-900">
              Partner Portal
            </button>
            <button type="button" onClick={() => setWorkspace('admin')} className="hover:text-neutral-900">
              Admin Governance
            </button>
            <button type="button" onClick={() => setLegalModalOpen(true)} className="hover:text-neutral-900">
              Privacy &amp; DPDP Compliance
            </button>
            <button type="button" onClick={() => setDocsModalOpen(true)} className="hover:text-neutral-900">
              API, Schema &amp; Deployment
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Compact <= 15% height) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-neutral-200 grid grid-cols-4 h-14">
        {(
          [
            { id: 'discover', label: 'Discover', Icon: Compass },
            { id: 'orders', label: 'Orders', Icon: Package },
            { id: 'messages', label: 'Messages', Icon: MessageSquare },
            { id: 'profile', label: 'Account', Icon: UserIcon },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setWorkspace(id)}
            className={`flex flex-col items-center justify-center text-[11px] font-medium ${
              workspace === id ? 'text-emerald-700' : 'text-neutral-500'
            }`}
          >
            <Icon className="w-4 h-4 mb-0.5" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Modals & Drawers */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        areas={areas}
        onOpenLegal={() => setLegalModalOpen(true)}
      />

      <BusinessDetailModal
        businessId={selectedBusinessId}
        distanceKm={selectedBizObj?.distanceKm}
        user={user}
        onClose={() => setSelectedBusinessId(null)}
        onAddToCart={handleAddToCart}
        onToggleFavorite={handleToggleFavorite}
        onOpenChat={(biz) => {
          setSelectedBusinessId(null);
          setActiveChatBusiness(biz);
          setWorkspace('messages');
        }}
        onRequireAuth={() => setAuthModalOpen(true)}
        onReviewPosted={fetchBusinesses}
      />

      <CheckoutDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        user={user}
        platformConfig={platformConfig}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={(itemId) => setCart((prev) => prev.filter((e) => e.item.id !== itemId))}
        onClearCart={() => setCart([])}
        onRequireAuth={() => setAuthModalOpen(true)}
        onOrderCompleted={() => {
          fetchUserData();
          setWorkspace('orders');
        }}
      />

      <PrivacyTermsModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        platformConfig={platformConfig}
      />
      <DocsAndDeliveryModal isOpen={docsModalOpen} onClose={() => setDocsModalOpen(false)} />
    </div>
  );
}
