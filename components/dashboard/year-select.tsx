'use client';

import { useRouter, useSearchParams } from 'next/navigation';

export function YearSelect({ years, selected }: { years: number[]; selected: number }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function handleChange(year: string) {
    const params = new URLSearchParams(searchParams);
    params.set('ano', year);
    router.push(`/dashboard?${params.toString()}`);
  }

  return (
    <select
      value={selected}
      onChange={(e) => handleChange(e.target.value)}
      className="rounded-md border border-gray-300 px-3 py-1.5 text-sm"
    >
      {years.map((year) => (
        <option key={year} value={year}>
          {year}
        </option>
      ))}
    </select>
  );
}
