import { NavLink, useLocation } from 'react-router-dom';

const navItems = [
  { to: '/', label: 'Beranda', icon: '📊' },
  { to: '/barang-masuk', label: 'Stok', icon: '📦' },
  { to: '/penjualan', label: 'Jual', icon: '💰' },
  { to: '/piutang', label: 'Piutang', icon: '📋' },
  { to: '/cost', label: 'Cost', icon: '💸' },
  { to: '/riwayat', label: 'Riwayat', icon: '📜' },
];

export default function BottomNav() {
  const location = useLocation();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-surface-card/80 backdrop-blur-xl border-t border-border safe-area-bottom">
      <div className="flex items-center max-w-lg mx-auto px-1 py-1">
        {navItems.map((item) => {
          const isActive = location.pathname === item.to;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center py-2 px-0.5 rounded-xl transition-all duration-200 ${
                isActive
                  ? 'text-watermelon-400 bg-watermelon-500/10'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              <span className="text-lg mb-0.5">{item.icon}</span>
              <span className="text-[10px] font-medium leading-tight">{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
