import { NextResponse } from 'next/server';

async function getStatelessToken(channelId: string, channelSecret: string) {
  const res = await fetch('https://api.line.me/oauth2/v3/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: channelId,
      client_secret: channelSecret,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`取得 LINE Token 失敗 (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.access_token as string;
}

export async function POST(request: Request) {
  try {
    const channelId = process.env.LINE_CHANNEL_ID?.trim();
    const channelSecret = process.env.LINE_CHANNEL_SECRET?.trim();
    const userId = process.env.LINE_USER_ID?.trim();

    if (!channelId || !channelSecret || !userId) {
      console.error('LINE_CHANNEL_ID、LINE_CHANNEL_SECRET 或 LINE_USER_ID 未設定！');
      return NextResponse.json(
        { error: 'LINE 環境變數未完整設定' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const messageText =
      body.message ||
      body.text ||
      (typeof body === 'string' ? body : JSON.stringify(body, null, 2));

    const accessToken = await getStatelessToken(channelId, channelSecret);

    const pushRes = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        to: userId,
        messages: [
          {
            type: 'text',
            text: String(messageText).slice(0, 5000),
          },
        ],
      }),
    });

    if (!pushRes.ok) {
      const errText = await pushRes.text();
      console.error(`LINE 推播失敗 (${pushRes.status}):`, errText);
      return NextResponse.json(
        { error: 'LINE 推播失敗', detail: errText },
        { status: pushRes.status }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('通知 API 錯誤:', err);
    return NextResponse.json(
      { error: err?.message || '未知錯誤' },
      { status: 500 }
    );
  }
}
