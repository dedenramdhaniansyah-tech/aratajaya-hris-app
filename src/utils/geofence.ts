import { supabase } from '../lib/supabaseClient';

export const RADIUS_M = 150;

export const OFFICES: Record<string, [number, number]> = {
  BUBAT: [-6.948644, 107.63392],
  KALULI: [-6.948351, 107.633019],
  MAJALAYA: [-7.033965, 107.766934],
  PADALARANG: [-6.807146, 107.451812],
  PANGANDARAN: [-7.5618, 108.69509],
  PATROL: [-6.952503, 107.524566],
  TASIK: [-7.376349, 108.034554],
};

/** BEBAS: tanpa GPS. DICATAT: boleh di mana saja. KANTOR: wajib dalam radius. */
export type GeoRule = { mode: 'BEBAS' | 'DICATAT' | 'KANTOR'; office: string | null };

export async function fetchGeoRule(nik: string): Promise<GeoRule> {
  const { data, error } = await supabase!
    .from('hris_employees')
    .select('lokasi_kerja,kategori_jam_kerja')
    .eq('nik', nik)
    .maybeSingle();
  if (error || !data) throw new Error('Data lokasi kerja Anda tidak bisa dibaca. Hubungi HRD.');
  const kategori = String(data.kategori_jam_kerja ?? '').trim().toUpperCase();
  const name = String(data.lokasi_kerja ?? '').trim().toUpperCase();
  const office = OFFICES[name] ? name : null;
  if (kategori === 'SALES') return { mode: 'BEBAS', office: null };
  if (kategori === 'SPV/ASM/SM') return { mode: 'DICATAT', office };
  return { mode: 'KANTOR', office };
}

function distanceM(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(h)));
}

export interface GeoFix {
  lat: number;
  lng: number;
  distance: number;
  office: string;
}

/** Posisi asli perangkat; jarak ke kantor yang ditentukan, atau ke kantor terdekat. */
export function locate(office: string | null): Promise<GeoFix> {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Lokasi tidak terbaca. Aktifkan GPS dan izinkan akses lokasi.'));
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        const names = office ? [office] : Object.keys(OFFICES);
        const [distance, nearest] = names
          .map((n) => [distanceM(here, OFFICES[n]), n] as const)
          .sort((x, y) => x[0] - y[0])[0];
        resolve({ lat: here[0], lng: here[1], distance, office: nearest });
      },
      fail,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}
