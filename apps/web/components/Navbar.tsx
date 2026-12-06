'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Navbar() {
  const pathname = usePathname();
  const links = [
    { href: '/dashboard', label: 'Pipeline Board' },
    { href: '/import', label: 'Import & Quick Add' },
    { href: '/reports', label: 'Reports & Analytics' },
    { href: '/login', label: 'Account' },
  ];

  return (
    <header className="border-b bg-white sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link href="/dashboard" className="font-bold text-slate-900 flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-600" />
          JobTracker Portal
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-2.5 py-1.5 rounded-lg transition ${
                pathname === item.href
                  ? 'bg-blue-50 text-blue-700 font-medium'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
