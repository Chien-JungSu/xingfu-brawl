// 興附亂鬥：發給遊戲臨時的 Cloudflare TURN 通行證
// 金鑰放在 Cloudflare Pages 專案的環境變數（TURN_KEY_ID、TURN_KEY_API_TOKEN），不會出現在遊戲程式碼裡。
// 遊戲在連線對戰前呼叫 /api/turn，拿到幾小時內有效的中繼伺服器帳密。

const ALLOWED = [
  /^https:\/\/xingfu-brawl\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.xingfu-brawl\.pages\.dev$/,
  /^https:\/\/xingfu-brawl\.onrender\.com$/,
];

function cors(origin) {
  const h = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (origin && ALLOWED.some((r) => r.test(origin))) {
    h['access-control-allow-origin'] = origin;
    h['vary'] = 'Origin';
  }
  return h;
}

export async function onRequestGet({ request, env }) {
  const origin = request.headers.get('origin');
  // 同網域請求不帶 Origin；帶了就必須是遊戲的網址
  if (origin && !ALLOWED.some((r) => r.test(origin))) {
    return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403, headers: cors(null) });
  }
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
    return new Response(JSON.stringify({ error: 'turn not configured' }), { status: 503, headers: cors(origin) });
  }
  try {
    const r = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ ttl: 14400 }), // 4 小時
      }
    );
    if (!r.ok) {
      return new Response(JSON.stringify({ error: 'upstream ' + r.status }), { status: 502, headers: cors(origin) });
    }
    const data = await r.json();
    return new Response(JSON.stringify({ iceServers: data.iceServers }), { status: 200, headers: cors(origin) });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'upstream failed' }), { status: 502, headers: cors(origin) });
  }
}

export async function onRequestOptions({ request }) {
  const origin = request.headers.get('origin');
  return new Response(null, {
    status: 204,
    headers: { ...cors(origin), 'access-control-allow-methods': 'GET', 'access-control-max-age': '86400' },
  });
}
