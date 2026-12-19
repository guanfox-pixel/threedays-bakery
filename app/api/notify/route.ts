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

function formatOrderMessage(body: any): string {
  // 若其他地方（例如 LINE Pay 付款通知）直接傳純文字，就原樣使用
  if (typeof body === 'string') return body;
  if (body?.message) return String(body.message);
  if (body?.text) return String(body.text);

  // 若為前台送來的訂單物件，排版成易讀的中文通知
  if (body?.customerName || Array.isArray(body?.items)) {
    const itemsText = (body.items || [])
      .map((item: any) => {
        const qty = Number(item.quantity ?? 0);
        const price = Number(item.price ?? 0);
        return `• ${item.name} × ${qty}（$${price * qty}）`;
      })
      .join('\n');

    const lines = [
      '【三日酵新訂單通知】',
      `訂購人：${body.customerName || '未填寫'}`,
      `電話：${body.customerPhone || '未填寫'}`,
      `方式：${body.pickupType || '未填寫'}`,
      `時間：${body.pickupDate || '未填寫'}`,
      '',
      '訂購品項：',
      itemsText || '（無品項）',
      '',
      `商品小計：$${body.productSubtotal ?? 0}`,
      `運費：$${body.deliveryFee ?? 0}`,
      `總金額：$${body.totalAmount ?? 0}`,
      `備註：${body.note?.trim() ? body.note.trim() : '無'}`,
    ];

    return lines.join('\n');
  }

  return JSON.stringify(body, null, 2);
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
    const messageText = formatOrderMessage(body);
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
            text: messageText.slice(0, 5000),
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
