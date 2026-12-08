import type { LucideIcon } from 'lucide-react';

const GRADIENTS = {
  blue: 'bg-gradient-blue',
  green: 'bg-gradient-green',
  navy: 'bg-gradient-navy',
  amber: 'bg-gradient-amber',
} as const;

type GradientVariant = keyof typeof GRADIENTS;

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  variant,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  variant?: GradientVariant;
}) {
  if (variant) {
    return (
      <div className={`relative overflow-hidden rounded-2xl p-5 text-white ${GRADIENTS[variant]}`}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium opacity-90">{label}</p>
            <p className="mt-1 text-3xl font-bold">{value}</p>
          </div>
          {Icon && (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20">
              <Icon size={18} />
            </div>
          )}
        </div>
        {hint && <p className="mt-3 text-xs opacity-80">{hint}</p>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}
