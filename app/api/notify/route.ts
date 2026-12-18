import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      customerName,
      customerPhone,
      pickupType,
      pickupDate,
      items,
      productSubtotal,
      deliveryFee,
      totalAmount,
      note,
    } = body;

    const channelAccessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
    const lineUserId = process.env.LINE_USER_ID?.trim();

    if (!channelAccessToken || !lineUserId) {
      console.error('LINE_CHANNEL_ACCESS_TOKEN 或 LINE_USER_ID 未設定！');
      return NextResponse.json(
        { error: 'LINE environment variable missing' },
        { status: 500 }
      );
    }

    const itemListText = (items || [])
      .map(
        (item: any) =>
          `▫️ ${item.name} x ${item.quantity} ($${item.price * item.quantity}元)`
      )
      .join('\n');

    const feeDetailText =
      pickupType === '宅配快遞'
        ? `💵 商品小計：$${productSubtotal} 元\n🚚 宅配運費：$${deliveryFee} 元\n💰 應付總金額：$${totalAmount} 元`
        : `💰 訂單總金額：$${totalAmount} 元`;

    const messageText = [
      '🍞 【三日酵 THREEDAYS】收到新訂單通知！',
      '━━━━━━━━━━━━━━━━━━',
      `👤 訂購人姓名：${customerName}`,
      `📞 聯絡電話：${customerPhone}`,
      `📍 取貨/配送方式：${pickupType}`,
      `⏰ 預約時間：${pickupDate}`,
      '📝 備註 / 宅配地址：',
      note || '無',
      '',
      '📦 訂購商品明細：',
      itemListText || '（無明細）',
      '━━━━━━━━━━━━━━━━━━',
      feeDetailText,
      '━━━━━━━━━━━━━━━━━━',
      '⚡️ 請及時進入系統後台核對訂單與帳款！',
    ].join('\n');

    const lineRes = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${channelAccessToken}`,
      },
      body: JSON.stringify({
        to: lineUserId,
        messages: [
          {
            type: 'text',
            text: messageText,
          },
        ],
      }),
    });

    if (!lineRes.ok) {
      const errorData = await lineRes.json().catch(() => ({}));
      console.error('LINE Messaging API 回傳錯誤:', lineRes.status, errorData);
      return NextResponse.json(
        { error: 'LINE push failed', details: errorData },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'LINE notification sent successfully!',
    });
  } catch (error: any) {
    console.error('API 執行例外錯誤:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
