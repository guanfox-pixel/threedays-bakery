import { NextResponse } from 'next/server';
import crypto from 'crypto';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { orderId, amount, items } = body;

    const channelId = process.env.LINE_PAY_CHANNEL_ID?.trim();
    const channelSecret = process.env.LINE_PAY_CHANNEL_SECRET?.trim();
    const env = process.env.LINE_PAY_ENV?.trim() || 'production';

    if (!channelId || !channelSecret) {
      return NextResponse.json({ error: 'LINE Pay 環境變數未設定' }, { status: 500 });
    }

    const reqUrl = new URL(request.url);
    const rawSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
    const siteUrl = /^https?:\/\/[^[\]\s()]+$/.test(rawSiteUrl) ? rawSiteUrl : reqUrl.origin;

    const baseUrl =
      env === 'sandbox'
        ? 'https://sandbox-api-pay.line.me'
        : 'https://api-pay.line.me';

    const uri = '/v3/payments/request';
    const nonce = crypto.randomUUID();
    const orderNo = `THREEDAYS_${orderId}_${Date.now()}`;
    const totalAmount = Math.round(Number(amount));

    if (!orderId || Number.isNaN(totalAmount) || totalAmount <= 0) {
      return NextResponse.json({ error: '訂單編號或金額不正確' }, { status: 400 });
    }

    const requestBody = {
      amount: totalAmount,
      currency: 'TWD',
      orderId: orderNo,
      packages: [
        {
          id: `PKG_${orderId}`,
          amount: totalAmount,
          name: '三日酵 THREEDAYS 烘焙預約',
          products: [
            {
              name:
                items && items.length > 0
                  ? `${items[0].name}${items.length > 1 ? ` 等 ${items.length} 項商品` : ''}`
                  : '三日酵麵包預約單',
              quantity: 1,
              price: totalAmount,
            },
          ],
        },
      ],
      redirectUrls: {
        confirmUrl: `${siteUrl}/api/linepay/confirm?dbOrderId=${orderId}&amount=${totalAmount}`,
        cancelUrl: `${siteUrl}/?payment=cancelled`,
      },
    };

    console.log('LINE Pay Request 發送:', {
      env,
      orderNo,
      totalAmount,
      confirmUrl: requestBody.redirectUrls.confirmUrl,
      cancelUrl: requestBody.redirectUrls.cancelUrl,
    });

    const bodyString = JSON.stringify(requestBody);
    const signatureRaw = `${channelSecret}${uri}${bodyString}${nonce}`;
    const signature = crypto
      .createHmac('sha256', channelSecret)
      .update(signatureRaw)
      .digest('base64');

    const lpRes = await fetch(`${baseUrl}${uri}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-LINE-ChannelId': channelId,
        'X-LINE-Authorization-Nonce': nonce,
        'X-LINE-Authorization': signature,
      },
      body: bodyString,
    });

    const lpData = await lpRes.json();

    if (lpData.returnCode !== '0000') {
      console.error('LINE Pay Request 錯誤:', lpData);
      return NextResponse.json(
        { error: `LINE Pay 建立失敗 (${lpData.returnCode}): ${lpData.returnMessage}` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      paymentUrl: lpData.info.paymentUrl.web,
      transactionId: lpData.info.transactionId,
    });
  } catch (err: any) {
    console.error('LINE Pay Request 例外:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
