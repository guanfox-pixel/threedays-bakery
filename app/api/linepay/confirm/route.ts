import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const transactionId = searchParams.get('transactionId');
  const dbOrderId = searchParams.get('dbOrderId');
  const amount = searchParams.get('amount');

  const reqUrl = new URL(request.url);
  const rawSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
  const siteUrl = /^https?:\/\/[^[\]\s()]+$/.test(rawSiteUrl) ? rawSiteUrl : reqUrl.origin;

  if (!transactionId || !dbOrderId || !amount) {
    return NextResponse.redirect(`${siteUrl}/?payment=error`);
  }

  try {
    const channelId = process.env.LINE_PAY_CHANNEL_ID!;
    const channelSecret = process.env.LINE_PAY_CHANNEL_SECRET!;
    const env = process.env.LINE_PAY_ENV || 'production';

    const baseUrl =
      env === 'sandbox'
        ? 'https://sandbox-api-pay.line.me'
        : 'https://api-pay.line.me';

    const uri = `/v3/payments/${transactionId}/confirm`;
    const nonce = crypto.randomUUID();
    const confirmBody = {
      amount: Number(amount),
      currency: 'TWD',
    };

    const bodyString = JSON.stringify(confirmBody);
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
      console.error('LINE Pay Confirm 失敗:', lpData);
      return NextResponse.redirect(`${siteUrl}/?payment=failed&code=${lpData.returnCode}`);
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: orderData } = await supabase
      .from('orders')
      .update({
        status: '已確認訂單',
        transaction_id: String(transactionId),
        payment_method: 'linepay',
      })
      .eq('id', Number(dbOrderId))
      .select()
      .single();

    if (orderData) {
      await fetch(`${siteUrl}/api/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: orderData.customer_name,
          customerPhone: orderData.customer_phone,
          pickupType: orderData.pickup_type,
          pickupDate: orderData.pickup_date,
          items: orderData.items || [],
          productSubtotal: orderData.total_amount,
          deliveryFee: 0,
          totalAmount: orderData.total_amount,
          note: `💳【LINE Pay 線上刷卡已付款】交易序號：${transactionId}\n${orderData.note || ''}`,
        }),
      }).catch((e) => console.error('Telegram 推播失敗:', e));
    }

    return NextResponse.redirect(`${siteUrl}/?payment=success&orderId=${dbOrderId}`);
  } catch (err) {
    console.error('Confirm 例外:', err);
    return NextResponse.redirect(`${siteUrl}/?payment=error`);
  }
}
