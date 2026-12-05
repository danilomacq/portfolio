// Vercel Cron (vercel.json): a daily read keeps the free Supabase project from being paused for inactivity.
export async function GET() {
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/keepalive?select=id&limit=1`, {
    headers: { apikey: process.env.SUPABASE_ANON_KEY },
  });
  return new Response(res.ok ? 'ok' : `supabase ${res.status}`, { status: res.ok ? 200 : 502 });
}
