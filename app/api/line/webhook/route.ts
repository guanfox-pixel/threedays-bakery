import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const events = body.events || [];

    for (const event of events) {
      console.log('=== LINE WEBHOOK EVENT ===', JSON.stringify({
        type: event.type,
        userId: event.source?.userId,
        groupId: event.source?.groupId,
      }));
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Webhook 錯誤:', err);
    return NextResponse.json({ ok: true });
  }
}

export async function GET() {
  return NextResponse.json({ status: 'ok' });
}
