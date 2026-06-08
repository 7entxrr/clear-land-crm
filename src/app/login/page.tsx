'use client';

import LoginForm from '@/components/LoginForm';
import { useCompany } from '@/context/CompanyContext';

export default function LoginPage() {
  const { company } = useCompany();
  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4 sm:px-6 py-8">
      <div className="w-full max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 rounded-2xl overflow-hidden border border-gray-200 shadow-sm mx-auto">
          {/* Left panel */}
          <div className="relative bg-[var(--sidebar-bg)] text-white p-10 min-h-[520px] hidden lg:flex flex-col">
            <div className="relative z-10">
              <p className="text-sm font-semibold tracking-wide">Start your journey with us.</p>
              <p className="text-xs text-white/60 mt-2">
                It brings together your tasks, projects, timelines, files and more
              </p>
            </div>

            {/* Orbit rings */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative w-[420px] h-[420px]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="absolute inset-0 rounded-full border border-white/10"
                    style={{
                      transform: `scale(${0.55 + i * 0.12})`,
                    }}
                  />
                ))}

                {/* Small avatars around */}
                {[
                  { top: '16%', left: '66%', bg: 'from-amber-500 to-rose-500' },
                  { top: '34%', left: '14%', bg: 'from-pink-500 to-purple-500' },
                  { top: '74%', left: '70%', bg: 'from-emerald-500 to-cyan-500' },
                  { top: '80%', left: '28%', bg: 'from-sky-500 to-indigo-500' },
                  { top: '60%', left: '8%', bg: 'from-orange-500 to-yellow-500' },
                ].map((a, idx) => (
                  <div
                    key={idx}
                    className="absolute w-12 h-12 rounded-full bg-white/10 backdrop-blur border border-white/10 flex items-center justify-center"
                    style={{ top: a.top, left: a.left }}
                  >
                    <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${a.bg}`} />
                  </div>
                ))}
              </div>
            </div>

            <div className="relative z-10 mt-auto text-center">
              <p className="text-sm text-white/70">Welcome to</p>
              <p className="text-xl font-semibold">
                Welcome to <span className="text-blue-400">{company.companyName}</span>
              </p>
              <p className="text-xs text-white/40 mt-6">© 2026 {company.companyName}. Crafted with ♥</p>
            </div>

            {/* Subtle vignette */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(59,130,246,0.25),transparent_55%),radial-gradient(circle_at_70%_70%,rgba(168,85,247,0.18),transparent_55%)]" />
          </div>

          {/* Right panel */}
          <div className="bg-white p-8 sm:p-10 flex items-center justify-center min-h-[520px]">
            <LoginForm />
          </div>
        </div>
      </div>
    </div>
  );
}

